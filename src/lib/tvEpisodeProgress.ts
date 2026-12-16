import { apiGet } from './api';
import type { MediaDetail, MediaEpisode } from './media';
import {
  readTvEpisodeProgress,
  saveTvEpisodeProgressEntry,
  writeTvEpisodeProgress,
  type TvEpisodeProgressEntry,
  type TvEpisodeWatchProgress,
} from './tvEpisodeProgressStorage';

type RemoteProgress = {
  providerId: 'tmdb';
  externalId: string;
  seasonNumber: number;
  episodeNumber: number;
  currentTime: number;
  duration: number;
  completed: boolean;
  updatedAt: number;
};

function normalizeRemote(value: unknown): RemoteProgress | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const seasonNumber = Number(row.seasonNumber);
  const episodeNumber = Number(row.episodeNumber);
  const currentTime = Number(row.currentTime);
  const duration = Number(row.duration);
  const updatedAt = Number(row.updatedAt);
  if (
    row.providerId !== 'tmdb' || typeof row.externalId !== 'string' ||
    !/^[1-9][0-9]{0,11}$/.test(row.externalId) ||
    !Number.isInteger(seasonNumber) || seasonNumber < 0 || seasonNumber > 999 ||
    !Number.isInteger(episodeNumber) || episodeNumber < 0 || episodeNumber > 9999 ||
    !Number.isFinite(currentTime) || currentTime < 0 ||
    !Number.isFinite(duration) || duration <= 0 || duration > 108000 ||
    !Number.isFinite(updatedAt) || updatedAt <= 0
  ) return null;
  return {
    providerId: 'tmdb',
    externalId: row.externalId,
    seasonNumber,
    episodeNumber,
    currentTime: Math.min(currentTime, duration),
    duration,
    completed: row.completed === true || Number(row.completed) === 1,
    updatedAt,
  };
}

function key(row: Pick<RemoteProgress, 'providerId' | 'externalId' | 'seasonNumber' | 'episodeNumber'>): string {
  return row.providerId + ':' + row.externalId + ':' + row.seasonNumber + ':' + row.episodeNumber;
}

function progressOf(row: RemoteProgress): TvEpisodeWatchProgress {
  return {
    currentTime: row.completed ? row.duration : row.currentTime,
    duration: row.duration,
    completed: row.completed,
    updatedAt: row.updatedAt,
  };
}

function rowOf(entry: TvEpisodeProgressEntry): RemoteProgress {
  return {
    providerId: 'tmdb',
    externalId: entry.externalId,
    seasonNumber: entry.episode.seasonNumber,
    episodeNumber: entry.episode.episodeNumber,
    currentTime: entry.watchProgress.currentTime,
    duration: entry.watchProgress.duration,
    completed: entry.watchProgress.completed,
    updatedAt: entry.watchProgress.updatedAt,
  };
}

async function pushProgress(entry: TvEpisodeProgressEntry, signal?: AbortSignal): Promise<void> {
  const row = rowOf(entry);
  const response = await fetch('/api/v1/me/tv/episodes/progress', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify(row),
    signal,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) throw new Error(payload?.error?.message ?? 'Could not sync TV episode progress.');
}

