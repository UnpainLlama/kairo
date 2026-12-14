import { dispatchBrowserChange, readBrowserJson, writeBrowserJson } from './browserPersistence';
import type { MediaDetail, MediaEpisode } from './media';

const KEY_PREFIX = 'kairo-tv-episode-progress:v1:';
const MAX_ENTRIES = 100;
export const TV_EPISODE_PROGRESS_CHANGE = 'kairo:tv-episode-progress-change';

export type TvEpisodeWatchProgress = {
  currentTime: number;
  duration: number;
  updatedAt: number;
  completed: boolean;
};

export type TvEpisodeProgressEntry = {
  providerId: 'tmdb';
  showId: string;
  seasonNumber: number;
  episodeNumber: number;
  showTitle: string;
  seasonName: string | null;
  episodeTitle: string;
  posterUrl: string | null;
  stillUrl: string | null;
  watchProgress: TvEpisodeWatchProgress;
  hiddenFromContinue: boolean;
};

function storageKey(accountId: string | null): string {
  return KEY_PREFIX + encodeURIComponent(accountId?.trim() || 'guest');
}

function finite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function validImageUrl(value: unknown): string | null {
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

function normalize(value: unknown): TvEpisodeProgressEntry | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const progress = row.watchProgress as Record<string, unknown> | undefined;
  const showId = typeof row.showId === 'string' ? row.showId : '';
  if (
    row.providerId !== 'tmdb' ||
    !/^\d{1,12}$/.test(showId) ||
    !Number.isInteger(row.seasonNumber) || Number(row.seasonNumber) < 0 || Number(row.seasonNumber) > 999 ||
    !Number.isInteger(row.episodeNumber) || Number(row.episodeNumber) < 0 || Number(row.episodeNumber) > 9999 ||
    typeof row.showTitle !== 'string' || !row.showTitle.trim() || row.showTitle.length > 200 ||
    typeof row.episodeTitle !== 'string' || !row.episodeTitle.trim() || row.episodeTitle.length > 200 ||
    !(row.seasonName === null || (typeof row.seasonName === 'string' && row.seasonName.length <= 200)) ||
    (row.hiddenFromContinue !== undefined && typeof row.hiddenFromContinue !== 'boolean') ||
    !progress || !finite(progress.currentTime) || progress.currentTime < 0 ||
    !finite(progress.duration) || progress.duration <= 0 || progress.duration > 108000 ||
    !finite(progress.updatedAt) || progress.updatedAt <= 0 ||
    typeof progress.completed !== 'boolean'
  ) return null;

  const duration = progress.duration;
  return {
    providerId: 'tmdb',
    showId,
    seasonNumber: Number(row.seasonNumber),
    episodeNumber: Number(row.episodeNumber),
    showTitle: row.showTitle,
    seasonName: row.seasonName,
    episodeTitle: row.episodeTitle,
    posterUrl: validImageUrl(row.posterUrl),
    stillUrl: validImageUrl(row.stillUrl),
    hiddenFromContinue: row.hiddenFromContinue === true,
    watchProgress: {
      currentTime: progress.completed ? duration : Math.min(progress.currentTime, duration),
      duration,
      updatedAt: progress.updatedAt,
      completed: progress.completed,
    },
  };
}

function entryKey(entry: Pick<TvEpisodeProgressEntry, 'showId' | 'seasonNumber' | 'episodeNumber'>): string {
  return entry.showId + ':' + entry.seasonNumber + ':' + entry.episodeNumber;
}

export function createTvEpisodeProgressEntry(
  show: Pick<MediaDetail, 'externalId' | 'title' | 'posterUrl' | 'seasons'>,
  episode: Pick<MediaEpisode, 'seasonNumber' | 'episodeNumber' | 'name' | 'stillUrl'>,
  watchProgress: TvEpisodeWatchProgress,
): TvEpisodeProgressEntry {
  const seasonName = show.seasons.find(season => season.seasonNumber === episode.seasonNumber)?.name ?? null;
  const normalized = normalize({
    providerId: 'tmdb',
    showId: show.externalId,
    seasonNumber: episode.seasonNumber,
    episodeNumber: episode.episodeNumber,
    showTitle: show.title,
    seasonName,
    episodeTitle: episode.name,
    posterUrl: show.posterUrl,
    stillUrl: episode.stillUrl,
    hiddenFromContinue: false,
    watchProgress,
  });
  if (!normalized) throw new Error('Cannot save progress for an invalid TV episode.');
  return normalized;
}

