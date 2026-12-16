import { hashProfilePin, verifyProfilePin } from './profile-pin';
import { findSessionUser, hasRecentSession, hashToken, readSessionCookie } from './session';

const PIN_WINDOW_MS = 15 * 60 * 1000;
const PIN_MAX_ATTEMPTS = 8;
const AVATAR_IDS = new Set(Array.from({ length: 12 }, (_, index) => `profile-${String(index + 1).padStart(2, '0')}`));

function ok(c: any, data: unknown, status = 200) {
  return c.json({ success: true, data, meta: { requestId: c.get('requestId') } }, status);
}
function fail(c: any, status: number, code: string, message: string) {
  return c.json({ success: false, error: { code, message }, meta: { requestId: c.get('requestId') } }, status);
}
function originOk(c: any): boolean {
  const origin = c.req.header('Origin');
  return !origin || origin === new URL(c.req.url).origin;
}
function validName(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const name = value.trim();
  const length = Array.from(name).length;
  return length >= 2 && length <= 24 && !/[\u0000-\u001f\u007f]/.test(name);
}
function validAvatar(value: unknown): value is string {
  return typeof value === 'string' && AVATAR_IDS.has(value);
}
function safeProfile(row: any) {
  return {
    id: row.id,
    name: row.name,
    avatarId: row.avatarId,
    isDefault: Boolean(row.isDefault),
    hasPin: Boolean(row.pinHash),
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}
type ProfileRow = {
  id: string;
  userId: string;
  name: string;
  avatarId: string;
  isDefault: number;
  pinHash: string | null;
  createdAt: number;
  updatedAt: number;
};
async function profileForUser(db: D1Database, userId: string, profileId: string): Promise<ProfileRow | null> {
  return db.prepare(`
    SELECT id, user_id AS userId, name, avatar_id AS avatarId,
           is_default AS isDefault, pin_hash AS pinHash,
           created_at AS createdAt, updated_at AS updatedAt
    FROM user_viewing_profiles
    WHERE user_id = ? AND id = ?
    LIMIT 1
  `).bind(userId, profileId).first<ProfileRow>();
}
function normalizeClientIp(value: string): string | null {
  const address = value.trim().toLowerCase();
  if (!address || address.length > 64) return null;

  if (/^(?:[0-9]{1,3}\.){3}[0-9]{1,3}$/.test(address)) {
    const octets = address.split('.');
    return octets.every(octet =>
      Number(octet) <= 255 && (octet === '0' || !octet.startsWith('0')),
    ) ? address : null;
  }

  if (!address.includes(':') || !/^[0-9a-f:.]+$/.test(address)) return null;
  try {
    // Canonicalize IPv6 so equivalent textual forms share the same rate-limit bucket.
    const hostname = new URL('http://[' + address + ']/').hostname;
    return hostname.startsWith('[') && hostname.endsWith(']')
      ? hostname.slice(1, -1)
      : null;
  } catch {
    return null;
  }
}

async function hashPinBucket(bucket: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(bucket));
  return [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

async function rateLimitPin(
  db: D1Database,
  userId: string,
  profileId: string,
  ip: string,
): Promise<{ allowed: boolean; profileKey: string }> {
  const profileKey = await hashPinBucket('profile-pin:profile:' + userId + ':' + profileId);
  const normalizedIp = normalizeClientIp(ip);
  const keys = [profileKey];

  // When the edge IP header is absent or malformed, retain the per-profile limit
  // without putting unrelated users behind a shared "unknown" IP bucket.
  if (normalizedIp) keys.push(await hashPinBucket('profile-pin:ip:' + normalizedIp));

  const now = Date.now();
  const counts: number[] = [];
  for (const key of keys) {
    const row = await db.prepare('INSERT INTO auth_rate_limits(bucket_key, window_started_at, attempts) VALUES (?, ?, 1) ON CONFLICT(bucket_key) DO UPDATE SET attempts = CASE WHEN window_started_at <= ? THEN 1 ELSE attempts + 1 END, window_started_at = CASE WHEN window_started_at <= ? THEN ? ELSE window_started_at END RETURNING attempts')
      .bind(key, now, now - PIN_WINDOW_MS, now - PIN_WINDOW_MS, now)
      .first<{ attempts: number }>();
    counts.push(Number(row?.attempts ?? PIN_MAX_ATTEMPTS + 1));
  }
  return { allowed: counts.every(count => count <= PIN_MAX_ATTEMPTS), profileKey };
}
async function checkProfilePin(
  db: D1Database,
  userId: string,
  profile: ProfileRow,
  pin: unknown,
  ip: string,
): Promise<'ok' | 'invalid' | 'rate_limited'> {
  if (!profile.pinHash) return 'ok';
  const limit = await rateLimitPin(db, userId, profile.id, ip);
  if (!limit.allowed) return 'rate_limited';
  if (typeof pin !== 'string' || !/^[0-9]{4,8}$/.test(pin)) return 'invalid';
  const valid = await verifyProfilePin(pin, profile.pinHash);
  // Keep the IP-wide aggregate counter so a successful PIN on one profile cannot reset
  // the shared attempt budget before another profile is targeted.
  if (valid) await db.prepare('DELETE FROM auth_rate_limits WHERE bucket_key = ?').bind(limit.profileKey).run();
  return valid ? 'ok' : 'invalid';
}

export function registerViewingProfileRoutes(app: any): void {
  app.get('/api/v1/me/profiles', async (c: any) => {
    const user = await findSessionUser(c.env.DB, c.req.header('Cookie') ?? null);
    if (!user) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to manage viewing profiles.');
    try {
      const result = await c.env.DB.prepare(`
        SELECT id, user_id AS userId, name, avatar_id AS avatarId,
               is_default AS isDefault, pin_hash AS pinHash,
               created_at AS createdAt, updated_at AS updatedAt
        FROM user_viewing_profiles
        WHERE user_id = ?
        ORDER BY is_default DESC, created_at ASC
      `).bind(user.id).all() as { results?: ProfileRow[] };
      return ok(c, {
        items: (result.results ?? []).map(safeProfile),
        activeProfileId: user.profileId,
      });
    } catch (error) {
      console.error(JSON.stringify({ event: 'viewing_profiles_read_failed', requestId: c.get('requestId'), message: error instanceof Error ? error.message : 'unknown' }));
      return fail(c, 503, 'PROFILES_UNAVAILABLE', 'Viewing profiles are temporarily unavailable.');
    }
  });

  app.post('/api/v1/me/profiles', async (c: any) => {
    if (!originOk(c)) return fail(c, 403, 'ORIGIN_FORBIDDEN', 'This request origin is not allowed.');
    const user = await findSessionUser(c.env.DB, c.req.header('Cookie') ?? null);
    if (!user) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to create a viewing profile.');
    const body = await c.req.json().catch(() => null) as Record<string, unknown> | null;
    if (!body || !validName(body.name) ||
        (body.avatarId !== undefined && !validAvatar(body.avatarId)) ||
        (body.pin !== undefined && body.pin !== null && (typeof body.pin !== 'string' || !/^[0-9]{4,8}$/.test(body.pin)))) {
      return fail(c, 400, 'VALIDATION_ERROR', 'Provide a 2–24 character profile name, a valid avatar, and an optional 4–8 digit PIN.');
    }
    try {
      const pin = typeof body.pin === 'string' ? body.pin : null;
      if (pin && !await hasRecentSession(c.env.DB, c.req.header('Cookie') ?? null)) {
        return fail(c, 403, 'REAUTH_REQUIRED', 'Sign in again before setting a profile PIN.');
      }
      const now = Date.now();
      const id = crypto.randomUUID();
      const pinHash = pin ? await hashProfilePin(pin) : null;
      const inserted = await c.env.DB.prepare(`
        INSERT INTO user_viewing_profiles
          (id, user_id, name, avatar_id, is_default, pin_hash, created_at, updated_at)
        SELECT ?, ?, ?, ?, 0, ?, ?, ?
        WHERE (SELECT COUNT(*) FROM user_viewing_profiles WHERE user_id = ?) < 5
      `).bind(id, user.id, body.name.trim(), body.avatarId ?? 'profile-01', pinHash, now, now, user.id).run();
      if (Number(inserted.meta?.changes ?? 0) !== 1) {
        return fail(c, 400, 'PROFILE_LIMIT_REACHED', 'An account can have up to five viewing profiles.');
      }
      const row = await profileForUser(c.env.DB, user.id, id);
      return ok(c, safeProfile(row), 201);
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message.includes('UNIQUE constraint failed')) return fail(c, 409, 'PROFILE_NAME_TAKEN', 'That profile name is already in use.');
      console.error(JSON.stringify({ event: 'viewing_profile_create_failed', requestId: c.get('requestId'), message: message || 'unknown' }));
      return fail(c, 503, 'PROFILE_CREATE_UNAVAILABLE', 'Could not create this viewing profile.');
    }
  });

  app.patch('/api/v1/me/profiles/:profileId', async (c: any) => {
    if (!originOk(c)) return fail(c, 403, 'ORIGIN_FORBIDDEN', 'This request origin is not allowed.');
    const user = await findSessionUser(c.env.DB, c.req.header('Cookie') ?? null);
    if (!user) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to update a viewing profile.');
    const id = c.req.param('profileId');
    const body = await c.req.json().catch(() => null) as Record<string, unknown> | null;
    if (!body || Object.keys(body).length === 0) return fail(c, 400, 'VALIDATION_ERROR', 'Provide profile changes.');
    if (body.name !== undefined && !validName(body.name)) return fail(c, 400, 'VALIDATION_ERROR', 'Profile names must contain 2–24 characters.');
    if (body.avatarId !== undefined && !validAvatar(body.avatarId)) return fail(c, 400, 'VALIDATION_ERROR', 'Choose a valid profile avatar.');
    const changesPin = body.pin !== undefined || body.removePin === true;
    if (body.removePin !== undefined && body.removePin !== true) return fail(c, 400, 'VALIDATION_ERROR', 'removePin must be true when supplied.');
    if (body.pin !== undefined && (typeof body.pin !== 'string' || !/^[0-9]{4,8}$/.test(body.pin))) return fail(c, 400, 'VALIDATION_ERROR', 'Profile PIN must contain 4–8 digits.');
    if (body.pin !== undefined && body.removePin === true) return fail(c, 400, 'VALIDATION_ERROR', 'Choose either a new PIN or remove the PIN.');
    try {
      const profile = await profileForUser(c.env.DB, user.id, id);
      if (!profile) return fail(c, 404, 'PROFILE_NOT_FOUND', 'That viewing profile was not found.');
      let pinHash = profile.pinHash;
      if (changesPin) {
        if (profile.pinHash) {
          const result = await checkProfilePin(c.env.DB, user.id, profile, body.currentPin, c.req.header('CF-Connecting-IP') ?? '');
          if (result === 'rate_limited') return fail(c, 429, 'PIN_RATE_LIMITED', 'Too many incorrect PIN attempts. Try again in 15 minutes.');
          if (result !== 'ok') return fail(c, 401, 'INVALID_PROFILE_PIN', 'The current profile PIN is incorrect.');
        } else if (!await hasRecentSession(c.env.DB, c.req.header('Cookie') ?? null)) {
          return fail(c, 403, 'REAUTH_REQUIRED', 'Sign in again before setting a profile PIN.');
        }
        pinHash = body.removePin === true ? null : await hashProfilePin(body.pin as string);
      }
      const now = Date.now();
      await c.env.DB.prepare(`
        UPDATE user_viewing_profiles
        SET name = ?, avatar_id = ?, pin_hash = ?, updated_at = ?
        WHERE user_id = ? AND id = ?
      `).bind(
        body.name === undefined ? profile.name : (body.name as string).trim(),
        body.avatarId === undefined ? profile.avatarId : body.avatarId,
        pinHash, now, user.id, id,
      ).run();
      const updated = await profileForUser(c.env.DB, user.id, id);
      return ok(c, safeProfile(updated));
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (message.includes('UNIQUE constraint failed')) return fail(c, 409, 'PROFILE_NAME_TAKEN', 'That profile name is already in use.');
      console.error(JSON.stringify({ event: 'viewing_profile_update_failed', requestId: c.get('requestId'), message: message || 'unknown' }));
      return fail(c, 503, 'PROFILE_UPDATE_UNAVAILABLE', 'Could not update this viewing profile.');
    }
  });

  app.delete('/api/v1/me/profiles/:profileId', async (c: any) => {
    if (!originOk(c)) return fail(c, 403, 'ORIGIN_FORBIDDEN', 'This request origin is not allowed.');
    const user = await findSessionUser(c.env.DB, c.req.header('Cookie') ?? null);
    if (!user) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to delete a viewing profile.');
    const id = c.req.param('profileId');
    try {
      const profile = await profileForUser(c.env.DB, user.id, id);
      if (!profile) return fail(c, 404, 'PROFILE_NOT_FOUND', 'That viewing profile was not found.');
      if (profile.isDefault) return fail(c, 400, 'DEFAULT_PROFILE_REQUIRED', 'The default viewing profile cannot be deleted.');
      const fallback = await c.env.DB.prepare(
        'SELECT id FROM user_viewing_profiles WHERE user_id = ? AND is_default = 1 LIMIT 1',
      ).bind(user.id).first() as { id: string } | null;
      if (!fallback) return fail(c, 503, 'DEFAULT_PROFILE_MISSING', 'The default viewing profile is unavailable.');
      await c.env.DB.batch([
        c.env.DB.prepare('UPDATE sessions SET active_profile_id = ? WHERE user_id = ? AND active_profile_id = ?')
          .bind(fallback.id, user.id, id),
        c.env.DB.prepare('DELETE FROM user_viewing_profiles WHERE user_id = ? AND id = ?')
          .bind(user.id, id),
      ]);
      return ok(c, { deleted: true, profileId: id, activeProfileId: user.profileId === id ? fallback.id : user.profileId });
    } catch (error) {
      console.error(JSON.stringify({ event: 'viewing_profile_delete_failed', requestId: c.get('requestId'), message: error instanceof Error ? error.message : 'unknown' }));
      return fail(c, 503, 'PROFILE_DELETE_UNAVAILABLE', 'Could not delete this viewing profile.');
    }
  });

  app.post('/api/v1/me/profiles/:profileId/select', async (c: any) => {
    if (!originOk(c)) return fail(c, 403, 'ORIGIN_FORBIDDEN', 'This request origin is not allowed.');
    const cookie = c.req.header('Cookie') ?? null;
    const token = readSessionCookie(cookie);
    const user = await findSessionUser(c.env.DB, cookie);
    if (!user || !token) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to switch viewing profiles.');
    const id = c.req.param('profileId');
    const body = await c.req.json().catch(() => null) as Record<string, unknown> | null;
    try {
      const profile = await profileForUser(c.env.DB, user.id, id);
      if (!profile) return fail(c, 404, 'PROFILE_NOT_FOUND', 'That viewing profile was not found.');
      const check = await checkProfilePin(c.env.DB, user.id, profile, body?.pin, c.req.header('CF-Connecting-IP') ?? '');
      if (check === 'rate_limited') return fail(c, 429, 'PIN_RATE_LIMITED', 'Too many incorrect PIN attempts. Try again in 15 minutes.');
      if (check !== 'ok') return fail(c, 401, 'INVALID_PROFILE_PIN', 'That profile PIN is incorrect.');
      const tokenHash = await hashToken(token);
      const result = await c.env.DB.prepare(
        'UPDATE sessions SET active_profile_id = ? WHERE token_hash = ? AND user_id = ? AND expires_at > ?',
      ).bind(id, tokenHash, user.id, Date.now()).run();
      if (Number(result.meta?.changes ?? 0) !== 1) return fail(c, 401, 'SESSION_UNAVAILABLE', 'Your session expired. Sign in again.');
      return ok(c, { activeProfileId: id, profile: safeProfile(profile) });
    } catch (error) {
      console.error(JSON.stringify({ event: 'viewing_profile_select_failed', requestId: c.get('requestId'), message: error instanceof Error ? error.message : 'unknown' }));
      return fail(c, 503, 'PROFILE_SWITCH_UNAVAILABLE', 'Could not switch viewing profiles.');
    }
  });
}
