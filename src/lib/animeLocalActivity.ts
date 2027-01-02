export type SavedAnimeEntry = { id: string; title: string; coverImage?: string; bannerImage?: string; format?: string; year?: number };
export type AnimeWatchHistoryEntry = {
  animeId: string; animeTitle: string; episodeNumber: number; episodeTitle: string;
  coverImage?: string; bannerImage?: string; positionSeconds: number; durationSeconds: number;
  progressPercent: number; updatedAt: number;
};
const LIST_KEY = 'kairo.anime.my-list.v1';
const HISTORY_KEY = 'kairo.anime.watch-history.v1';
const LIKED_KEY = 'kairo.anime.liked.v1';
const ACTIVITY_EVENT = 'kairo:anime-activity-change';

function readArray<T>(key: string): T[] {
  if (typeof window === 'undefined') return [];
  try { const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? '[]'); return Array.isArray(value) ? value as T[] : []; }
  catch { return []; }
}
function writeArray<T>(key: string, items: T[]): boolean {
  if (typeof window === 'undefined') return false;
  try { window.localStorage.setItem(key, JSON.stringify(items)); window.dispatchEvent(new Event(ACTIVITY_EVENT)); return true; }
  catch { return false; }
}
/** Read and mutate the existing Anime app device-local data without changing its keys or record schema. */
export function readAnimeLocalActivity(): { saved: SavedAnimeEntry[]; history: AnimeWatchHistoryEntry[]; liked: SavedAnimeEntry[] } {
  const saved = readArray<SavedAnimeEntry>(LIST_KEY).filter(item => item && typeof item.id === 'string' && typeof item.title === 'string');
  const history = readArray<AnimeWatchHistoryEntry>(HISTORY_KEY)
    .filter(item => item && typeof item.animeId === 'string' && typeof item.animeTitle === 'string')
    .sort((a, b) => Number(b.updatedAt) - Number(a.updatedAt));
  const liked = readArray<SavedAnimeEntry>(LIKED_KEY).filter(item => item && typeof item.id === 'string' && typeof item.title === 'string');
  return { saved, history, liked };
}
export function toggleAnimeSaved(entry: SavedAnimeEntry): boolean {
  const current = readAnimeLocalActivity().saved;
  const exists = current.some(item => item.id === entry.id);
  const next = exists ? current.filter(item => item.id !== entry.id) : [entry, ...current];
  if (!writeArray(LIST_KEY, next)) return exists;
  return !exists;
}
export function removeAnimeSaved(id: string): boolean {
  const current = readAnimeLocalActivity().saved;
  return writeArray(LIST_KEY, current.filter(item => item.id !== id));
}
export function clearAnimeWatchHistory(): boolean { return writeArray(HISTORY_KEY, []); }

export function toggleAnimeLiked(entry: SavedAnimeEntry): boolean {
  const current = readAnimeLocalActivity().liked;
  const exists = current.some(item => item.id === entry.id);
  const next = exists ? current.filter(item => item.id !== entry.id) : [entry, ...current];
  if (!writeArray(LIKED_KEY, next)) return exists;
  return !exists;
}
export function removeAnimeLiked(id: string): boolean {
  const current = readAnimeLocalActivity().liked;
  return writeArray(LIKED_KEY, current.filter(item => item.id !== id));
}
