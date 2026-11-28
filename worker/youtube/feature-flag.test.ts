import { describe, expect, it } from 'vitest';
import app from '../index';

describe('temporary YouTube feature gate', () => {
  it.each([
    '/api/v1/youtube/innertube/search?q=astronomy',
    '/api/v1/youtube/history',
    '/api/v1/auth/youtube',
    '/api/v1/auth/youtube/status',
  ])('blocks %s when YouTube is disabled', async (path) => {
    const response = await app.request(
      path,
      {},
      {
        YOUTUBE_ENABLED: 'false',
      } as any,
    );

    expect(response.status).toBe(404);
    const payload = await response.json() as { error?: { code?: string } };
    expect(payload.error?.code).toBe('YOUTUBE_DISABLED');
  });
});
