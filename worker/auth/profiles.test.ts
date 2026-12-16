import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./session', () => ({
  findSessionUser: vi.fn(),
  hasRecentSession: vi.fn(),
  hashToken: vi.fn().mockResolvedValue('hashed-session-token'),
  readSessionCookie: vi.fn().mockReturnValue('session-token'),
}));

vi.mock('./profile-pin', () => ({
  hashProfilePin: vi.fn().mockResolvedValue('new-pin-hash'),
  verifyProfilePin: vi.fn().mockResolvedValue(true),
}));

import { findSessionUser, readSessionCookie } from './session';
import { verifyProfilePin } from './profile-pin';
import { registerViewingProfileRoutes } from './profiles';

type Handler = (context: any) => Promise<Response>;

const user = {
  id: 'account-1',
  displayName: 'Account owner',
  email: 'owner@example.com',
  emailVerifiedAt: null,
  role: 'user' as const,
  profileId: 'default-account-1',
  activeProfile: {
    id: 'default-account-1',
    name: 'Account owner',
    avatarId: 'profile-01',
      hasPin: false,
  },
};

const profileRow = {
  id: 'profile-2',
  userId: 'account-1',
  name: 'Second viewer',
  avatarId: 'profile-02',
  isDefault: 0,
  pinHash: 'pbkdf2-sha256$stored-verifier',
  createdAt: 100,
  updatedAt: 100,
};

