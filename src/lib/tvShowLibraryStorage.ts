import { dispatchBrowserChange, readBrowserJson, writeBrowserJson } from './browserPersistence';
import type { MediaSummary } from './media';

const KEY_PREFIX = 'kairo-tv-show-library:v1:';
const MAX_ENTRIES = 500;
export const TV_SHOW_LIBRARY_CHANGE = 'kairo:tv-show-library-change';

export type TvShowLibraryStatus = 'watchlist' | 'watched';
export type TvShowLibraryEntry = MediaSummary & {
  mediaType: 'tv';
  status: TvShowLibraryStatus | null;
  isFavorite: boolean;
  addedAt: number;
  updatedAt: number;
};
export type TvShowLibraryPatch = {
  status?: TvShowLibraryStatus | null;
  isFavorite?: boolean;
};

function storageKey(accountId: string | null): string {
  return KEY_PREFIX + encodeURIComponent(accountId?.trim() || 'guest');
}

function finiteOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function optionalString(value: unknown): string | null {
  return typeof value === 'string' ? value : null;
}

function safeTmdbImage(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.hostname !== 'image.tmdb.org' ||
        !url.pathname.startsWith('/t/p/') || url.pathname.includes('..')) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function normalize(value: unknown): TvShowLibraryEntry | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  if (
    row.mediaType !== 'tv' || row.providerId !== 'tmdb' ||
    typeof row.externalId !== 'string' || !/^\d{1,12}$/.test(row.externalId) ||
    typeof row.title !== 'string' || !row.title.trim() || row.title.length > 300 ||
    typeof row.originalTitle !== 'string' || typeof row.overview !== 'string' ||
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
    mediaType: 'tv',
    providerId: 'tmdb',
    externalId: row.externalId,
    title: row.title,
    originalTitle: row.originalTitle,
    overview: row.overview,
    releaseDate: optionalString(row.releaseDate),
    releaseYear,
    originalLanguage: optionalString(row.originalLanguage),
    posterUrl: safeTmdbImage(row.posterUrl),
    backdropUrl: safeTmdbImage(row.backdropUrl),
    voteAverage,
    voteCount: row.voteCount,
    popularity: row.popularity,
    adult: row.adult,
    status: row.status as TvShowLibraryStatus | null,
    isFavorite: row.isFavorite,
    addedAt: row.addedAt,
    updatedAt: row.updatedAt,
  };
}

function writeEntries(accountId: string | null, entries: TvShowLibraryEntry[]): void {
  writeBrowserJson(storageKey(accountId), entries.slice(0, MAX_ENTRIES));
}

/** Read TV show library metadata and state for one isolated guest/account namespace. */
export function readTvShowLibrary(accountId: string | null): TvShowLibraryEntry[] {
  const parsed = readBrowserJson<unknown>(storageKey(accountId), []);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .map(normalize)
    .filter((entry): entry is TvShowLibraryEntry => entry !== null)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, MAX_ENTRIES);
}

/** Cache a TV summary without changing an existing watchlist or favorite state. */
export function cacheTvShowSummary(accountId: string | null, show: MediaSummary): void {
  if (show.mediaType !== 'tv' || show.providerId !== 'tmdb' || !/^\d{1,12}$/.test(show.externalId)) return;
  const entries = readTvShowLibrary(accountId);
  const previous = entries.find(entry => entry.externalId === show.externalId) ?? null;
  const now = Date.now();
  const next: TvShowLibraryEntry = {
    ...show,
    mediaType: 'tv',
    status: previous?.status ?? null,
    isFavorite: previous?.isFavorite ?? false,
    addedAt: previous?.addedAt ?? now,
    updatedAt: previous?.updatedAt ?? now,
  };
  writeEntries(accountId, [next, ...entries.filter(entry => entry.externalId !== show.externalId)]);
}

/** Add or update one TV show in the user's list. */
export function updateTvShowLibraryEntry(
  accountId: string | null,
  show: MediaSummary,
  patch: TvShowLibraryPatch,
): TvShowLibraryEntry | null {
  if (show.mediaType !== 'tv' || show.providerId !== 'tmdb' || !/^\d{1,12}$/.test(show.externalId)) {
    throw new Error('A valid TMDB TV show is required.');
  }
  const entries = readTvShowLibrary(accountId);
  const previous = entries.find(entry => entry.externalId === show.externalId) ?? null;
  const status = patch.status === undefined ? previous?.status ?? null : patch.status;
  const isFavorite = patch.isFavorite === undefined ? previous?.isFavorite ?? false : patch.isFavorite;
  const remaining = entries.filter(entry => entry.externalId !== show.externalId);
  if (status === null && !isFavorite) {
    writeEntries(accountId, remaining);
    dispatchBrowserChange(TV_SHOW_LIBRARY_CHANGE);
    return null;
  }
  const now = Date.now();
  const next: TvShowLibraryEntry = {
    ...show,
    mediaType: 'tv',
    status,
    isFavorite,
    addedAt: previous?.addedAt ?? now,
    updatedAt: now,
  };
  writeEntries(accountId, [next, ...remaining]);
  dispatchBrowserChange(TV_SHOW_LIBRARY_CHANGE);
  return next;
}

export function removeTvShowFromLibrary(accountId: string | null, externalId: string): void {
  writeEntries(accountId, readTvShowLibrary(accountId).filter(entry => entry.externalId !== externalId));
  dispatchBrowserChange(TV_SHOW_LIBRARY_CHANGE);
}
