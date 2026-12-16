import { describe, expect, it } from 'vitest';
import { isMediaReleased, mediaEpisodeHref, mediaEpisodeWatchHref, mediaSeasonHref, uniqueMediaSummaries, type MediaSummary } from './media';

const matrix: MediaSummary = {
  mediaType: 'movie',
  providerId: 'tmdb',
  externalId: '603',
  title: 'The Matrix',
  originalTitle: 'The Matrix',
  overview: '',
  releaseDate: '1999-03-31',
  releaseYear: 1999,
  originalLanguage: 'en',
  posterUrl: null,
  backdropUrl: null,
  voteAverage: 8.2,
  voteCount: 24000,
  popularity: 95.4,
  adult: false,
};

describe('shared Movies and TV catalogue helpers', () => {
  it('removes repeated records while preserving distinct media identities', () => {
    const sameMovie = { ...matrix };
    const sameTmdbIdTv = { ...matrix, mediaType: 'tv' as const, title: 'Different TV title' };
    expect(uniqueMediaSummaries([matrix, sameMovie, sameTmdbIdTv])).toEqual([matrix, sameTmdbIdTv]);
  });

  it('builds stable deep links for TV seasons and episodes', () => {
    expect(mediaSeasonHref('1396', 2)).toBe('/movies/tv/1396/season/2');
    expect(mediaEpisodeHref('1396', 2, 5)).toBe('/movies/tv/1396/season/2/episode/5');
    expect(mediaEpisodeWatchHref('1396', 2, 5)).toBe('/movies/tv/1396/season/2/episode/5/watch');
    expect(mediaEpisodeWatchHref('1396', 0, 1)).toBe('/movies/tv/1396/season/0/episode/1/watch');
  });

  it('treats only titles with a confirmed date on or before today as released', () => {
    expect(isMediaReleased(matrix, '2026-12-15')).toBe(true);
    expect(isMediaReleased({ releaseDate: '2026-12-15' }, '2026-12-15')).toBe(true);
    expect(isMediaReleased({ releaseDate: '2026-12-18' }, '2026-12-15')).toBe(false);
    expect(isMediaReleased({ releaseDate: null }, '2026-12-15')).toBe(false);
  });
});
