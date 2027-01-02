import type { AnimeTitle } from "./types";

const HISTORY_KEY = "kairo.anime.watch-history.v1";
const LIST_KEY = "kairo.anime.my-list.v1";

export type WatchHistoryEntry = {
  animeId: string;
  animeTitle: string;
  episodeNumber: number;
  episodeTitle: string;
  coverImage?: string;
  bannerImage?: string;
  positionSeconds: number;
  durationSeconds: number;
  progressPercent: number;
  updatedAt: number;
};

export type SavedAnime = {
  id: string;
  title: string;
  coverImage?: string;
  bannerImage?: string;
  format?: string;
  year?: number;
};

function readArray<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(value) ? value as T[] : [];
  } catch {
    return [];
  }
}

export function getWatchHistory(): WatchHistoryEntry[] {
  return readArray<WatchHistoryEntry>(HISTORY_KEY)
    .filter((item) => item && typeof item.animeId === "string" && typeof item.animeTitle === "string")
    .sort((a, b) => Number(b.updatedAt) - Number(a.updatedAt));
}

export function getContinueWatching(limit = 12): WatchHistoryEntry[] {
  return getWatchHistory().filter((item) => item.progressPercent < 98).slice(0, limit);
}

export function recordWatchProgress(
  anime: AnimeTitle,
  episodeNumber: number,
  episodeTitle: string,
  positionSeconds: number,
  durationSeconds: number,
): void {
  if (typeof window === "undefined") return;
  const safePosition = Number.isFinite(positionSeconds) ? Math.max(0, positionSeconds) : 0;
  const safeDuration = Number.isFinite(durationSeconds) ? Math.max(0, durationSeconds) : 0;
  const progressPercent = safeDuration > 0
    ? Math.min(100, Math.round((safePosition / safeDuration) * 100))
    : 0;
  const entry: WatchHistoryEntry = {
    animeId: anime.id,
    animeTitle: anime.title,
    episodeNumber: Math.max(1, Math.floor(episodeNumber) || 1),
    episodeTitle: episodeTitle || "Episode " + episodeNumber,
    coverImage: anime.coverImage,
    bannerImage: anime.bannerImage,
    positionSeconds: safePosition,
    durationSeconds: safeDuration,
    progressPercent,
    updatedAt: Date.now(),
  };
  const next = getWatchHistory().filter((item) => !(item.animeId === entry.animeId && item.episodeNumber === entry.episodeNumber));
  next.unshift(entry);
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(next.slice(0, 60)));
  } catch {
    // Storage can be unavailable or full; playback should continue regardless.
  }
}

export function getSavedAnime(): SavedAnime[] {
  return readArray<SavedAnime>(LIST_KEY)
    .filter((item) => item && typeof item.id === "string" && typeof item.title === "string");
}

export function isAnimeSaved(id: string): boolean {
  return getSavedAnime().some((item) => item.id === id);
}

export function toggleSavedAnime(anime: AnimeTitle): boolean {
  if (typeof window === "undefined") return false;
  const current = getSavedAnime();
  const exists = current.some((item) => item.id === anime.id);
  const next = exists
    ? current.filter((item) => item.id !== anime.id)
    : [{
        id: anime.id,
        title: anime.title,
        coverImage: anime.coverImage,
        bannerImage: anime.bannerImage,
        format: anime.format,
        year: anime.year ?? anime.seasonYear,
      }, ...current];
  try {
    window.localStorage.setItem(LIST_KEY, JSON.stringify(next));
  } catch {
    return false;
  }
  return !exists;
}


export function clearWatchHistory(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(HISTORY_KEY);
  } catch {
    // Clearing local data must not interrupt navigation.
  }
}

export function clearSavedAnime(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(LIST_KEY);
  } catch {
    // Clearing local data must not interrupt navigation.
  }
}
