import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readTvEpisodeProgress, removeTvEpisodeProgress, writeTvEpisodeProgress } from './tvEpisodeProgressStorage';
import type { MediaDetail, MediaEpisode } from './media';

class MemoryStorage {
  private values = new Map<string, string>();
  get length() { return this.values.size; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  getItem(key: string) { return this.values.get(key) ?? null; }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
  removeItem(key: string) { this.values.delete(key); }
  clear() { this.values.clear(); }
}

const show: MediaDetail = {
  trailers: [],
  mediaType: 'tv', providerId: 'tmdb', externalId: '1396', title: 'Breaking Bad',
  originalTitle: 'Breaking Bad', overview: 'A chemistry teacher turns to crime.',
  releaseDate: '2008-01-20', releaseYear: 2008, originalLanguage: 'en',
  posterUrl: 'https://image.tmdb.org/t/p/w500/show.jpg',
  backdropUrl: 'https://image.tmdb.org/t/p/w1280/show-backdrop.jpg',
  voteAverage: 8.9, voteCount: 12000, popularity: 90, adult: false,
  tagline: '', runtimeMinutes: null, episodeRuntimeMinutes: 47, status: 'Ended',
  homepageUrl: null, imdbId: null, numberOfSeasons: 5, numberOfEpisodes: 62,
  seasons: [], genres: [], productionCountries: [], spokenLanguages: [], cast: [], crew: [],
};

function episode(seasonNumber: number, episodeNumber: number): MediaEpisode {
  return {
    id: seasonNumber + '-' + episodeNumber, seasonNumber, episodeNumber, name: 'Pilot',
    overview: 'A new beginning.', airDate: '2008-01-20', runtimeMinutes: 47,
    stillUrl: 'https://image.tmdb.org/t/p/w300/episode.jpg', voteAverage: 8.1,
    voteCount: 100, productionCode: null, guestStars: [], crew: [],
  };
}

describe('TV episode progress storage', () => {
  beforeEach(() => vi.stubGlobal('localStorage', new MemoryStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('keeps guest and account progress isolated', () => {
    writeTvEpisodeProgress(null, show, episode(1, 1), { currentTime: 100, duration: 2700, completed: false, updatedAt: 1000 });
    writeTvEpisodeProgress('account-a', show, episode(1, 1), { currentTime: 250, duration: 2700, completed: false, updatedAt: 2000 });
    expect(readTvEpisodeProgress(null)[0].watchProgress.currentTime).toBe(100);
    expect(readTvEpisodeProgress('account-a')[0].watchProgress.currentTime).toBe(250);
    expect(readTvEpisodeProgress('account-b')).toEqual([]);
  });

  it('stores different seasons and episodes as separate entries', () => {
    writeTvEpisodeProgress(null, show, episode(1, 1), { currentTime: 100, duration: 2700, completed: false, updatedAt: 1000 });
    writeTvEpisodeProgress(null, show, episode(2, 1), { currentTime: 200, duration: 2700, completed: false, updatedAt: 2000 });
    writeTvEpisodeProgress(null, show, episode(1, 2), { currentTime: 300, duration: 2700, completed: false, updatedAt: 3000 });
    expect(readTvEpisodeProgress(null)).toHaveLength(3);
  });

  it('updates existing progress and clamps completed entries to their duration', () => {
    writeTvEpisodeProgress(null, show, episode(1, 1), { currentTime: 100, duration: 2700, completed: false, updatedAt: 1000 });
    const updated = writeTvEpisodeProgress(null, show, episode(1, 1), { currentTime: 220, duration: 2700, completed: true, updatedAt: 2000 });
    expect(readTvEpisodeProgress(null)).toHaveLength(1);
    expect(updated.watchProgress).toMatchObject({ currentTime: 2700, duration: 2700, completed: true });
  });

  it('supports clearing one episode position', () => {
    writeTvEpisodeProgress(null, show, episode(1, 1), { currentTime: 100, duration: 2700, completed: false, updatedAt: 1000 });
    removeTvEpisodeProgress(null, 'tmdb', '1396', 1, 1);
    expect(readTvEpisodeProgress(null)).toEqual([]);
  });

  it('does not throw when browser storage is unavailable', () => {
    vi.stubGlobal('localStorage', {
      getItem() { throw new Error('blocked'); },
      setItem() { throw new Error('blocked'); },
    });
    expect(readTvEpisodeProgress(null)).toEqual([]);
    expect(() => writeTvEpisodeProgress(null, show, episode(1, 1), {
      currentTime: 5, duration: 2700, completed: false, updatedAt: 1000,
    })).not.toThrow();
  });
});