export function readTvEpisodeProgress(accountId: string | null): TvEpisodeProgressEntry[] {
  const parsed = readBrowserJson<unknown>(storageKey(accountId), []);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .map(normalize)
    .filter((entry): entry is TvEpisodeProgressEntry => entry !== null)
    .sort((a, b) => b.watchProgress.updatedAt - a.watchProgress.updatedAt)
    .slice(0, MAX_ENTRIES);
}

export function writeTvEpisodeProgress(
  accountId: string | null,
  value: TvEpisodeProgressEntry,
): TvEpisodeProgressEntry {
  const entry = normalize(value);
  if (!entry) throw new Error('TV episode progress is invalid.');
  const entries = readTvEpisodeProgress(accountId).filter(item => entryKey(item) !== entryKey(entry));
  entries.unshift(entry);
  writeBrowserJson(storageKey(accountId), entries.slice(0, MAX_ENTRIES));
  dispatchBrowserChange(TV_EPISODE_PROGRESS_CHANGE);
  return entry;
}

export function hideTvEpisodeProgressFromContinue(
  accountId: string | null,
  showId: string,
  seasonNumber: number,
  episodeNumber: number,
): void {
  const target = showId + ':' + seasonNumber + ':' + episodeNumber;
  const entries = readTvEpisodeProgress(accountId).map(entry =>
    entryKey(entry) === target ? { ...entry, hiddenFromContinue: true } : entry
  );
  writeBrowserJson(storageKey(accountId), entries);
  dispatchBrowserChange(TV_EPISODE_PROGRESS_CHANGE);
}

export function removeTvEpisodeProgress(
  accountId: string | null,
  showId: string,
  seasonNumber: number,
  episodeNumber: number,
): void {
  const target = showId + ':' + seasonNumber + ':' + episodeNumber;
  const entries = readTvEpisodeProgress(accountId).filter(item => entryKey(item) !== target);
  writeBrowserJson(storageKey(accountId), entries);
  dispatchBrowserChange(TV_EPISODE_PROGRESS_CHANGE);
}

function normalizeRemote(value: unknown): TvEpisodeProgressEntry | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Record<string, unknown>;
  const completed = row.completed === true || Number(row.completed) === 1;
  return normalize({
    providerId: row.providerId,
    showId: row.showId,
    seasonNumber: row.seasonNumber,
    episodeNumber: row.episodeNumber,
    showTitle: row.showTitle,
    seasonName: row.seasonName ?? null,
    episodeTitle: row.episodeTitle,
    posterUrl: row.posterUrl ?? null,
    stillUrl: row.stillUrl ?? null,
    hiddenFromContinue: row.hiddenFromContinue === true || Number(row.hiddenFromContinue) === 1,
    watchProgress: {
      currentTime: Number(row.currentTime),
      duration: Number(row.duration),
      completed,
      updatedAt: Number(row.updatedAt),
    },
  });
}

export async function pushTvEpisodeProgress(
  entry: TvEpisodeProgressEntry,
  signal?: AbortSignal,
  keepalive = false,
): Promise<void> {
  const response = await fetch('/api/v1/me/tv/progress', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({
      providerId: entry.providerId,
      showId: entry.showId,
      seasonNumber: entry.seasonNumber,
      episodeNumber: entry.episodeNumber,
      showTitle: entry.showTitle,
      seasonName: entry.seasonName,
      episodeTitle: entry.episodeTitle,
      posterUrl: entry.posterUrl,
      stillUrl: entry.stillUrl,
      hiddenFromContinue: entry.hiddenFromContinue,
      currentTime: entry.watchProgress.currentTime,
      duration: entry.watchProgress.duration,
      completed: entry.watchProgress.completed,
      updatedAt: entry.watchProgress.updatedAt,
    }),
    signal,
    keepalive,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) {
    throw new Error(payload?.error?.message ?? 'Could not sync TV episode progress.');
  }
}

