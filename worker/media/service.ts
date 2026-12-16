import type { ResponseCache } from '../cache';
import { ProviderError } from '../errors';
import type {
  MediaCatalogProvider,
  MediaDetail,
  MediaDiscoverQuery,
  MediaEpisode,
  MediaGenre,
  MediaSeasonDetail,
  MediaPage,
  MediaSearchQuery,
  MediaType,
} from './types';

type CacheEntry<T> = { value: T; freshUntil: number; staleUntil: number };
export type MediaCacheState = 'hit' | 'miss' | 'stale';
export type MediaServiceResult<T> = { data: T; cache: MediaCacheState };

function hash(value: string): string {
  let result = 0x811c9dc5;
  for (let i = 0; i < value.length; i += 1) {
    result ^= value.charCodeAt(i);
    result = Math.imul(result, 0x01000193);
  }
  return (result >>> 0).toString(36);
}

/** Shares the existing response cache while namespacing media records apart from legacy movie keys. */
export function createMediaCatalogService(
  provider: MediaCatalogProvider,
  cache: ResponseCache,
  now: () => number = Date.now,
  timeoutMs = 8000,
) {
  async function resolve<T>(
    key: string,
    freshSeconds: number,
    staleSeconds: number,
    run: (signal: AbortSignal) => Promise<T>,
  ): Promise<MediaServiceResult<T>> {
    const cacheKey = `media:${key}`;
    const cached = await cache.get<CacheEntry<T>>(cacheKey);
    if (cached && cached.freshUntil > now()) return { data: cached.value, cache: 'hit' };

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const data = await run(controller.signal);
      await cache.put(cacheKey, {
        value: data,
        freshUntil: now() + freshSeconds * 1000,
        staleUntil: now() + staleSeconds * 1000,
      } satisfies CacheEntry<T>, staleSeconds);
      return { data, cache: 'miss' };
    } catch (error) {
      if (cached && cached.staleUntil > now()) return { data: cached.value, cache: 'stale' };
      if (error instanceof ProviderError) throw error;
      throw new ProviderError('unavailable', 'The media metadata provider is unavailable.');
    } finally {
      clearTimeout(timer);
    }
  }

  return {
    discover(query: MediaDiscoverQuery) {
      return resolve<MediaPage>(`discover:v2:${hash(JSON.stringify(query))}`, 20 * 60, 24 * 60 * 60,
        signal => provider.discover(query, signal));
    },
    search(query: MediaSearchQuery) {
      const normalized = { ...query, query: query.query.trim().replace(/\s+/g, ' ').toLocaleLowerCase() };
      return resolve<MediaPage>(`search:${hash(JSON.stringify(normalized))}`, 5 * 60, 60 * 60,
        signal => provider.search(query, signal));
    },
    byId(mediaType: MediaType, externalId: string) {
      return resolve<MediaDetail>(`detail:${mediaType}:${hash(externalId)}`, 6 * 60 * 60, 24 * 60 * 60,
        signal => provider.byId(mediaType, externalId, signal));
    },
    genres(mediaType: MediaType, language: string) {
      return resolve<MediaGenre[]>(`genres:${mediaType}:${hash(language)}`, 24 * 60 * 60, 7 * 24 * 60 * 60,
        signal => provider.genres(mediaType, language, signal));
    },
    seasonByNumber(externalId: string, seasonNumber: number) {
      return resolve<MediaSeasonDetail>(`season:tv:${hash(externalId)}:${seasonNumber}`, 24 * 60 * 60, 7 * 24 * 60 * 60,
        signal => provider.seasonByNumber(externalId, seasonNumber, signal));
    },
    episodeByNumber(externalId: string, seasonNumber: number, episodeNumber: number) {
      return resolve<MediaEpisode>(`episode:tv:${hash(externalId)}:${seasonNumber}:${episodeNumber}`, 24 * 60 * 60, 7 * 24 * 60 * 60,
        signal => provider.episodeByNumber(externalId, seasonNumber, episodeNumber, signal));
    },
  };
}
