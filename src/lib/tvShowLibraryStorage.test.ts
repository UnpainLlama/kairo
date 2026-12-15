import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cacheTvShowSummary,
  readTvShowLibrary,
  removeTvShowFromLibrary,
  updateTvShowLibraryEntry,
} from './tvShowLibraryStorage';
import type { MediaSummary } from './media';

class MemoryStorage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
  removeItem(key: string) { this.values.delete(key); }
  clear() { this.values.clear(); }
}

const show: MediaSummary = {
  mediaType: 'tv',
  providerId: 'tmdb',
  externalId: '1396',
  title: 'Breaking Bad',
  originalTitle: 'Breaking Bad',
  overview: 'A chemistry teacher turns to crime.',
  releaseDate: '2008-01-20',
  releaseYear: 2008,
  originalLanguage: 'en',
  posterUrl: 'https://image.tmdb.org/t/p/w500/poster.jpg',
  backdropUrl: 'https://image.tmdb.org/t/p/w1280/backdrop.jpg',
  voteAverage: 8.9,
  voteCount: 12000,
  popularity: 90,
  adult: false,
};

describe('TV show My List storage', () => {
  beforeEach(() => vi.stubGlobal('localStorage', new MemoryStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('keeps guest and account lists isolated', () => {
    updateTvShowLibraryEntry(null, show, { status: 'watchlist' });
    updateTvShowLibraryEntry('account-a', show, { isFavorite: true });
    expect(readTvShowLibrary(null).map(entry => entry.status)).toEqual(['watchlist']);
    expect(readTvShowLibrary('account-a').map(entry => [entry.status, entry.isFavorite])).toEqual([[null, true]]);
    expect(readTvShowLibrary('account-b')).toEqual([]);
  });

  it('updates watchlist and favorite state independently, then removes empty entries', () => {
    updateTvShowLibraryEntry('account-a', show, { status: 'watchlist' });
    updateTvShowLibraryEntry('account-a', show, { isFavorite: true });
    expect(readTvShowLibrary('account-a')[0]).toMatchObject({ status: 'watchlist', isFavorite: true });
    updateTvShowLibraryEntry('account-a', show, { status: null });
    expect(readTvShowLibrary('account-a')[0]).toMatchObject({ status: null, isFavorite: true });
    updateTvShowLibraryEntry('account-a', show, { isFavorite: false });
    expect(readTvShowLibrary('account-a')).toEqual([]);
  });

  it('caches metadata without restoring removed list state', () => {
    updateTvShowLibraryEntry(null, show, { status: 'watchlist' });
    cacheTvShowSummary(null, show);
    expect(readTvShowLibrary(null)[0]).toMatchObject({ status: 'watchlist', title: 'Breaking Bad' });
    removeTvShowFromLibrary(null, '1396');
    expect(readTvShowLibrary(null)).toEqual([]);
  });

  it('rejects malformed IDs and unsafe artwork from browser data', () => {
    const raw = [{ ...show, externalId: '1396<script>', posterUrl: 'https://evil.example/image.jpg' }];
    localStorage.setItem('kairo-tv-show-library:v1:guest', JSON.stringify(raw));
    expect(readTvShowLibrary(null)).toEqual([]);
  });

  it('does not throw when browser storage is unavailable', () => {
    vi.stubGlobal('localStorage', {
      getItem() { throw new Error('blocked'); },
      setItem() { throw new Error('blocked'); },
    });
    expect(readTvShowLibrary(null)).toEqual([]);
    expect(() => updateTvShowLibraryEntry(null, show, { status: 'watchlist' })).not.toThrow();
  });
});
