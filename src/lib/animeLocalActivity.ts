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


/** Update the legacy Anime watch-history record format so existing Library cards keep working. */
export function recordAnimeWatchProgress(
  anime: { id: string; title: string; coverImage?: string; bannerImage?: string },
  episodeNumber: number,
  episodeTitle: string,
  positionSeconds: number,
  durationSeconds: number,
): void {
  if (typeof window === 'undefined' || !Number.isSafeInteger(episodeNumber) || episodeNumber < 1) return;
  const position = Number.isFinite(positionSeconds) ? Math.max(0, positionSeconds) : 0;
  const duration = Number.isFinite(durationSeconds) ? Math.max(0, durationSeconds) : 0;
  const progressPercent = duration > 0 ? Math.min(100, Math.round(position / duration * 100)) : 0;
  const entry: AnimeWatchHistoryEntry = {
    animeId: anime.id,
    animeTitle: anime.title,
    episodeNumber,
    episodeTitle: episodeTitle || 'Episode ' + episodeNumber,
    ...(anime.coverImage ? { coverImage: anime.coverImage } : {}),
    ...(anime.bannerImage ? { bannerImage: anime.bannerImage } : {}),
    positionSeconds: Math.min(position, duration > 0 ? duration : position),
    durationSeconds: duration,
    progressPercent,
    updatedAt: Date.now(),
  };
  const next = [
    entry,
    ...readAnimeLocalActivity().history.filter(item => !(item.animeId === anime.id && item.episodeNumber === episodeNumber)),
  ].slice(0, 60);
  writeArray(HISTORY_KEY, next);
}
