import { describe, expect, it } from 'vitest';
import app from './index';

describe('Anime Service Binding routes', () => {
  it('strips the /anime mount prefix before forwarding UI and asset paths', async () => {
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

    expect(response.status).toBe(200);
    expect(await response.text()).toBe('anime worker');
    expect(forwarded).toEqual(['/watch/11/1?autoplay=1']);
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