function selectEntries(entries: TvEpisodeProgressEntry[], limit: number, continueOnly: boolean): TvEpisodeProgressEntry[] {
  return entries
    .filter(entry => !continueOnly || (!entry.hiddenFromContinue && !entry.watchProgress.completed && entry.watchProgress.currentTime >= 5))
    .sort((a, b) => b.watchProgress.updatedAt - a.watchProgress.updatedAt)
    .slice(0, Math.max(1, Math.min(limit, MAX_ENTRIES)));
}

export async function loadTvEpisodeProgress(
  accountId: string | null,
  signal: AbortSignal,
  limit = 24,
  continueOnly = true,
): Promise<TvEpisodeProgressEntry[]> {
  const local = readTvEpisodeProgress(accountId);
  if (!accountId) return selectEntries(local, limit, continueOnly);

  let remote: TvEpisodeProgressEntry[];
  try {
    const response = await fetch('/api/v1/me/tv/progress', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.success || !Array.isArray(payload?.data?.items)) {
      if (local.length) return selectEntries(local, limit, continueOnly);
      throw new Error(payload?.error?.message ?? 'Could not load TV playback progress.');
    }
    remote = payload.data.items.map(normalizeRemote).filter((entry: TvEpisodeProgressEntry | null): entry is TvEpisodeProgressEntry => entry !== null);
  } catch (error) {
    if (signal.aborted) return [];
    if (local.length) return selectEntries(local, limit, continueOnly);
    throw error;
  }

  const merged = new Map(remote.map(entry => [entryKey(entry), entry]));
  for (const entry of local) {
    const key = entryKey(entry);
    const saved = merged.get(key);
    const localWins = !saved ||
      entry.watchProgress.updatedAt > saved.watchProgress.updatedAt ||
      (entry.watchProgress.updatedAt === saved.watchProgress.updatedAt &&
        entry.hiddenFromContinue && !saved.hiddenFromContinue);
    if (localWins) {
      merged.set(key, entry);
      try { await pushTvEpisodeProgress(entry, signal); } catch {
        if (signal.aborted) return [];
      }
    }
  }
  const entries = [...merged.values()].sort((a, b) => b.watchProgress.updatedAt - a.watchProgress.updatedAt);
  for (const entry of entries) writeTvEpisodeProgress(accountId, entry);
  return selectEntries(entries, limit, continueOnly);
}

export async function loadTvEpisodeProgressForEpisode(
  accountId: string | null,
  showId: string,
  seasonNumber: number,
  episodeNumber: number,
  signal: AbortSignal,
): Promise<TvEpisodeProgressEntry | null> {
  const local = readTvEpisodeProgress(accountId).find(entry =>
    entry.showId === showId && entry.seasonNumber === seasonNumber && entry.episodeNumber === episodeNumber
  ) ?? null;
  if (!accountId) return local;
  const query = new URLSearchParams({
    showId,
    seasonNumber: String(seasonNumber),
    episodeNumber: String(episodeNumber),
  });
  try {
    const response = await fetch('/api/v1/me/tv/progress?' + query.toString(), {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal,
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.success || !Array.isArray(payload?.data?.items)) return local;
    const remote = normalizeRemote(payload.data.items[0]);
    if (local && (!remote ||
      local.watchProgress.updatedAt > remote.watchProgress.updatedAt ||
      (local.watchProgress.updatedAt === remote.watchProgress.updatedAt &&
        local.hiddenFromContinue && !remote.hiddenFromContinue))) {
      try { await pushTvEpisodeProgress(local, signal); } catch { /* keep the newer local event */ }
      return local;
    }
    if (!remote) return local;
    return writeTvEpisodeProgress(accountId, remote);
  } catch {
    if (signal.aborted) return null;
    return local;
  }
}
