export type MediaLibraryStatus = 'watchlist' | 'watched';
export type MediaLibraryInput = {
  mediaType: 'movie' | 'tv';
  providerId: 'tmdb';
  externalId: string;
  status: MediaLibraryStatus | null;
  isFavorite: boolean;
  rating: number | null;
};

/** Validate a unified TMDB movie/TV library write before it reaches D1. */
export function parseMediaLibraryInput(value: unknown): MediaLibraryInput | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const mediaType = row.mediaType;
  const providerId = typeof row.providerId === 'string' ? row.providerId.trim().toLowerCase() : '';
  const externalId = typeof row.externalId === 'string' ? row.externalId.trim() : '';
  const status = row.status;
  const isFavorite = row.isFavorite;
  const rating = row.rating === null || row.rating === undefined ? null : Number(row.rating);

  if (
    (mediaType !== 'movie' && mediaType !== 'tv') ||
    providerId !== 'tmdb' ||
    !/^[1-9][0-9]{0,11}$/.test(externalId) ||
    (status !== null && status !== 'watchlist' && status !== 'watched') ||
    typeof isFavorite !== 'boolean' ||
    (rating !== null && (!Number.isFinite(rating) || rating < 0 || rating > 10))
  ) return null;

  return {
    mediaType,
    providerId: 'tmdb',
    externalId,
    status: status as MediaLibraryStatus | null,
    isFavorite,
    rating,
  };
}
