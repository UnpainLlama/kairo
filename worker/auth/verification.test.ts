import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./session', () => ({
  createOpaqueToken: () => 'a'.repeat(43),
  hashToken: vi.fn().mockResolvedValue('verification-token-hash'),
  findSessionUser: vi.fn(),
  createSession: vi.fn(),
  sessionCookie: vi.fn(),
}));
import { findSessionUser } from './session';
import { registerAuthRoutes } from './routes';

type Handler = (context: any) => Promise<Response>;
const user = { id: 'account-1', email: 'person@example.com', emailVerifiedAt: null };

function setup(options: { token?: { id: string; userId: string }; attempts?: number } = {}) {
  const routes = new Map<string, Handler>();
  const calls: Array<{ sql: string; values: unknown[] }> = [];
  const db = {
    prepare(sql: string) {
      return {
        bind(...values: unknown[]) {
          calls.push({ sql, values });
          return {
            first: async () => {
              if (sql.includes('INSERT INTO auth_rate_limits')) return { attempts: options.attempts ?? 1 };
              if (sql.includes('FROM email_verification_tokens') && sql.includes('SELECT')) return options.token ?? null;
              return null;
            },
            run: async () => ({ success: true, meta: { changes: 1 } }),
          };
        },
      };
    },
    batch: async (items: unknown[]) => items.map(() => ({ success: true, meta: { changes: 1 } })),
  };
  registerAuthRoutes({
    get: (path: string, handler: Handler) => routes.set('GET ' + path, handler),
    post: (path: string, handler: Handler) => routes.set('POST ' + path, handler),
    delete: () => undefined,
  } as any);
  const invoke = (method: string, path: string, body: unknown = null, env: Record<string, unknown> = {}) => {
    const handler = routes.get(method + ' ' + path);
    if (!handler) throw new Error('Missing ' + method + ' ' + path);
    const requestHeaders: Record<string, string> = {
      origin: 'https://kairo.example',
      cookie: 'kairo_session=session-token',
      'cf-connecting-ip': '192.0.2.10',
    };
    const headers = new Map<string, string>();
    return handler({
      env: { DB: db, ...env },
      req: {
        url: 'https://kairo.example' + path + (path.endsWith('/verify') ? '?token=' + 'a'.repeat(43) : ''),
        header: (name: string) => requestHeaders[name.toLowerCase()],
        json: async () => body,
      },
      get: () => 'verify-test',
      header: (name: string, value: string, opts?: { append?: boolean }) => headers.set(name.toLowerCase(), value),
      redirect: (url: string, status = 302) => new Response(null, { status, headers: { Location: url } }),
      json: (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json' } }),
    });
  };
  return { invoke, calls };
}

beforeEach(() => {
  vi.mocked(findSessionUser).mockResolvedValue(user as any);
  vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 200 })));
});

describe('email verification flow', () => {
  it('consumes a valid one-time token and redirects to the verified state', async () => {
    const store = setup({ token: { id: 'token-1', userId: 'account-1' } });
    const response = await store.invoke('GET', '/api/v1/auth/email/verify');
    expect(response.status).toBe(302);
    expect(response.headers.get('Location')).toBe('https://kairo.example/verify-email?status=verified');
    expect(store.calls.some(call => call.sql.includes('UPDATE email_verification_tokens'))).toBe(true);
    expect(store.calls.some(call => call.sql.includes('UPDATE user_profiles SET email_verified_at'))).toBe(true);
  });

  it('sends a fresh verification link only for an authenticated unverified account', async () => {
    const store = setup();
    const response = await store.invoke('POST', '/api/v1/auth/email/verification/resend', {}, {
      RESEND_API_KEY: 'test-key', AUTH_EMAIL_FROM: 'KAIRO <noreply@example.com>', APP_BASE_URL: 'https://kairo.example',
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ success: true, data: { sent: true } });
    expect(store.calls.some(call => call.sql.includes('INSERT INTO email_verification_tokens'))).toBe(true);
  });

  it('does not send repeated links after the rate limit is reached', async () => {
    const store = setup({ attempts: 4 });
    const response = await store.invoke('POST', '/api/v1/auth/email/verification/resend', {}, {
      RESEND_API_KEY: 'test-key', AUTH_EMAIL_FROM: 'KAIRO <noreply@example.com>', APP_BASE_URL: 'https://kairo.example',
    });
    expect(response.status).toBe(429);
  });
});
