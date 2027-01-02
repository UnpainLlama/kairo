import { findSessionUser } from './auth/session';

const ACCOUNT_DEFAULTS = {
  theme: 'dark',
  accent: 'violet',
  compactLayout: false,
  reduceMotion: false,
  highContrast: false,
  largeText: false,
} as const;

const PROFILE_DEFAULTS = {
  autoplayNext: true,
  autoplayOnOpen: false,
  skipIntros: false,
  resumePlayback: true,
  preferredQuality: 'auto',
  defaultAudio: 'sub',
  subtitlesEnabled: true,
  subtitleLanguage: 'en',
  subtitleSize: 'medium',
  subtitleBackground: true,
  defaultBrowseType: 'all',
  includeAdultContent: false,
} as const;

type SettingsScope = 'account' | 'profile';
type JsonRecord = Record<string, unknown>;

const ACCOUNT_RULES: Record<string, (value: unknown) => boolean> = {
  theme: value => value === 'dark' || value === 'dim' || value === 'black',
  accent: value => value === 'violet' || value === 'blue' || value === 'teal' || value === 'rose',
  compactLayout: value => typeof value === 'boolean',
  reduceMotion: value => typeof value === 'boolean',
  highContrast: value => typeof value === 'boolean',
  largeText: value => typeof value === 'boolean',
};
const PROFILE_RULES: Record<string, (value: unknown) => boolean> = {
  autoplayNext: value => typeof value === 'boolean',
  autoplayOnOpen: value => typeof value === 'boolean',
  skipIntros: value => typeof value === 'boolean',
  resumePlayback: value => typeof value === 'boolean',
  preferredQuality: value => value === 'auto' || value === '1080p' || value === '720p' || value === '480p',
  defaultAudio: value => value === 'sub' || value === 'hsub' || value === 'dub',
  subtitlesEnabled: value => typeof value === 'boolean',
  subtitleLanguage: value => typeof value === 'string' && /^[a-z]{2,3}(?:-[A-Z]{2})?$/.test(value),
  subtitleSize: value => value === 'small' || value === 'medium' || value === 'large',
  subtitleBackground: value => typeof value === 'boolean',
  defaultBrowseType: value => value === 'all' || value === 'movie' || value === 'tv' || value === 'anime',
  includeAdultContent: value => typeof value === 'boolean',
};

function parseStored(value: unknown): JsonRecord {
  if (typeof value !== 'string' || !value.trim()) return {};
  try {
    const parsed: unknown = JSON.parse(value);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? parsed as JsonRecord : {};
  } catch {
    return {};
  }
}

function originOk(c: any): boolean {
  const origin = c.req.header('Origin');
  return !origin || origin === new URL(c.req.url).origin;
}

function ok(c: any, data: unknown, status = 200): Response {
  return c.json({ success: true, data, meta: { requestId: c.get('requestId') } }, status);
}

function fail(c: any, status: number, code: string, message: string): Response {
  return c.json({ success: false, error: { code, message }, meta: { requestId: c.get('requestId') } }, status);
}

async function readSettings(db: D1Database, userId: string, profileId: string) {
  const [account, profile] = await Promise.all([
    db.prepare('SELECT settings_json AS settingsJson FROM user_account_settings WHERE user_id = ? LIMIT 1')
      .bind(userId).first<{ settingsJson: string }>(),
    db.prepare('SELECT settings_json AS settingsJson FROM user_viewing_profile_settings WHERE user_id = ? AND profile_id = ? LIMIT 1')
      .bind(userId, profileId).first<{ settingsJson: string }>(),
  ]);
  return {
    account: { ...ACCOUNT_DEFAULTS, ...parseStored(account?.settingsJson) },
    profile: { ...PROFILE_DEFAULTS, ...parseStored(profile?.settingsJson) },
  };
}

export function registerSettingsRoutes(app: any): void {
  app.get('/api/v1/me/settings', async (c: any) => {
    const user = await findSessionUser(c.env.DB, c.req.header('Cookie') ?? null);
    if (!user) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to sync your settings across devices.');
    try {
      const settings = await readSettings(c.env.DB, user.id, user.profileId);
      return ok(c, { ...settings, activeProfileId: user.profileId });
    } catch (error) {
      console.error(JSON.stringify({
        event: 'settings_read_failed',
        requestId: c.get('requestId'),
        message: error instanceof Error ? error.message : 'unknown',
      }));
      return fail(c, 503, 'SETTINGS_UNAVAILABLE', 'Settings could not be loaded right now.');
    }
  });

  app.patch('/api/v1/me/settings', async (c: any) => {
    if (!originOk(c)) return fail(c, 403, 'ORIGIN_FORBIDDEN', 'This request origin is not allowed.');
    const user = await findSessionUser(c.env.DB, c.req.header('Cookie') ?? null);
    if (!user) return fail(c, 401, 'AUTH_REQUIRED', 'Sign in to sync settings across devices.');
    const body = await c.req.json().catch(() => null) as { scope?: unknown; settings?: unknown } | null;
    if (!body || (body.scope !== 'account' && body.scope !== 'profile')
      || typeof body.settings !== 'object' || body.settings === null || Array.isArray(body.settings)) {
      return fail(c, 400, 'VALIDATION_ERROR', 'Choose an account or profile settings scope and provide a settings object.');
    }

    const scope = body.scope as SettingsScope;
    const patch = body.settings as JsonRecord;
    const rules = scope === 'account' ? ACCOUNT_RULES : PROFILE_RULES;
    const keys = Object.keys(patch);
    if (!keys.length || keys.some(key => !rules[key] || !rules[key](patch[key]))) {
      return fail(c, 400, 'VALIDATION_ERROR', 'One or more settings are unsupported or have an invalid value for this scope.');
    }

    try {
      const existing = await readSettings(c.env.DB, user.id, user.profileId);
      const current = scope === 'account' ? existing.account : existing.profile;
      const merged = { ...current, ...patch };
      const now = Date.now();
      if (scope === 'account') {
        await c.env.DB.prepare(`
          INSERT INTO user_account_settings (user_id, settings_json, updated_at)
          VALUES (?, ?, ?)
          ON CONFLICT(user_id) DO UPDATE SET settings_json = excluded.settings_json, updated_at = excluded.updated_at
        `).bind(user.id, JSON.stringify(merged), now).run();
      } else {
        await c.env.DB.prepare(`
          INSERT INTO user_viewing_profile_settings (user_id, profile_id, settings_json, updated_at)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(user_id, profile_id) DO UPDATE SET settings_json = excluded.settings_json, updated_at = excluded.updated_at
        `).bind(user.id, user.profileId, JSON.stringify(merged), now).run();
      }
      return ok(c, { scope, settings: merged, updatedAt: now });
    } catch (error) {
      console.error(JSON.stringify({
        event: 'settings_write_failed',
        requestId: c.get('requestId'),
        message: error instanceof Error ? error.message : 'unknown',
      }));
      return fail(c, 503, 'SETTINGS_SAVE_UNAVAILABLE', 'Settings could not be saved. Your existing preferences have not been changed.');
    }
  });
}
