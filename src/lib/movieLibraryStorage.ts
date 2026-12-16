import { readBrowserJson, writeBrowserJson, dispatchBrowserChange } from './browserPersistence';
import type { MediaType, MediaSummary } from './media';
import type { MovieSummary } from './movies';

export type MovieLibraryStatus = 'watchlist' | 'watched';

/** Shared metadata shape accepted from the Movie and unified Movies + TV catalogues. */
export type MediaLibraryTitle = {
  mediaType?: MediaType;
  providerId: string;
  externalId: string;
  title: string;
  originalTitle: string;
  overview: string;
  releaseDate: string | null;
  releaseYear: number | null;
  originalLanguage: string | null;
  posterUrl: string | null;
  backdropUrl: string | null;
  voteAverage: number | null;
  voteCount: number;
  popularity: number;
  adult: boolean;
};

export type MediaLibraryIdentity = Pick<MediaLibraryTitle, 'providerId' | 'externalId'> & {
  mediaType?: MediaType;
};

export type MovieLibraryEntry = MediaLibraryTitle & {
  mediaType: MediaType;
  status: MovieLibraryStatus | null;
  isFavorite: boolean;
  addedAt: number;
  updatedAt: number;
};

export type MovieLibraryPatch = {
  status?: MovieLibraryStatus | null;
  isFavorite?: boolean;
};

const KEY_PREFIX = 'kairo-movies-library:v1:';
const MAX_ENTRIES = 500;

function storageKey(accountId: string | null): string {
  const scope = accountId?.trim() || 'guest';
  return KEY_PREFIX + encodeURIComponent(scope);
}

function finiteOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

export function mediaLibraryType(value: MediaLibraryIdentity): MediaType {
  return value.mediaType ?? 'movie';
}

export function mediaLibraryKey(value: MediaLibraryIdentity): string {
  return mediaLibraryType(value) + ':' + value.providerId + ':' + value.externalId;
}

function normalizeEntry(value: unknown): MovieLibraryEntry | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const mediaType = row.mediaType === undefined ? 'movie' : row.mediaType;
  if (
    (mediaType !== 'movie' && mediaType !== 'tv') ||
    typeof row.providerId !== 'string' || !row.providerId.trim() ||
    typeof row.externalId !== 'string' || !row.externalId.trim() ||
    typeof row.title !== 'string' || !row.title.trim() ||
    typeof row.originalTitle !== 'string' ||
    typeof row.overview !== 'string' ||
    typeof row.voteCount !== 'number' || !Number.isFinite(row.voteCount) ||
    typeof row.popularity !== 'number' || !Number.isFinite(row.popularity) ||
    typeof row.adult !== 'boolean' ||
    (row.status !== null && row.status !== 'watchlist' && row.status !== 'watched') ||
    typeof row.isFavorite !== 'boolean' ||
    typeof row.addedAt !== 'number' || !Number.isFinite(row.addedAt) ||
    typeof row.updatedAt !== 'number' || !Number.isFinite(row.updatedAt)
  ) return null;

  const releaseYear = row.releaseYear === null ? null : finiteOrNull(row.releaseYear);
  const voteAverage = row.voteAverage === null ? null : finiteOrNull(row.voteAverage);
  if (row.releaseYear !== null && (releaseYear === null || !Number.isInteger(releaseYear))) return null;
  if (row.voteAverage !== null && voteAverage === null) return null;

  return {
    mediaType,
    providerId: row.providerId,
    externalId: row.externalId,
    title: row.title,
    originalTitle: row.originalTitle,
    overview: row.overview,
    releaseDate: optionalString(row.releaseDate),
    releaseYear,
    originalLanguage: optionalString(row.originalLanguage),
    posterUrl: optionalString(row.posterUrl),
    backdropUrl: optionalString(row.backdropUrl),
    voteAverage,
    voteCount: row.voteCount,
    popularity: row.popularity,
    adult: row.adult,
    status: row.status as MovieLibraryStatus | null,
    isFavorite: row.isFavorite,
    addedAt: row.addedAt,
    updatedAt: row.updatedAt,
  };
}

function writeEntries(accountId: string | null, entries: MovieLibraryEntry[]): void {
  // Browser storage can be disabled or full; media discovery must keep working.
  writeBrowserJson(storageKey(accountId), entries.slice(0, MAX_ENTRIES));
}

function notifyChanged(): void {
  dispatchBrowserChange('kairo:movie-library-change');
}

/** Read Movies and TV library entries for one account or the isolated guest scope. */
export function readMovieLibrary(accountId: string | null): MovieLibraryEntry[] {
  const parsed = readBrowserJson<unknown>(storageKey(accountId), []);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .map(normalizeEntry)
    .filter((entry): entry is MovieLibraryEntry => entry !== null)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_ENTRIES);
}

/** Add/update the watchlist, watched or favorite state for either a Movie or TV show. */
export function updateMovieLibraryEntry(
  accountId: string | null,
  media: MediaLibraryTitle | MovieSummary | MediaSummary,
  patch: MovieLibraryPatch,
): MovieLibraryEntry | null {
  const mediaType = mediaLibraryType(media);
  const entries = readMovieLibrary(accountId);
  const identity = mediaType + ':' + media.providerId + ':' + media.externalId;
  const previous = entries.find(entry => mediaLibraryKey(entry) === identity) ?? null;
  const status = patch.status === undefined ? previous?.status ?? null : patch.status;
  const isFavorite = patch.isFavorite === undefined ? previous?.isFavorite ?? false : patch.isFavorite;
  const nextEntries = entries.filter(entry => mediaLibraryKey(entry) !== identity);

  if (status === null && !isFavorite) {
    writeEntries(accountId, nextEntries);
    notifyChanged();
    return null;
  }

  const now = Date.now();
  const next: MovieLibraryEntry = {
    mediaType,
    providerId: media.providerId,
    externalId: media.externalId,
    title: media.title,
    originalTitle: media.originalTitle,
    overview: media.overview,
    releaseDate: media.releaseDate,
    releaseYear: media.releaseYear,
    originalLanguage: media.originalLanguage,
    posterUrl: media.posterUrl,
    backdropUrl: media.backdropUrl,
    voteAverage: media.voteAverage,
    voteCount: media.voteCount,
    popularity: media.popularity,
    adult: media.adult,
    status,
    isFavorite,
    addedAt: previous?.addedAt ?? now,
    updatedAt: now,
  };
  nextEntries.unshift(next);
  writeEntries(accountId, nextEntries);
  notifyChanged();
  return next;
}

/** Remove one Movie or TV show from the selected account/guest namespace. */
export function removeMediaFromLibrary(
  accountId: string | null,
  mediaType: MediaType,
  providerId: string,
  externalId: string,
): void {
  const next = readMovieLibrary(accountId).filter(entry =>
    !(entry.mediaType === mediaType && entry.providerId === providerId && entry.externalId === externalId)
  );
  writeEntries(accountId, next);
  notifyChanged();
}

/** Backwards-compatible Movie-only removal helper. */
export function removeMovieFromLibrary(accountId: string | null, providerId: string, externalId: string): void {
  removeMediaFromLibrary(accountId, 'movie', providerId, externalId);
}
