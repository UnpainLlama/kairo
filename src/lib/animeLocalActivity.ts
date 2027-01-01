export type SavedAnimeEntry = {
  id: string;
  title: string;
  coverImage?: string;
  bannerImage?: string;
  format?: string;
  year?: number;
};

export type AnimeWatchHistoryEntry = {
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

function readArray<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? '[]');
    return Array.isArray(value) ? value as T[] : [];
  } catch {
    return [];
  }
}

/** Read-only adapter for the existing Anime app device-local data keys. */
export function readAnimeLocalActivity(): { saved: SavedAnimeEntry[]; history: AnimeWatchHistoryEntry[] } {
  const saved = readArray<SavedAnimeEntry>('kairo.anime.my-list.v1')
    .filter(item => item && typeof item.id === 'string' && typeof item.title === 'string');
  const history = readArray<AnimeWatchHistoryEntry>('kairo.anime.watch-history.v1')
    .filter(item => item && typeof item.animeId === 'string' && typeof item.animeTitle === 'string')
    .sort((a, b) => Number(b.updatedAt) - Number(a.updatedAt));
  return { saved, history };
}
