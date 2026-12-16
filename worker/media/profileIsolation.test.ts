import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '../auth/session';

vi.mock('../auth/session', async () => {
  const actual = await vi.importActual<typeof import('../auth/session')>('../auth/session');
  return { ...actual, findSessionUser: vi.fn() };
});

import { findSessionUser } from '../auth/session';
import app from '../index';

const sessionUser: SessionUser = {
  id: 'account-a',
  displayName: 'Account A',
  email: 'a@example.com',
  emailVerifiedAt: null,
  role: 'user',
  profileId: 'profile-a2',
  activeProfile: {
    id: 'profile-a2',
    name: 'Profile A2',
    avatarId: 'profile-02',
    hasPin: false,
  },
};

type Call = { sql: string; values: unknown[] };

function database() {
  const calls: Call[] = [];
  const db = {
    prepare(sql: string) {
      return {
        bind(...values: unknown[]) {
          calls.push({ sql, values });
          return {
            all: async () => ({ results: [] }),
            first: async () => null,
            run: async () => ({ success: true, meta: { changes: 1 } }),
          };
        },
      };
    },
    batch: async (statements: unknown[]) => statements.map(() => ({ success: true, meta: { changes: 1 } })),
  };
  return { db: db as unknown as D1Database, calls };
}

async function request(
  db: D1Database,
  method: string,
  path: string,
  body?: unknown,
): Promise<Response> {
  const headers = new Headers({
    Cookie: 'kairo_session=test-session-token',
    Origin: 'https://kairo.example',
  });
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  return app.request(
    'https://kairo.example' + path,
    {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    { DB: db } as never,
  );
}

const now = Date.now();
const mediaLibraryBody = {
  mediaType: 'tv',
  providerId: 'tmdb',
  externalId: '42',
  status: 'watchlist',
  isFavorite: true,
  rating: 8,
  // These must never override the authenticated server-side session.
  userId: 'account-b',
  profileId: 'profile-b1',
};
const legacyMovieLibraryBody = {
  providerId: 'tmdb',
  externalId: '42',
  status: 'watchlist',
  isFavorite: true,
  rating: 8,
  userId: 'account-b',
  profileId: 'profile-b1',
};
const movieProgressBody = {
  providerId: 'tmdb',
  externalId: '42',
  currentTime: 120,
  duration: 1800,
  completed: false,
  updatedAt: now,
  userId: 'account-b',
  profileId: 'profile-b1',
};
const tvProgressBody = {
  providerId: 'tmdb',
  externalId: '42',
  seasonNumber: 1,
  episodeNumber: 2,
  currentTime: 120,
  duration: 1800,
  completed: false,
  updatedAt: now,
  userId: 'account-b',
  profileId: 'profile-b1',
};

const routeCases = [
  {
    name: 'unified Movie/TV library list',
    method: 'GET',
    path: '/api/v1/me/media/library?userId=account-b&profileId=profile-b1',
    table: 'user_movie_library_refs',
    body: undefined,
  },
  {
    name: 'unified Movie/TV library write',
    method: 'POST',
    path: '/api/v1/me/media/library',
    table: 'user_movie_library_refs',
    body: mediaLibraryBody,
  },
  {
    name: 'unified Movie/TV library delete',
    method: 'DELETE',
    path: '/api/v1/me/media/library/movie/tmdb/42',
    table: 'user_movie_library_refs',
    body: undefined,
  },
  {
    name: 'legacy Movie library list',
    method: 'GET',
    path: '/api/v1/me/movies/library?userId=account-b&profileId=profile-b1',
    table: 'user_movie_library_refs',
    body: undefined,
  },
  {
    name: 'legacy Movie library write',
    method: 'POST',
    path: '/api/v1/me/movies/library',
    table: 'user_movie_library_refs',
    body: legacyMovieLibraryBody,
  },
  {
    name: 'legacy Movie library delete',
    method: 'DELETE',
    path: '/api/v1/me/movies/library/tmdb/42',
    table: 'user_movie_library_refs',
    body: undefined,
  },
  {
    name: 'Movie progress list',
    method: 'GET',
    path: '/api/v1/me/movies/progress',
    table: 'user_movie_watch_progress',
    body: undefined,
  },
  {
    name: 'Movie progress detail',
    method: 'GET',
    path: '/api/v1/me/movies/progress?providerId=tmdb&externalId=42&profileId=profile-b1',
    table: 'user_movie_watch_progress',
    body: undefined,
  },
  {
    name: 'Movie progress write',
    method: 'POST',
    path: '/api/v1/me/movies/progress',
    table: 'user_movie_watch_progress',
    body: movieProgressBody,
  },
  {
    name: 'Movie progress delete',
    method: 'DELETE',
    path: '/api/v1/me/movies/progress/tmdb/42',
    table: 'user_movie_watch_progress',
    body: undefined,
  },
  {
    name: 'TV episode progress list',
    method: 'GET',
    path: '/api/v1/me/tv/episodes/progress',
    table: 'user_tv_episode_watch_progress',
    body: undefined,
  },
  {
    name: 'TV episode progress detail',
    method: 'GET',
    path: '/api/v1/me/tv/episodes/progress?providerId=tmdb&externalId=42&seasonNumber=1&episodeNumber=2&profileId=profile-b1',
    table: 'user_tv_episode_watch_progress',
    body: undefined,
  },
  {
    name: 'TV episode progress write',
    method: 'POST',
    path: '/api/v1/me/tv/episodes/progress',
    table: 'user_tv_episode_watch_progress',
    body: tvProgressBody,
  },
  {
    name: 'TV episode progress delete',
    method: 'DELETE',
    path: '/api/v1/me/tv/episodes/progress/tmdb/42/1/2',
    table: 'user_tv_episode_watch_progress',
    body: undefined,
  },
] as const;

beforeEach(() => {
  vi.mocked(findSessionUser).mockResolvedValue(sessionUser);
});

describe('Movies/TV account and profile isolation', () => {
  it.each(routeCases)('$name binds the server session account and active profile', async scenario => {
    const store = database();
    const response = await request(store.db, scenario.method, scenario.path, scenario.body);

    expect(response.status).toBe(200);
    const call = store.calls.find(item => item.sql.includes(scenario.table));
    expect(call).toBeDefined();
    expect(call?.values.slice(0, 2)).toEqual(['account-a', 'profile-a2']);
    expect(call?.sql).toMatch(/user_id|userId/i);
    expect(call?.sql).toMatch(/profile_id|profileId/i);
  });

  it.each(routeCases)('$name rejects a missing or expired session before database access', async scenario => {
    vi.mocked(findSessionUser).mockResolvedValueOnce(null);
    const store = database();
    const response = await request(store.db, scenario.method, scenario.path, scenario.body);

    expect(response.status).toBe(401);
    expect(store.calls).toHaveLength(0);
  });
});
