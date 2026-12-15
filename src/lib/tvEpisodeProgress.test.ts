import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createTvEpisodeProgressEntry,
  hideTvEpisodeProgressFromContinue,
  readTvEpisodeProgress,
  removeTvEpisodeProgress,
  writeTvEpisodeProgress,
} from './tvEpisodeProgress';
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

const show = {
  externalId: '1396',
  title: 'Breaking Bad',
  posterUrl: 'https://image.tmdb.org/t/p/w500/breaking-bad.jpg',
  seasons: [{ seasonNumber: 1, name: 'Season 1', overview: '', airDate: null, posterUrl: null, episodeCount: 7 }],
} as Pick<MediaDetail, 'externalId' | 'title' | 'posterUrl' | 'seasons'>;

function episode(seasonNumber: number, episodeNumber: number, name = 'Pilot'): Pick<MediaEpisode, 'seasonNumber' | 'episodeNumber' | 'name' | 'stillUrl'> {
  return {
    seasonNumber,
    episodeNumber,
    name,
    stillUrl: 'https://image.tmdb.org/t/p/w780/episode.jpg',
  };
}

describe('TV episode playback progress', () => {
  beforeEach(() => vi.stubGlobal('localStorage', new MemoryStorage()));
  afterEach(() => vi.unstubAllGlobals());

  it('keeps guest and signed-in account progress isolated', () => {
    const guest = createTvEpisodeProgressEntry(show, episode(1, 1), {
      currentTime: 120, duration: 2700, completed: false, updatedAt: 1000,
    });
    const account = createTvEpisodeProgressEntry(show, episode(1, 1), {
      currentTime: 360, duration: 2700, completed: false, updatedAt: 2000,
    });
    writeTvEpisodeProgress(null, guest);
    writeTvEpisodeProgress('account-a', account);

    expect(readTvEpisodeProgress(null)[0]?.watchProgress.currentTime).toBe(120);
    expect(readTvEpisodeProgress('account-a')[0]?.watchProgress.currentTime).toBe(360);
    expect(readTvEpisodeProgress('account-b')).toEqual([]);
  });

  it('uses show, season and episode together as the progress identity', () => {
    const entries = [
      createTvEpisodeProgressEntry(show, episode(1, 1, 'Episode 1'), {
        currentTime: 100, duration: 2700, completed: false, updatedAt: 1000,
      }),
      createTvEpisodeProgressEntry(show, episode(1, 2, 'Episode 2'), {
        currentTime: 200, duration: 2700, completed: false, updatedAt: 2000,
      }),
      createTvEpisodeProgressEntry(show, episode(2, 1, 'Season 2 Episode 1'), {
        currentTime: 300, duration: 2700, completed: false, updatedAt: 3000,
      }),
    ];
    entries.forEach(entry => writeTvEpisodeProgress('account-a', entry));

    expect(readTvEpisodeProgress('account-a')).toHaveLength(3);
    expect(readTvEpisodeProgress('account-a').map(entry => entry.episodeTitle)).toEqual([
      'Season 2 Episode 1', 'Episode 2', 'Episode 1',
    ]);
  });

  it('stores completed episodes at the end of their duration', () => {
    const entry = createTvEpisodeProgressEntry(show, episode(1, 1), {
      currentTime: 2600, duration: 2700, completed: true, updatedAt: 3000,
    });
    expect(entry.watchProgress).toMatchObject({
      currentTime: 2700, duration: 2700, completed: true,
    });
  });

  it('updates a single episode and removes only that episode', () => {
    const first = createTvEpisodeProgressEntry(show, episode(1, 1), {
      currentTime: 100, duration: 2700, completed: false, updatedAt: 1000,
    });
    const second = createTvEpisodeProgressEntry(show, episode(1, 2), {
      currentTime: 200, duration: 2700, completed: false, updatedAt: 2000,
    });
    writeTvEpisodeProgress(null, first);
    writeTvEpisodeProgress(null, second);
    writeTvEpisodeProgress(null, { ...first, watchProgress: { ...first.watchProgress, currentTime: 400, updatedAt: 3000 } });

    expect(readTvEpisodeProgress(null)).toHaveLength(2);
    expect(readTvEpisodeProgress(null).find(item => item.episodeNumber === 1)?.watchProgress.currentTime).toBe(400);
    removeTvEpisodeProgress(null, '1396', 1, 1);
    expect(readTvEpisodeProgress(null).map(item => item.episodeNumber)).toEqual([2]);
  });

  it('drops malformed episode identifiers and unsafe artwork when reading browser data', () => {
    const raw = [{
      providerId: 'tmdb',
      showId: '1396<script>',
      seasonNumber: 1,
      episodeNumber: 1,
      showTitle: 'Breaking Bad',
      seasonName: 'Season 1',
      episodeTitle: 'Pilot',
      posterUrl: 'https://evil.example/poster.jpg',
      stillUrl: 'javascript:alert(1)',
      watchProgress: { currentTime: 100, duration: 2700, completed: false, updatedAt: 1000 },
    }];
    localStorage.setItem('kairo-tv-episode-progress:v1:guest', JSON.stringify(raw));
    expect(readTvEpisodeProgress(null)).toEqual([]);
  });

  it('hides an episode from Continue Watching without deleting its resume position', () => {
    const entry = createTvEpisodeProgressEntry(show, episode(1, 3, 'And the Bag\'s in the River'), {
      currentTime: 840, duration: 2700, completed: false, updatedAt: 4000,
    });
    writeTvEpisodeProgress('account-a', entry);
    hideTvEpisodeProgressFromContinue('account-a', '1396', 1, 3);

    const saved = readTvEpisodeProgress('account-a')[0];
    expect(saved?.hiddenFromContinue).toBe(true);
    expect(saved?.watchProgress).toMatchObject({ currentTime: 840, duration: 2700, completed: false });
  });

  it('does not throw when browser storage is unavailable', () => {
    vi.stubGlobal('localStorage', {
      getItem() { throw new Error('blocked'); },
      setItem() { throw new Error('blocked'); },
    });
    expect(readTvEpisodeProgress(null)).toEqual([]);
    expect(() => writeTvEpisodeProgress(null, createTvEpisodeProgressEntry(show, episode(1, 1), {
      currentTime: 5, duration: 2700, completed: false, updatedAt: 1000,
    }))).not.toThrow();
  });
});
