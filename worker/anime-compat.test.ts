import { describe, expect, it } from 'vitest';
import { handleKairoAnimeApi, type AnimeServiceBinding } from './anime-compat';

describe('original Kairo Anime API compatibility', () => {
  it('maps the original search contract to filtered Kitsu search results', async () => {
    const seen: URL[] = [];
    const service: AnimeServiceBinding = {
      async fetch(request) {
        const url = new URL(request.url);
        seen.push(url);
        return Response.json({
          success: true,
          data: {
            page: 1,
            perPage: 8,
            total: 1,
            hasNextPage: false,
            results: [{
              id: '11',
              title: { english: 'Naruto', romaji: 'Naruto', native: 'ナルト' },
              description: 'A young ninja seeks recognition.',
              coverImage: { large: 'https://media.example/naruto.jpg' },
              bannerImage: { large: 'https://media.example/naruto-banner.jpg' },
              format: 'TV',
              status: 'RELEASING',
              episodes: 220,
              score: 84.2,
              season: 'FALL',
              seasonYear: 2002,
              genres: ['Action'],
            }],
          },
        });
      },
    };

    const response = await handleKairoAnimeApi(
      new Request('https://kairo.example/api/v1/catalog/search?q=naruto&limit=8&genre=Action&format=series&status=airing'),
      service,
    );
    const payload = await response.json() as {
      success: boolean;
      data: { items: Array<Record<string, unknown>> };
      meta: Record<string, unknown>;
    };

    expect(response.status).toBe(200);
    expect(payload.success).toBe(true);
    expect(payload.data.items[0]).toMatchObject({
      id: '11',
      slug: '11',
      title: 'Naruto',
      format: 'series',
      status: 'airing',
      rating: 8.4,
      episodeCount: 220,
      genres: ['Action'],
    });
    expect(payload.meta).toMatchObject({ page: 1, limit: 8, total: 1, hasNextPage: false });
    expect(seen[0].pathname).toBe('/api/anime/search');
    expect(seen[0].searchParams.get('query')).toBe('naruto');
    expect(seen[0].searchParams.get('genre')).toBe('Action');
    expect(seen[0].searchParams.get('format')).toBe('TV');
    expect(seen[0].searchParams.get('status')).toBe('RELEASING');
  });

  it('preserves numeric Kitsu IDs and maps detail data into the original page shape', async () => {
    const service: AnimeServiceBinding = {
      async fetch() {
        return Response.json({
          success: true,
          data: {
            id: '1555',
            title: { english: 'Naruto: Shippuden', romaji: 'Naruto Shippuden' },
            description: 'The sequel series.',
            coverImage: { large: 'https://media.example/shippuden.jpg' },
            format: 'TV',
            status: 'FINISHED',
            episodes: 500,
            score: 85,
            year: 2007,
            genres: ['Action', 'Adventure'],
            siteUrl: 'https://kitsu.io/anime/1555',
          },
        });
      },
    };

    const response = await handleKairoAnimeApi(
      new Request('https://kairo.example/api/v1/anime/1555'),
      service,
    );
    const payload = await response.json() as { data: Record<string, unknown> };

    expect(payload.data).toMatchObject({
      id: '1555',
      slug: '1555',
      title: 'Naruto: Shippuden',
      status: 'finished',
      episodeCount: 500,
      altTitles: ['Naruto Shippuden', 'Naruto: Shippuden'],
    });
  });

  it('adapts AnimeParadise episode IDs to the existing server/player contract', async () => {
    const seen: URL[] = [];
    const service: AnimeServiceBinding = {
      async fetch(request) {
        const url = new URL(request.url);
        seen.push(url);
        if (url.pathname === '/api/anime/episodes/11') {
          return Response.json({
            success: true,
            data: {
              provider: 'animeparadise',
              mediaId: 'ap-naruto',
              episodes: [{ id: 'ap-episode-1', number: 1, title: 'Enter: Naruto Uzumaki!' }],
            },
          });
        }
        if (url.pathname === '/api/anime/stream') {
          return Response.json({
            success: true,
            data: { provider: 'animeparadise', type: 'hls', url: 'https://kairo.example/api/anime/stream-proxy?url=https%3A%2F%2Fstream.animeparadise.moe%2Ffile.m3u8' },
          });
        }
        return new Response('Not found', { status: 404 });
      },
    };

    const list = await handleKairoAnimeApi(
      new Request('https://kairo.example/api/v1/anime/11/episodes?page=1&limit=50'),
      service,
    );
    const listPayload = await list.json() as { data: { items: Array<Record<string, unknown>> } };
    expect(listPayload.data.items[0]).toMatchObject({
      id: 'ap-episode-1',
      animeId: '11',
      episodeNumber: 1,
      title: 'Enter: Naruto Uzumaki!',
    });

    const servers = await handleKairoAnimeApi(
      new Request('https://kairo.example/api/v1/anime/11/episodes/1/servers'),
      service,
    );
    const serversPayload = await servers.json() as { data: { items: Array<Record<string, unknown>> } };
    expect(serversPayload.data.items).toEqual([{ id: 'ap-episode-1', type: 'sub', name: 'AnimeParadise' }]);

    const playback = await handleKairoAnimeApi(
      new Request('https://kairo.example/api/v1/anime/11/episodes/1/servers/ap-episode-1/playback'),
      service,
    );
    const playbackPayload = await playback.json() as { data: Record<string, unknown> };
    expect(playbackPayload.data).toMatchObject({
      source: {
        provider: 'AnimeParadise',
        protocol: 'hls',
        manifestUrl: 'https://kairo.example/api/anime/stream-proxy?url=https%3A%2F%2Fstream.animeparadise.moe%2Ffile.m3u8',
      },
      urlValidated: true,
    });
    expect(seen.filter((url) => url.pathname === '/api/anime/episodes/11')).toHaveLength(3);
    expect(seen.at(-1)?.searchParams.get('mediaId')).toBe('ap-naruto');
    expect(seen.at(-1)?.searchParams.get('episodeId')).toBe('ap-episode-1');
  });

  it('fails closed when a playback request selects an episode ID not in the catalogue listing', async () => {
    const service: AnimeServiceBinding = {
      async fetch() {
        return Response.json({
          success: true,
          data: { mediaId: 'ap-naruto', episodes: [{ id: 'ap-episode-1', number: 1 }] },
        });
      },
    };

    const response = await handleKairoAnimeApi(
      new Request('https://kairo.example/api/v1/anime/11/episodes/1/servers/other-episode/playback'),
      service,
    );

    expect(response.status).toBe(404);
    const payload = await response.json() as { error?: { code?: string } };
    expect(payload.error?.code).toBe('EPISODE_NOT_FOUND');
  });
});
