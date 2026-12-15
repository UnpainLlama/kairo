import { describe, expect, it } from 'vitest';
import app from './index';

describe('platform section registry', () => {
  it('separates section enablement from catalogue-provider availability', async () => {
    const response = await app.request(
      'https://kairo.example/api/v1/platform/sections',
      {},
      {
        MOVIES_SECTION_ENABLED: 'true',
        ANIME_SECTION_ENABLED: 'true',
        MOVIES_TMDB_ENABLED: 'false',
        MOVIES_TMDB_TERMS_APPROVED: 'false',
        TMDB_ACCESS_TOKEN: 'must-not-be-returned',
        ANIME_SERVICE: {
          async fetch() {
            return Response.json({ success: true, data: { status: 'ok' } });
          },
        },
      } as never,
    );

    expect(response.status).toBe(200);
    const payload = await response.json() as {
      data: { sections: Array<{ id: string; enabled: boolean; status: string; catalogueStatus?: string }> };
    };
    const movies = payload.data.sections.find((section) => section.id === 'movies');
    const anime = payload.data.sections.find((section) => section.id === 'anime');
    expect(movies).toMatchObject({ enabled: true, status: 'enabled', catalogueStatus: 'disabled' });
    expect(anime).toMatchObject({ enabled: true, status: 'enabled' });
    expect(JSON.stringify(payload)).not.toContain('must-not-be-returned');
  });

  it('reports an enabled TMDB integration with a missing token as unavailable', async () => {
    const response = await app.request(
      'https://kairo.example/api/v1/platform/sections',
      {},
      {
        MOVIES_SECTION_ENABLED: 'true',
        MOVIES_TMDB_ENABLED: 'true',
        MOVIES_TMDB_TERMS_APPROVED: 'true',
      } as never,
    );
    const payload = await response.json() as {
      data: { sections: Array<{ id: string; catalogueStatus?: string }> };
    };
    expect(response.status).toBe(200);
    expect(payload.data.sections.find((section) => section.id === 'movies')?.catalogueStatus).toBe('unavailable');
  });

  it('reports disabled sections and an unconfigured Anime service without failing Kairo Center', async () => {
    const response = await app.request(
      'https://kairo.example/api/v1/platform/sections',
      {},
      {
        MOVIES_SECTION_ENABLED: 'false',
        ANIME_SECTION_ENABLED: 'true',
      } as never,
    );

    expect(response.status).toBe(200);
    const payload = await response.json() as {
      data: { sections: Array<{ id: string; enabled: boolean; status: string }> };
    };
    expect(payload.data.sections.find((section) => section.id === 'movies')).toMatchObject({
      enabled: false,
      status: 'disabled',
    });
    expect(payload.data.sections.find((section) => section.id === 'anime')).toMatchObject({
      enabled: true,
      status: 'unavailable',
    });
  });

  it('blocks direct Anime requests when the section is disabled', async () => {
    let calls = 0;
    const response = await app.request(
      'https://kairo.example/anime/watch/title/1',
      {},
      {
        ANIME_SECTION_ENABLED: 'false',
        ANIME_SERVICE: {
          async fetch() {
            calls += 1;
            return new Response('should not be called');
          },
        },
      } as never,
    );
    const payload = await response.json() as { error?: { code?: string } };
    expect(response.status).toBe(503);
    expect(payload.error?.code).toBe('SECTION_DISABLED');
    expect(calls).toBe(0);
  });

  it('blocks Movies API requests when the section is disabled', async () => {
    const response = await app.request(
      'https://kairo.example/api/v1/movies/discover',
      {},
      { MOVIES_SECTION_ENABLED: 'false' } as never,
    );
    const payload = await response.json() as { error?: { code?: string } };
    expect(response.status).toBe(503);
    expect(payload.error?.code).toBe('SECTION_DISABLED');
  });

  it('does not probe a disabled Anime service', async () => {
    let calls = 0;
    const response = await app.request(
      'https://kairo.example/api/v1/platform/sections',
      {},
      {
        ANIME_SECTION_ENABLED: 'false',
        ANIME_SERVICE: {
          async fetch() {
            calls += 1;
            return Response.json({ success: true, data: { status: 'ok' } });
          },
        },
      } as never,
    );
    const payload = await response.json() as {
      data: { sections: Array<{ id: string; enabled: boolean; status: string }> };
    };
    expect(response.status).toBe(200);
    expect(calls).toBe(0);
    expect(payload.data.sections.find((section) => section.id === 'anime')).toMatchObject({
      enabled: false,
      status: 'disabled',
    });
  });
});
