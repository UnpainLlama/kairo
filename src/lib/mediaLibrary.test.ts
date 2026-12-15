import { describe, expect, it } from 'vitest';
import { mergeMediaLibraryItems } from './mediaLibrary';

describe('unified media library ordering', () => {
  it('keeps movie and TV records distinct when their TMDB IDs match', () => {
    const movie = { mediaType: 'movie' as const, providerId: 'tmdb', externalId: '1396', updatedAt: 20, title: 'Movie' };
    const show = { mediaType: 'tv' as const, providerId: 'tmdb', externalId: '1396', updatedAt: 10, title: 'TV Show' };

    expect(mergeMediaLibraryItems([show, movie])).toEqual([movie, show]);
  });

  it('keeps the most recently updated copy of an identity and sorts newest first', () => {
    const oldMovie = { mediaType: 'movie' as const, providerId: 'tmdb', externalId: '603', updatedAt: 10, title: 'Old title' };
    const newMovie = { ...oldMovie, updatedAt: 30, title: 'Updated title' };
    const show = { mediaType: 'tv' as const, providerId: 'tmdb', externalId: '1396', updatedAt: 20, title: 'Show' };

    expect(mergeMediaLibraryItems([oldMovie, show, newMovie])).toEqual([newMovie, show]);
  });
});