function registerHandlers(db: D1Database, headerOverrides: Record<string, string> = {}) {
  const handlers = new Map<string, Handler>();
  registerViewingProfileRoutes({
    get: (path: string, handler: Handler) => handlers.set('GET ' + path, handler),
    post: (path: string, handler: Handler) => handlers.set('POST ' + path, handler),
    patch: (path: string, handler: Handler) => handlers.set('PATCH ' + path, handler),
    delete: (path: string, handler: Handler) => handlers.set('DELETE ' + path, handler),
  } as any);

  function invoke(method: string, path: string, body: unknown = null, params: Record<string, string> = {}) {
    const handler = handlers.get(method + ' ' + path);
    if (!handler) throw new Error('Missing route ' + method + ' ' + path);
    const headers: Record<string, string> = {
      Origin: 'https://kairo.example',
      Cookie: 'kairo_session=session-token',
      'CF-Connecting-IP': '192.0.2.50',
      ...headerOverrides,
    };
    return handler({
      env: { DB: db },
      req: {
        url: 'https://kairo.example' + path,
        header: (name: string) => headers[name] ?? headers[name.toLowerCase()],
        json: async () => body,
        param: (name: string) => params[name],
      },
      get: (name: string) => name === 'requestId' ? 'profiles-test' : undefined,
      json: (payload: unknown, status = 200) => new Response(JSON.stringify(payload), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    });
  }
  return { invoke };
}

function database(options: {
  profiles?: any[];
  selectedProfile?: any;
  attempts?: number;
} = {}) {
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const db = {
    prepare(sql: string) {
      return {
        bind(...values: unknown[]) {
          calls.push({ sql, values });
          return {
            all: async () => ({ results: options.profiles ?? [] }),
            first: async () => {
              if (sql.includes('FROM user_viewing_profiles') && sql.includes('AND id = ?')) {
                return options.selectedProfile ?? null;
              }
              if (sql.includes('INSERT INTO auth_rate_limits')) return { attempts: options.attempts ?? 1 };
              return null;
            },
            run: async () => ({ success: true, meta: { changes: 1 } }),
          };
        },
      };
    },
    batch: async (statements: any[]) => statements.map(() => ({ success: true, meta: { changes: 1 } })),
  };
  return { db: db as unknown as D1Database, calls };
}

beforeEach(() => {
  vi.mocked(findSessionUser).mockResolvedValue(user);
  vi.mocked(readSessionCookie).mockReturnValue('session-token');
  vi.mocked(verifyProfilePin).mockResolvedValue(true);
});

describe('viewing profile routes', () => {
  it('requires an authenticated account before listing profiles', async () => {
    vi.mocked(findSessionUser).mockResolvedValueOnce(null);
    const store = database();
    const { invoke } = registerHandlers(store.db);
    const response = await invoke('GET', '/api/v1/me/profiles');
    expect(response.status).toBe(401);
  });

  it('lists only the session account profiles and never returns a PIN hash', async () => {
    const store = database({ profiles: [profileRow] });
    const { invoke } = registerHandlers(store.db);
    const response = await invoke('GET', '/api/v1/me/profiles');
    const payload = await response.json() as any;

    expect(response.status).toBe(200);
    expect(store.calls[0].values).toEqual(['account-1']);
    expect(payload.data.items[0]).toMatchObject({
      id: 'profile-2',
      name: 'Second viewer',
      hasPin: true,
      isDefault: false,
    });
    expect(payload.data.items[0]).not.toHaveProperty('pinHash');
    expect(payload.data.activeProfileId).toBe('default-account-1');
  });

  it('does not disclose or update a profile owned by another account', async () => {
    const store = database({ selectedProfile: null });
    const { invoke } = registerHandlers(store.db);
    const response = await invoke('PATCH', '/api/v1/me/profiles/:profileId', {
      name: 'Changed name',
    }, { profileId: 'foreign-profile' });

    expect(response.status).toBe(404);
    expect(store.calls[0].values).toEqual(['account-1', 'foreign-profile']);
    expect(store.calls.some(call => call.sql.startsWith('UPDATE user_viewing_profiles'))).toBe(false);
  });

  it('clears only the profile counter after a successful PIN and retains the IP counter', async () => {
    const store = database({ selectedProfile: profileRow });
    const { invoke } = registerHandlers(store.db);
    const response = await invoke('POST', '/api/v1/me/profiles/:profileId/select', {
      pin: '1234',
    }, { profileId: 'profile-2' });

    expect(response.status).toBe(200);
    const increments = store.calls.filter(call => call.sql.includes('INSERT INTO auth_rate_limits'));
    expect(increments).toHaveLength(2);
    const [profileBucket, ipBucket] = increments;
    expect(String(profileBucket.values[0])).toMatch(/^[a-f0-9]{64}$/);
    expect(String(ipBucket.values[0])).toMatch(/^[a-f0-9]{64}$/);
    expect(profileBucket.values[0]).not.toBe(ipBucket.values[0]);

    const deletes = store.calls.filter(call => call.sql.startsWith('DELETE FROM auth_rate_limits'));
    expect(deletes).toHaveLength(1);
    expect(deletes[0].values).toEqual([profileBucket.values[0]]);
    expect(deletes[0].values[0]).not.toBe(ipBucket.values[0]);
  });

  it('does not clear either counter after an incorrect PIN', async () => {
    vi.mocked(verifyProfilePin).mockResolvedValueOnce(false);
    const store = database({ selectedProfile: profileRow });
    const { invoke } = registerHandlers(store.db);
    const response = await invoke('POST', '/api/v1/me/profiles/:profileId/select', {
      pin: '1234',
    }, { profileId: 'profile-2' });

    expect(response.status).toBe(401);
    expect(store.calls.filter(call => call.sql.startsWith('DELETE FROM auth_rate_limits'))).toHaveLength(0);
  });

  it.each([
    { edgeIp: '2001:0db8:0:0:0:0:0:1', normalized: '2001:db8::1' },
    { edgeIp: '2001:db8::1', normalized: '2001:db8::1' },
  ])('canonicalizes IPv6 before hashing the shared IP bucket ($edgeIp)', async ({ edgeIp, normalized }) => {
    const store = database({ selectedProfile: profileRow });
    const { invoke } = registerHandlers(store.db, { 'CF-Connecting-IP': edgeIp });
    const response = await invoke('POST', '/api/v1/me/profiles/:profileId/select', {
      pin: '1234',
    }, { profileId: 'profile-2' });

    expect(response.status).toBe(200);
    const increments = store.calls.filter(call => call.sql.includes('INSERT INTO auth_rate_limits'));
    expect(increments).toHaveLength(2);
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('profile-pin:ip:' + normalized));
    const expectedKey = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
    expect(increments[1].values[0]).toBe(expectedKey);
  });

  it.each(['', 'unknown', '999.999.999.999', '::::'])(
    'does not create a shared IP bucket for invalid edge IP %j',
    async edgeIp => {
      const store = database({ selectedProfile: profileRow });
      const { invoke } = registerHandlers(store.db, { 'CF-Connecting-IP': edgeIp });
      const response = await invoke('POST', '/api/v1/me/profiles/:profileId/select', {
        pin: '1234',
      }, { profileId: 'profile-2' });

      expect(response.status).toBe(200);
      const increments = store.calls.filter(call => call.sql.includes('INSERT INTO auth_rate_limits'));
      expect(increments).toHaveLength(1);
      expect(String(increments[0].values[0])).toMatch(/^[a-f0-9]{64}$/);
    },
  );

  it('counts malformed PIN submissions without invoking the PIN verifier', async () => {
    const store = database({ selectedProfile: profileRow });
    const { invoke } = registerHandlers(store.db);
    const response = await invoke('POST', '/api/v1/me/profiles/:profileId/select', {
      pin: 'not-a-pin',
    }, { profileId: 'profile-2' });

    expect(response.status).toBe(401);
    expect(store.calls.filter(call => call.sql.includes('INSERT INTO auth_rate_limits'))).toHaveLength(2);
    expect(verifyProfilePin).not.toHaveBeenCalled();
    expect(store.calls.some(call => call.sql.startsWith('DELETE FROM auth_rate_limits'))).toBe(false);
  });

  it('rate limits incorrect PIN attempts before changing the active profile using atomic UPSERTs', async () => {
    const store = database({ selectedProfile: profileRow, attempts: 9 });
    const { invoke } = registerHandlers(store.db);
    const response = await invoke('POST', '/api/v1/me/profiles/:profileId/select', {
      pin: '1234',
    }, { profileId: 'profile-2' });

    expect(response.status).toBe(429);
    const increments = store.calls.filter(call => call.sql.includes('INSERT INTO auth_rate_limits'));
    expect(increments).toHaveLength(2);
    for (const increment of increments) {
      expect(increment.sql).toContain('ON CONFLICT(bucket_key) DO UPDATE');
      expect(increment.sql).toContain('attempts = CASE WHEN window_started_at <= ? THEN 1 ELSE attempts + 1 END');
    }
    expect(store.calls.some(call => call.sql.startsWith('UPDATE sessions SET active_profile_id'))).toBe(false);
  });
});