async function fetchEpisodeProgress(
  externalId: string,
  seasonNumber: number,
  episodeNumber: number,
  signal: AbortSignal,
): Promise<RemoteProgress | null> {
  const query = new URLSearchParams({
    providerId: 'tmdb', externalId, seasonNumber: String(seasonNumber), episodeNumber: String(episodeNumber),
  });
  const response = await fetch('/api/v1/me/tv/episodes/progress?' + query.toString(), {
    credentials: 'same-origin', headers: { Accept: 'application/json' }, cache: 'no-store', signal,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success || !Array.isArray(payload?.data?.items)) {
    throw new Error(payload?.error?.message ?? 'Could not load TV episode progress.');
  }
  return normalizeRemote(payload.data.items[0]);
}

/** Load one episode position, preferring the newest local/server event timestamp. */
export async function loadTvEpisodeProgressForEpisode(
  accountId: string | null,
  show: MediaDetail,
  episode: MediaEpisode,
  signal: AbortSignal,
): Promise<TvEpisodeWatchProgress | null> {
  const rowKey = 'tmdb:' + show.externalId + ':' + episode.seasonNumber + ':' + episode.episodeNumber;
  const local = readTvEpisodeProgress(accountId).find(entry => key(rowOf(entry)) === rowKey) ?? null;
  if (!accountId) {
    if (local) writeTvEpisodeProgress(null, show, episode, local.watchProgress);
    return local?.watchProgress ?? null;
  }

  let remote: RemoteProgress | null = null;
  try {
    remote = await fetchEpisodeProgress(show.externalId, episode.seasonNumber, episode.episodeNumber, signal);
  } catch {
    if (signal.aborted) return null;
  }

  if (local && (!remote || local.watchProgress.updatedAt > remote.updatedAt)) {
    try { await pushProgress(local, signal); } catch { /* retain newer local position for the next visit */ }
    if (!signal.aborted) {
      writeTvEpisodeProgress(accountId, show, episode, local.watchProgress);
    }
    return local.watchProgress;
  }
  if (!remote) return local?.watchProgress ?? null;
  const progress = progressOf(remote);
  writeTvEpisodeProgress(accountId, show, episode, progress);
  return progress;
}

function selectEntries(entries: TvEpisodeProgressEntry[], limit: number, continueOnly: boolean): TvEpisodeProgressEntry[] {
  return entries
    .filter(entry => !continueOnly || (!entry.watchProgress.completed && entry.watchProgress.currentTime >= 5))
    .sort((a, b) => b.watchProgress.updatedAt - a.watchProgress.updatedAt)
    .slice(0, Math.max(1, Math.min(limit, 100)));
}

/** Merge local and account history, then hydrate recent remote rows with live TMDB metadata. */
export async function loadTvEpisodeProgress(
  accountId: string | null,
  signal: AbortSignal,
  limit = 24,
  continueOnly = true,
): Promise<TvEpisodeProgressEntry[]> {
  const local = readTvEpisodeProgress(accountId);
  if (!accountId) return selectEntries(local, limit, continueOnly);

  const response = await fetch('/api/v1/me/tv/episodes/progress', {
    credentials: 'same-origin', headers: { Accept: 'application/json' }, cache: 'no-store', signal,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success || !Array.isArray(payload?.data?.items)) {
    if (local.length) return selectEntries(local, limit, continueOnly);
    throw new Error(payload?.error?.message ?? 'Could not load TV episode progress.');
  }

  const remote = (payload.data.items as unknown[]).map(normalizeRemote)
    .filter((row): row is RemoteProgress => row !== null);
  const remoteByKey = new Map(remote.map(row => [key(row), row]));
  const localByKey = new Map(local.map(entry => [key(rowOf(entry)), entry]));
  const merged = new Map<string, RemoteProgress>();

  for (const entry of local) {
    const localRow = rowOf(entry);
    const remoteRow = remoteByKey.get(key(localRow));
    if (!remoteRow || entry.watchProgress.updatedAt > remoteRow.updatedAt) {
      merged.set(key(localRow), localRow);
      try { await pushProgress(entry, signal); } catch { if (signal.aborted) return []; }
    } else {
      merged.set(key(remoteRow), remoteRow);
    }
  }
  for (const row of remote) {
    if (!merged.has(key(row))) merged.set(key(row), row);
  }

  const rows = [...merged.values()]
    .filter(row => !continueOnly || (!row.completed && row.currentTime >= 5))
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .slice(0, Math.max(1, Math.min(limit, 100)));
  const hydrated: TvEpisodeProgressEntry[] = [];

  for (let offset = 0; offset < rows.length; offset += 4) {
    const batch = await Promise.all(rows.slice(offset, offset + 4).map(async row => {
      if (signal.aborted) return null;
      const cache = localByKey.get(key(row));
      const progress = progressOf(row);
      if (cache) {
        const updated = { ...cache, watchProgress: progress };
        if (cache.watchProgress.updatedAt !== progress.updatedAt) {
          try { saveTvEpisodeProgressEntry(accountId, updated); } catch { /* keep the in-memory row */ }
        }
        return updated;
      }
      try {
        const show = await apiGet<MediaDetail>('/media/tv/' + encodeURIComponent(row.externalId), signal);
        const episode = await apiGet<MediaEpisode>(
          '/media/tv/' + encodeURIComponent(row.externalId) + '/season/' + row.seasonNumber + '/episode/' + row.episodeNumber,
          signal,
        );
        return writeTvEpisodeProgress(accountId, show, episode, progress);
      } catch {
        return null;
      }
    }));
    hydrated.push(...batch.filter((entry): entry is TvEpisodeProgressEntry => entry !== null));
    if (signal.aborted) return [];
  }
  return hydrated.sort((a, b) => b.watchProgress.updatedAt - a.watchProgress.updatedAt);
}
