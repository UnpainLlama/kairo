export type RecentSearch = { query: string; updatedAt: number };

export const KAIRO_SEARCH_HISTORY_KEY = 'kairo.search-history.v1';
export const KAIRO_SEARCH_HISTORY_EVENT = 'kairo:search-history-change';
const MAX_RECENT_SEARCHES = 12;

export function normalizeRecentSearches(value: unknown): RecentSearch[] {
  if (!Array.isArray(value)) return [];
  const byQuery = new Map<string, RecentSearch>();
  for (const candidate of value) {
    const item = typeof candidate === 'string'
      ? { query: candidate, updatedAt: 0 }
      : candidate && typeof candidate === 'object'
        ? candidate as Record<string, unknown>
        : null;
    const query = typeof item?.query === 'string' ? item.query.trim().replace(/\s+/g, ' ').slice(0, 120) : '';
    if (query.length < 2) continue;
    const key = query.toLocaleLowerCase();
    const updatedAt = typeof item?.updatedAt === 'number' && Number.isFinite(item.updatedAt) ? item.updatedAt : 0;
    const previous = byQuery.get(key);
    if (!previous || updatedAt > previous.updatedAt) byQuery.set(key, { query, updatedAt });
  }
  return [...byQuery.values()]
    .sort((left, right) => right.updatedAt - left.updatedAt)
    .slice(0, MAX_RECENT_SEARCHES);
}
export function getRecentSearches(): RecentSearch[] {
  if (typeof window === 'undefined') return [];
  try {
    return normalizeRecentSearches(JSON.parse(window.localStorage.getItem(KAIRO_SEARCH_HISTORY_KEY) ?? '[]'));
  } catch {
    return [];
  }
}

export function rememberSearch(query: string): RecentSearch[] {
  const clean = query.trim().replace(/\s+/g, ' ').slice(0, 120);
  if (clean.length < 2 || typeof window === 'undefined') return getRecentSearches();
  const next = normalizeRecentSearches([
    { query: clean, updatedAt: Date.now() },
    ...getRecentSearches().filter(item => item.query.toLocaleLowerCase() !== clean.toLocaleLowerCase()),
  ]);
  try {
    window.localStorage.setItem(KAIRO_SEARCH_HISTORY_KEY, JSON.stringify(next));
    window.dispatchEvent(new Event(KAIRO_SEARCH_HISTORY_EVENT));
  } catch {
    // Search remains usable when browser storage is disabled or full.
  }
  return next;
}

export function clearRecentSearches(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(KAIRO_SEARCH_HISTORY_KEY);
    window.dispatchEvent(new Event(KAIRO_SEARCH_HISTORY_EVENT));
  } catch {
    // Search remains usable when browser storage is disabled or full.
  }
}
