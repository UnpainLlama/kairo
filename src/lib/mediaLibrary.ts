import type { MediaType } from './media';

export type TimestampedMediaIdentity = {
  mediaType: MediaType;
  providerId: string;
  externalId: string;
  updatedAt: number;
};

/** Combine Movies and TV library items, dedupe by namespaced media identity, newest first. */
export function mergeMediaLibraryItems<T extends TimestampedMediaIdentity>(items: readonly T[]): T[] {
  const unique = new Map<string, T>();
  for (const item of items) {
    const key = item.mediaType + ':' + item.providerId + ':' + item.externalId;
    const previous = unique.get(key);
    if (!previous || item.updatedAt >= previous.updatedAt) unique.set(key, item);
  }
  return [...unique.values()].sort((a, b) => b.updatedAt - a.updatedAt);
}
