import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./auth/session', () => ({ findSessionUser: vi.fn() }));
import { findSessionUser } from './auth/session';
import { registerSettingsRoutes } from './settings';

type Handler = (context: any) => Promise<Response>;
const user = {
  id: 'account-1',
  profileId: 'profile-2',
  activeProfile: { id: 'profile-2', name: 'Second viewer', avatarId: 'profile-02', hasPin: false },
};

function setup(options: { account?: string; profile?: string } = {}) {
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const handlers = new Map<string, Handler>();
  const db = {
    prepare(sql: string) {
      return {
        bind(...values: unknown[]) {
          calls.push({ sql, values });
          return {
            first: async () => {
              if (sql.includes('user_account_settings')) return options.account ? { settingsJson: options.account } : null;
              if (sql.includes('user_viewing_profile_settings')) return options.profile ? { settingsJson: options.profile } : null;
              return null;
            },
            run: async () => ({ success: true, meta: { changes: 1 } }),
          };
        },
      };
    },
  };
  registerSettingsRoutes({
    get: (path: string, handler: Handler) => handlers.set('GET ' + path, handler),
    patch: (path: string, handler: Handler) => handlers.set('PATCH ' + path, handler),
  } as any);
  const invoke = (method: string, body?: unknown, origin = 'https://kairo.example') => {
    const handler = handlers.get(method + ' /api/v1/me/settings');
    if (!handler) throw new Error('Missing settings handler.');
    return handler({
      env: { DB: db },
      req: {
        url: 'https://kairo.example/api/v1/me/settings',
        header: (name: string) => name.toLowerCase() === 'cookie' ? 'kairo_session=session-token' : name.toLowerCase() === 'origin' ? origin : undefined,
        json: async () => body,
      },
      get: () => 'settings-test',
      json: (payload: unknown, status = 200) => new Response(JSON.stringify(payload), { status, headers: { 'Content-Type': 'application/json' } }),
    });
  };
  return { calls, invoke };
}

beforeEach(() => vi.mocked(findSessionUser).mockResolvedValue(user as any));

describe('account and viewing-profile settings', () => {
  it('returns defaults merged with the authenticated account and active-profile records', async () => {
    const store = setup({ account: JSON.stringify({ accent: 'teal' }), profile: JSON.stringify({ autoplayNext: false }) });
    const response = await store.invoke('GET');
    const payload = await response.json() as any;
    expect(response.status).toBe(200);
    expect(payload.data.account).toMatchObject({ theme: 'dark', accent: 'teal', reduceMotion: false });
    expect(payload.data.profile).toMatchObject({ autoplayNext: false, preferredQuality: 'auto', defaultBrowseType: 'all' });
    expect(payload.data.activeProfileId).toBe('profile-2');
  });

  it('writes account settings only to the account record', async () => {
    const store = setup();
    const response = await store.invoke('PATCH', { scope: 'account', settings: { accent: 'blue', highContrast: true } });
    expect(response.status).toBe(200);
    const write = store.calls.find(call => call.sql.includes('INSERT INTO user_account_settings'));
    expect(write?.values[0]).toBe('account-1');
    expect(write?.values[1]).toContain('"accent":"blue"');
    expect(store.calls.some(call => call.sql.includes('INSERT INTO user_viewing_profile_settings'))).toBe(false);
  });

  it('writes profile preferences only to the active viewing profile', async () => {
    const store = setup();
    const response = await store.invoke('PATCH', { scope: 'profile', settings: { defaultAudio: 'dub', autoplayNext: false } });
    expect(response.status).toBe(200);
    const write = store.calls.find(call => call.sql.includes('INSERT INTO user_viewing_profile_settings'));
    expect(write?.values).toEqual(['account-1', 'profile-2', expect.any(String), expect.any(Number)]);
    expect(store.calls.some(call => call.sql.includes('INSERT INTO user_account_settings'))).toBe(false);
  });

  it('rejects profile keys from the account scope and unknown settings', async () => {
    const store = setup();
    expect((await store.invoke('PATCH', { scope: 'account', settings: { autoplayNext: false } })).status).toBe(400);
    expect((await store.invoke('PATCH', { scope: 'profile', settings: { password: 'secret' } })).status).toBe(400);
  });

  it('rejects cross-site settings writes', async () => {
    const store = setup();
    const response = await store.invoke('PATCH', { scope: 'account', settings: { accent: 'blue' } }, 'https://evil.example');
    expect(response.status).toBe(403);
  });

  it('requires a signed-in account for persistent settings', async () => {
    vi.mocked(findSessionUser).mockResolvedValueOnce(null);
    const store = setup();
    const response = await store.invoke('GET');
    expect(response.status).toBe(401);
  });
});
