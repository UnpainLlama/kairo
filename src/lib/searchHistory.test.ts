import { describe, expect, it } from 'vitest';
import { normalizeRecentSearches } from './searchHistory';

describe('KAIRO search history', () => {
  it('trims, normalizes whitespace and ignores queries shorter than two characters', () => {
    expect(normalizeRecentSearches(['  Arcane   season 2 ', 'a', '', ' The Bear ']).map(item => item.query))
      .toEqual(['Arcane season 2', 'The Bear']);
  });

  it('deduplicates case-insensitively and keeps the most recently used version', () => {
    expect(normalizeRecentSearches([
      { query: 'arcane', updatedAt: 10 },
      { query: 'ARCANE', updatedAt: 30 },
      { query: 'Severance', updatedAt: 20 },
    ])).toEqual([
      { query: 'ARCANE', updatedAt: 30 },
      { query: 'Severance', updatedAt: 20 },
    ]);
  });

  it('caps the list at twelve entries and sorts newest first', () => {
    const entries = Array.from({ length: 15 }, (_, index) => ({ query: 'Search ' + index, updatedAt: index }));
    const normalized = normalizeRecentSearches(entries);
    expect(normalized).toHaveLength(12);
    expect(normalized[0]?.query).toBe('Search 14');
    expect(normalized.at(-1)?.query).toBe('Search 3');
  });
});
