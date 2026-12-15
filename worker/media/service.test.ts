import { describe, expect, it, vi } from 'vitest';
import { MemoryCache } from '../cache';
import type { MediaCatalogProvider, MediaDiscoverQuery, MediaPage } from './types';
import { createMediaCatalogService } from './service';

function hash(value: string): string {
  let result = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    result ^= value.charCodeAt(i);
    result = Math.imul(result, 0x01000193);
  }
  return (result >>> 0).toString(36);
}

describe('media discovery cache versioning', () => {
  it('does not reuse pre-filter cached discovery pages after the catalogue query changes', async () => {
    const now = 1_800_000_000_000;
    const cache = new MemoryCache(() => now);
    const query: MediaDiscoverQuery = { type: 'movie', kind: 'upcoming', page: 1 };
    const oldKey = 'media:discover:' + hash(JSON.stringify(query));
    const stalePage: MediaPage = {
      items: [],
      page: 1,
      totalPages: 1,
      totalResults: 1,
    };
    await cache.put(oldKey, {
      value: stalePage,
      freshUntil: now + 60_000,
      staleUntil: now + 86_400_000,
    }, 86_400);

    const freshPage: MediaPage = {
      items: [{
        mediaType: 'movie',
        providerId: 'tmdb',
        externalId: '9999',
        title: 'Avengers: Doomsday',
        originalTitle: 'Avengers: Doomsday',
        overview: '',
        releaseDate: '2026-12-18',
        releaseYear: 2026,
        originalLanguage: 'en',
        posterUrl: null,
        backdropUrl: null,
        voteAverage: null,
        voteCount: 0,
        popularity: 10,
        adult: false,
      }],
      page: 1,
      totalPages: 1,
      totalResults: 1,
    };
    const discover = vi.fn(async () => freshPage);
    const provider = { id: 'tmdb', discover } as unknown as MediaCatalogProvider;
    const service = createMediaCatalogService(provider, cache, () => now);

    const result = await service.discover(query);

    expect(discover).toHaveBeenCalledTimes(1);
    expect(result.cache).toBe('miss');
    expect(result.data.items[0]?.title).toBe('Avengers: Doomsday');
  });
});
