import { describe, expect, it } from 'vitest';
import { parseTvEpisodeProgressInput } from './progress';

const valid = {
  providerId: 'tmdb',
  externalId: '1396',
  seasonNumber: 2,
  episodeNumber: 5,
  currentTime: 125,
  duration: 2700,
  completed: false,
  updatedAt: 1700000000000,
};

describe('parseTvEpisodeProgressInput', () => {
  it('accepts a valid episode position', () => {
    expect(parseTvEpisodeProgressInput(valid, 1700000001000)).toEqual(valid);
  });

  it('accepts season zero specials and episode zero', () => {
    expect(parseTvEpisodeProgressInput({ ...valid, seasonNumber: 0, episodeNumber: 0 }, 1700000001000))
      .toMatchObject({ seasonNumber: 0, episodeNumber: 0 });
  });

  it('normalizes provider ID and clamps a position to duration', () => {
    expect(parseTvEpisodeProgressInput({ ...valid, providerId: ' TMDB ', currentTime: 2750 }, 1700000001000))
      .toMatchObject({ providerId: 'tmdb', currentTime: 2700 });
  });

  it('stores completed episodes at the duration', () => {
    expect(parseTvEpisodeProgressInput({ ...valid, currentTime: 1900, completed: true }, 1700000001000))
      .toMatchObject({ currentTime: 2700, completed: true });
  });

  it('uses the server timestamp when the client omits updatedAt', () => {
    const { updatedAt: _updatedAt, ...withoutTimestamp } = valid;
    expect(parseTvEpisodeProgressInput(withoutTimestamp, 1700000000000)?.updatedAt).toBe(1700000000000);
  });

  it.each([
    null,
    [],
    {},
    { ...valid, providerId: 'vidlink' },
    { ...valid, externalId: '0' },
    { ...valid, externalId: 'tt0944947' },
    { ...valid, seasonNumber: -1 },
    { ...valid, seasonNumber: 1000 },
    { ...valid, episodeNumber: -1 },
    { ...valid, episodeNumber: 10000 },
    { ...valid, currentTime: -1 },
    { ...valid, currentTime: 2731 },
    { ...valid, duration: 0 },
    { ...valid, duration: 108001 },
    { ...valid, completed: 'true' },
    { ...valid, updatedAt: 1700000031001 },
    { ...valid, updatedAt: 1.5 },
  ])('rejects malformed or out-of-range progress: %j', value => {
    expect(parseTvEpisodeProgressInput(value, 1700000000000)).toBeNull();
  });
});
