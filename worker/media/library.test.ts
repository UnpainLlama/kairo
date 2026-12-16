import { describe, expect, it } from 'vitest';
import { parseMediaLibraryInput } from './library';

const valid = {
  mediaType: 'tv',
  providerId: 'tmdb',
  externalId: '1396',
  status: 'watchlist',
  isFavorite: false,
  rating: null,
};

describe('parseMediaLibraryInput', () => {
  it('accepts a valid TV show list entry', () => {
    expect(parseMediaLibraryInput(valid)).toEqual(valid);
  });

  it('accepts a valid Movie list entry', () => {
    expect(parseMediaLibraryInput({ ...valid, mediaType: 'movie' }))
      .toMatchObject({ mediaType: 'movie', providerId: 'tmdb' });
  });

  it('accepts explicit removal and a bounded rating', () => {
    expect(parseMediaLibraryInput({ ...valid, status: null, rating: 8.5 }))
      .toMatchObject({ status: null, rating: 8.5 });
  });

  it.each([
    null,
    [],
    {},
    { ...valid, mediaType: 'anime' },
    { ...valid, providerId: 'imdb' },
    { ...valid, externalId: '0' },
    { ...valid, externalId: 'tt0944947' },
    { ...valid, status: 'watching' },
    { ...valid, isFavorite: 1 },
    { ...valid, rating: -0.1 },
    { ...valid, rating: 10.1 },
    { ...valid, rating: Number.NaN },
  ])('rejects malformed media library input: %j', value => {
    expect(parseMediaLibraryInput(value)).toBeNull();
  });
});
