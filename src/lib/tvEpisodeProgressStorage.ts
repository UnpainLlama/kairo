import { dispatchBrowserChange, readBrowserJson, writeBrowserJson } from './browserPersistence';
import type { MediaDetail, MediaEpisode, MediaSummary } from './media';

export type TvEpisodeWatchProgress = {
  currentTime: number;
  duration: number;
  completed: boolean;
  updatedAt: number;
};

export type TvEpisodeProgressEntry = MediaSummary & {
  watchProgress: TvEpisodeWatchProgress;
  episode: {
    seasonNumber: number;
    episodeNumber: number;
    title: string;
    overview: string;
    airDate: string | null;
    runtimeMinutes: number | null;
    stillUrl: string | null;
  };
};

const KEY_PREFIX = 'kairo-tv-episode-progress:v1:';
const MAX_ENTRIES = 100;
export const TV_EPISODE_PROGRESS_CHANGE = 'kairo:tv-episode-progress-change';

function storageKey(accountId: string | null): string {
  const scope = accountId?.trim() || 'guest';
  return KEY_PREFIX + encodeURIComponent(scope);
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function normalize(value: unknown): TvEpisodeProgressEntry | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const progress = row.watchProgress as Record<string, unknown> | undefined;
  const episode = row.episode as Record<string, unknown> | undefined;
  if (
    row.mediaType !== 'tv' || row.providerId !== 'tmdb' ||
    typeof row.externalId !== 'string' || !/^[1-9][0-9]{0,11}$/.test(row.externalId) ||
    typeof row.title !== 'string' || !row.title.trim() ||
    typeof row.originalTitle !== 'string' || typeof row.overview !== 'string' ||
    !finite(row.voteCount) || row.voteCount < 0 ||
    !finite(row.popularity) || typeof row.adult !== 'boolean' ||
    !progress || !finite(progress.currentTime) || progress.currentTime < 0 ||
    !finite(progress.duration) || progress.duration <= 0 || progress.duration > 108000 ||
    !finite(progress.updatedAt) || progress.updatedAt <= 0 ||
    typeof progress.completed !== 'boolean' ||
    !episode || typeof episode.seasonNumber !== 'number' || !Number.isInteger(episode.seasonNumber) ||
    episode.seasonNumber < 0 || episode.seasonNumber > 999 ||
    typeof episode.episodeNumber !== 'number' || !Number.isInteger(episode.episodeNumber) ||
    episode.episodeNumber < 0 || episode.episodeNumber > 9999 ||
    typeof episode.title !== 'string' || !episode.title.trim() ||
    typeof episode.overview !== 'string'
  ) return null;

  const releaseYear = row.releaseYear === null ? null : finite(row.releaseYear) && Number.isInteger(row.releaseYear) ? row.releaseYear : null;
  const voteAverage = row.voteAverage === null ? null : finite(row.voteAverage) ? row.voteAverage : null;
  if (row.releaseYear !== null && releaseYear === null) return null;
  if (row.voteAverage !== null && voteAverage === null) return null;

  return {
    mediaType: 'tv',
    providerId: 'tmdb',
    externalId: row.externalId,
    title: row.title,
    originalTitle: row.originalTitle,
    overview: row.overview,
    releaseDate: typeof row.releaseDate === 'string' ? row.releaseDate : null,
    releaseYear,
    originalLanguage: typeof row.originalLanguage === 'string' ? row.originalLanguage : null,
    posterUrl: typeof row.posterUrl === 'string' ? row.posterUrl : null,
    backdropUrl: typeof row.backdropUrl === 'string' ? row.backdropUrl : null,
    voteAverage,
    voteCount: row.voteCount,
    popularity: row.popularity,
    adult: row.adult,
    watchProgress: {
      currentTime: progress.completed ? progress.duration : Math.min(progress.currentTime, progress.duration),
      duration: progress.duration,
      completed: progress.completed,
      updatedAt: progress.updatedAt,
    },
    episode: {
      seasonNumber: episode.seasonNumber,
      episodeNumber: episode.episodeNumber,
      title: episode.title,
      overview: episode.overview,
      airDate: typeof episode.airDate === 'string' ? episode.airDate : null,
      runtimeMinutes: finite(episode.runtimeMinutes) && episode.runtimeMinutes > 0 ? episode.runtimeMinutes : null,
      stillUrl: typeof episode.stillUrl === 'string' ? episode.stillUrl : null,
    },
  };
}

