import { describe, expect, it } from 'vitest';
import app from './index';

describe('Anime Service Binding routes', () => {
  it('redirects numeric legacy Anime watch URLs to the shared player', async () => {
    const forwarded: string[] = [];
    const service = {
      async fetch(request: Request): Promise<Response> {
        const url = new URL(request.url);
        forwarded.push(`${url.pathname}${url.search}`);
        return new Response('anime worker');
      },
    };

    const response = await app.request(
      'https://kairo.example/anime/watch/11/1?autoplay=1',
      {},
      { ANIME_SERVICE: service } as never,
    );

    expect(response.status).toBe(308);
    expect(response.headers.get('Location')).toBe('/watch/anime/11/1?autoplay=1');
    expect(forwarded).toEqual([]);
  });


  it('redirects legacy Anime discovery destinations into the canonical KAIRO pages', async () => {
    const cases = [
      ['/anime/search?q=naruto', '/search?type=anime'],
      ['/anime/browse/popular', '/browse/popular?genre=anime'],
      ['/anime/schedule', '/schedule'],
      ['/anime/history', '/library?filter=history'],
      ['/anime/my-list', '/library?filter=watchlist'],
      ['/anime/frieren', '/title/anime/frieren'],
    ] as const;
    for (const [path, destination] of cases) {
      const response = await app.request('https://kairo.example' + path);
      expect(response.status).toBe(308);
      expect(response.headers.get('Location')).toBe(destination);
    }
  });

  it('redirects AnimeSchedule slug watch URLs to the shared player without proxying the old shell', async () => {
    const forwarded: string[] = [];
    const service = {
      async fetch(request: Request): Promise<Response> {
        const url = new URL(request.url);
        forwarded.push(url.pathname + url.search);
        return new Response('anime worker');
      },
    };
    const response = await app.request(
      'https://kairo.example/anime/watch/frieren/2?autoplay=1',
      {},
      { ANIME_SERVICE: service } as never,
    );
    expect(response.status).toBe(308);
    expect(response.headers.get('Location')).toBe('/watch/anime/frieren/2?autoplay=1');
    expect(forwarded).toEqual([]);
  });

  it('forwards the /api/anime namespace without changing its path or query', async () => {
    const forwarded: string[] = [];
    const service = {
      async fetch(request: Request): Promise<Response> {
        const url = new URL(request.url);
        forwarded.push(`${url.pathname}${url.search}`);
        return Response.json({ success: true });
      },
    };

    const response = await app.request(
      'https://kairo.example/api/anime/search?query=naruto&page=1',
      {},
      { ANIME_SERVICE: service } as never,
    );

    expect(response.status).toBe(200);
    expect(forwarded).toEqual(['/api/anime/search?query=naruto&page=1']);
  });
});
