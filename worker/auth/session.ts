const SESSION_COOKIE = 'kairo_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30;
const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000;

export type SessionUser = {
  id: string;
  displayName: string;
  email: string | null;
  emailVerifiedAt: string | null;
  role: 'user' | 'admin';
  profileId: string;
  activeProfile: {
    id: string;
    name: string;
    avatarId: string;
    isKids: boolean;
    hasPin: boolean;
  };
};

type SessionRow = {
  userId: string;
  displayName: string;
  email: string | null;
  emailVerifiedAt: string | null;
  role: 'user' | 'admin';
  profileId: string;
  profileName: string;
  profileAvatarId: string;
  profileIsKids: number;
  profileHasPin: number;
};

export function createOpaqueToken(): string {
  return toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
}

export async function hashToken(token: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export function readSessionCookie(cookieHeader: string | null): string | null {
  if (!cookieHeader) return null;
  for (const part of cookieHeader.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== SESSION_COOKIE) continue;
    const value = part.slice(separator + 1).trim();
    return /^[A-Za-z0-9_-]{43}$/.test(value) ? value : null;
  }
  return null;
}

export function sessionCookie(token: string, secure = true): string {
  const flags = [
    `${SESSION_COOKIE}=${token}`,
    'Path=/',
    `Max-Age=${SESSION_TTL_SECONDS}`,
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (secure) flags.push('Secure');
  return flags.join('; ');
}

export function clearSessionCookie(secure = true): string {
  const flags = [`${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`];
  if (secure) flags.push('Secure');
  return flags.join('; ');
}

export async function createSession(
  db: D1Database,
  userId: string,
  metadata: { userAgent?: string; ipPrefix?: string; profileId?: string } = {},
  now = Date.now(),
): Promise<{ id: string; token: string; expiresAt: number }> {
  // Accounts created after migration 0017 receive their default viewing profile here.
  // Existing accounts are backfilled by the migration before any new Worker deployment.
  let defaultProfile = await db.prepare(
    'SELECT id FROM user_viewing_profiles WHERE user_id = ? AND is_default = 1 LIMIT 1',
  ).bind(userId).first<{ id: string }>();
  if (!defaultProfile) {
    const account = await db.prepare('SELECT display_name AS displayName FROM user_profiles WHERE id = ? LIMIT 1')
      .bind(userId).first<{ displayName: string }>();
    if (!account) throw new Error('Cannot create a session for an unknown account.');
    const id = 'default-' + userId;
    await db.prepare(`
      INSERT OR IGNORE INTO user_viewing_profiles
        (id, user_id, name, avatar_id, is_default, is_kids, pin_hash, created_at, updated_at)
      VALUES (?, ?, ?, 'profile-01', 1, 0, NULL, ?, ?)
    `).bind(id, userId, (account.displayName || 'Profile').slice(0, 24), now, now).run();
    defaultProfile = await db.prepare(
      'SELECT id FROM user_viewing_profiles WHERE user_id = ? AND is_default = 1 LIMIT 1',
    ).bind(userId).first<{ id: string }>();
  }
  if (!defaultProfile) throw new Error('The account default viewing profile is unavailable.');
  const profileId = metadata.profileId ?? defaultProfile.id;
  const ownedProfile = await db.prepare(
    'SELECT id FROM user_viewing_profiles WHERE user_id = ? AND id = ? LIMIT 1',
  ).bind(userId, profileId).first<{ id: string }>();
  if (!ownedProfile) throw new Error('The viewing profile does not belong to this account.');

  const id = crypto.randomUUID();
  const token = createOpaqueToken();
  const expiresAt = now + SESSION_TTL_MS;
  await db.prepare(
    `INSERT INTO sessions (id, user_id, active_profile_id, token_hash, expires_at, user_agent, ip_prefix)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).bind(id, userId, profileId, await hashToken(token), expiresAt,
    metadata.userAgent?.slice(0, 512) ?? null,
    metadata.ipPrefix?.slice(0, 64) ?? null).run();
  return { id, token, expiresAt };
}

export async function revokeSession(db: D1Database, cookieHeader: string | null): Promise<void> {
  const token = readSessionCookie(cookieHeader);
  if (!token) return;
  await db.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await hashToken(token)).run();
}

/** Resolve the current Kairo identity exclusively from the server-side session cookie. */
export async function findSessionUser(db: D1Database, cookieHeader: string | null, now = Date.now()): Promise<SessionUser | null> {
  const token = readSessionCookie(cookieHeader);
  if (!token) return null;
  const row = await db.prepare(
    `SELECT s.user_id AS userId, p.display_name AS displayName,
            p.email, p.email_verified_at AS emailVerifiedAt, p.role,
            vp.id AS profileId, vp.name AS profileName, vp.avatar_id AS profileAvatarId,
            vp.is_kids AS profileIsKids, CASE WHEN vp.pin_hash IS NULL THEN 0 ELSE 1 END AS profileHasPin
     FROM sessions s
     INNER JOIN user_profiles p ON p.id = s.user_id
     INNER JOIN user_viewing_profiles vp ON vp.user_id = s.user_id AND vp.id = s.active_profile_id
     WHERE s.token_hash = ? AND s.expires_at > ?
       AND p.account_status = 'active'
     LIMIT 1`
  ).bind(await hashToken(token), now).first<SessionRow>();
  if (!row) return null;
  return {
    id: row.userId,
    displayName: row.displayName,
    email: row.email,
    emailVerifiedAt: row.emailVerifiedAt,
    role: row.role,
    profileId: row.profileId,
    activeProfile: {
      id: row.profileId,
      name: row.profileName,
      avatarId: row.profileAvatarId,
      isKids: row.profileIsKids === 1,
      hasPin: row.profileHasPin === 1,
    },
  };
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}


/** Require a recently created session before linking a new external identity. */
export async function hasRecentSession(db: D1Database, cookieHeader: string | null): Promise<boolean> {
  const token = readSessionCookie(cookieHeader);
  if (!token) return false;
  const row = await db.prepare(
    "SELECT id FROM sessions WHERE token_hash = ? AND expires_at > ? AND created_at >= datetime('now', '-15 minutes') LIMIT 1"
  ).bind(await hashToken(token), Date.now()).first<{ id: string }>();
  return Boolean(row);
}