function episodeKey(entry: Pick<TvEpisodeProgressEntry, 'providerId' | 'externalId' | 'episode'>): string {
  return entry.providerId + ':' + entry.externalId + ':' + entry.episode.seasonNumber + ':' + entry.episode.episodeNumber;
}

export function readTvEpisodeProgress(accountId: string | null): TvEpisodeProgressEntry[] {
  const parsed = readBrowserJson<unknown>(storageKey(accountId), []);
  if (!Array.isArray(parsed)) return [];
  return parsed.map(normalize).filter((entry): entry is TvEpisodeProgressEntry => entry !== null)
    .sort((a, b) => b.watchProgress.updatedAt - a.watchProgress.updatedAt).slice(0, MAX_ENTRIES);
}

export function saveTvEpisodeProgressEntry(accountId: string | null, value: TvEpisodeProgressEntry): TvEpisodeProgressEntry {
  const entry = normalize(value);
  if (!entry) throw new Error('The TV episode progress entry is invalid.');
  const entries = readTvEpisodeProgress(accountId).filter(item => episodeKey(item) !== episodeKey(entry));
  entries.unshift(entry);
  writeBrowserJson(storageKey(accountId), entries.slice(0, MAX_ENTRIES));
  dispatchBrowserChange(TV_EPISODE_PROGRESS_CHANGE);
  return entry;
}

export function writeTvEpisodeProgress(
  accountId: string | null,
  show: MediaDetail,
  episode: MediaEpisode,
  progress: TvEpisodeWatchProgress,
): TvEpisodeProgressEntry {
  const duration = Math.max(0, Math.min(progress.duration, 108000));
  const currentTime = Math.max(0, Math.min(progress.currentTime, duration));
  return saveTvEpisodeProgressEntry(accountId, {
    mediaType: 'tv',
    providerId: show.providerId,
    externalId: show.externalId,
    title: show.title,
    originalTitle: show.originalTitle,
    overview: show.overview,
    releaseDate: show.releaseDate,
    releaseYear: show.releaseYear,
    originalLanguage: show.originalLanguage,
    posterUrl: show.posterUrl,
    backdropUrl: show.backdropUrl,
    voteAverage: show.voteAverage,
    voteCount: show.voteCount,
    popularity: show.popularity,
    adult: show.adult,
    watchProgress: {
      currentTime: progress.completed ? duration : currentTime,
      duration,
      completed: progress.completed,
      updatedAt: progress.updatedAt,
    },
    episode: {
      seasonNumber: episode.seasonNumber,
      episodeNumber: episode.episodeNumber,
      title: episode.name || 'Episode ' + episode.episodeNumber,
      overview: episode.overview ?? '',
      airDate: episode.airDate,
      runtimeMinutes: episode.runtimeMinutes,
      stillUrl: episode.stillUrl,
    },
  });
}

export function removeTvEpisodeProgress(
  accountId: string | null,
  providerId: string,
  externalId: string,
  seasonNumber: number,
  episodeNumber: number,
): void {
  const entries = readTvEpisodeProgress(accountId).filter(item =>
    !(item.providerId === providerId && item.externalId === externalId &&
      item.episode.seasonNumber === seasonNumber && item.episode.episodeNumber === episodeNumber)
  );
  writeBrowserJson(storageKey(accountId), entries);
  dispatchBrowserChange(TV_EPISODE_PROGRESS_CHANGE);
}
