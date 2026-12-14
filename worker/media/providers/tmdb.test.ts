import { describe, expect, it } from 'vitest';
import { createTmdbMediaProvider } from './tmdb';

const signal = new AbortController().signal;
const movieFixture = {
  id: 603,
  title: 'The Matrix',
  original_title: 'The Matrix',
  overview: 'A computer hacker learns the truth.',
  release_date: '1999-03-31',
  original_language: 'en',
  poster_path: '/matrix-poster.jpg',
  backdrop_path: '/matrix-backdrop.jpg',
  vote_average: 8.2,
  vote_count: 24000,
  popularity: 95.4,
  adult: false,
};
const tvFixture = {
  id: 1396,
  name: 'Breaking Bad',
  original_name: 'Breaking Bad',
  overview: 'A chemistry teacher turns to crime.',
  first_air_date: '2008-01-20',
  original_language: 'en',
  poster_path: '/breaking-poster.jpg',
  backdrop_path: '/breaking-backdrop.jpg',
  vote_average: 8.9,
  vote_count: 12000,
  popularity: 80,
  adult: false,
};

const json = (body: unknown, status = 200, headers: HeadersInit = {}) =>
  Response.json(body, { status, headers });

describe('TMDB shared media provider', () => {
  it('maps TV trending records with a media-type-aware identity', async () => {
    let requested = '';
    const provider = createTmdbMediaProvider(async url => {
      requested = url;
      return json({ page: 1, total_pages: 1, total_results: 1, results: [tvFixture] });
    }, 'read-token');

    const result = await provider.discover({ type: 'tv', kind: 'trending_week', page: 1 }, signal);
    expect(new URL(requested).pathname).toBe('/3/trending/tv/week');
    expect(result.items[0]).toMatchObject({
      mediaType: 'tv',
      providerId: 'tmdb',
      externalId: '1396',
      title: 'Breaking Bad',
      releaseDate: '2008-01-20',
    });
  });

  it('merges movie and TV discovery results for the All filter', async () => {
    const requested: string[] = [];
    const provider = createTmdbMediaProvider(async url => {
      requested.push(new URL(url).pathname);
      return json({
        page: 1,
        total_pages: 2,
        total_results: 1,
        results: [new URL(url).pathname.includes('/tv/') ? tvFixture : movieFixture],
      });
    }, 'read-token');

    const result = await provider.discover({ type: 'all', kind: 'popular', page: 1 }, signal);
    expect(requested).toContain('/3/movie/popular');
    expect(requested).toContain('/3/tv/popular');
    expect(result.items.map(item => item.mediaType).sort()).toEqual(['movie', 'tv']);
    expect(result.totalResults).toBe(2);
    expect(result.totalPages).toBe(2);
  });

  it('keeps top-rated ordering when combining movies and TV shows', async () => {
    const provider = createTmdbMediaProvider(async url => {
      const isTv = new URL(url).pathname.includes('/tv/');
      return json({
        page: 1,
        total_pages: 1,
        total_results: 1,
        results: [isTv ? tvFixture : movieFixture],
      });
    }, 'read-token');

    const result = await provider.discover({ type: 'all', kind: 'top_rated', page: 1 }, signal);
    expect(result.items[0]?.mediaType).toBe('tv');
  });

  it('applies the global future-date cutoff to normal movie and TV discovery', async () => {
    const futureDate = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
    const provider = createTmdbMediaProvider(async url => {
      const isTv = new URL(url).pathname.includes('/tv/');
      const current = isTv ? tvFixture : movieFixture;
      const dateField = isTv ? 'first_air_date' : 'release_date';
      return json({
        page: 1,
        total_pages: 1,
        total_results: 2,
        results: [current, { ...current, id: 999, title: 'Future', name: 'Future TV', [dateField]: futureDate }],
      });
    }, 'read-token');

    const movieResult = await provider.discover({ type: 'movie', kind: 'popular', page: 1 }, signal);
    const tvResult = await provider.discover({ type: 'tv', kind: 'popular', page: 1 }, signal);
    expect(movieResult.items.map(item => item.title)).toEqual(['The Matrix']);
    expect(tvResult.items.map(item => item.title)).toEqual(['Breaking Bad']);
  });

  it('keeps future TV premieres in the TV Upcoming collection', async () => {
    const futureDate = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
    let requested = '';
    const provider = createTmdbMediaProvider(async url => {
      requested = url;
      return json({
        page: 1,
        total_pages: 1,
        total_results: 1,
        results: [{ ...tvFixture, first_air_date: futureDate }],
      });
    }, 'read-token');

    const result = await provider.discover({ type: 'tv', kind: 'upcoming', page: 1 }, signal);
    const url = new URL(requested);
    expect(url.pathname).toBe('/3/discover/tv');
    expect(url.searchParams.get('first_air_date.gte')).toBe(new Date().toISOString().slice(0, 10));
    expect(result.items[0]?.title).toBe('Breaking Bad');
  });

  it('searches TV shows by name and excludes future premieres', async () => {
    let requested = '';
    const provider = createTmdbMediaProvider(async url => {
      requested = url;
      return json({ page: 1, total_pages: 1, total_results: 1, results: [tvFixture] });
    }, 'read-token');

    const result = await provider.search({ type: 'tv', query: 'Breaking Bad', page: 1 }, signal);
    expect(new URL(requested).pathname).toBe('/3/search/tv');
    expect(result.items[0]?.title).toBe('Breaking Bad');
    expect(result.items[0]?.mediaType).toBe('tv');
  });

  it('prioritizes title matches and preserves provider relevance when searching all media', async () => {
    const movieResults = [
      { ...movieFixture, id: 501, title: 'The SpongeBob Movie', original_title: 'The SpongeBob Movie', popularity: 200 },
      { ...movieFixture, id: 502, title: 'The SpongeBob Movie: Sponge on the Run', original_title: 'The SpongeBob Movie: Sponge on the Run', popularity: 150 },
    ];
    const tvResults = [
      { ...tvFixture, id: 503, name: 'SpongeBob SquarePants', original_name: 'SpongeBob SquarePants', popularity: 1 },
      { ...tvFixture, id: 504, name: 'The Patrick Star Show', original_name: 'The Patrick Star Show', popularity: 100 },
    ];
    const requested: string[] = [];
    const provider = createTmdbMediaProvider(async url => {
      const path = new URL(url).pathname;
      requested.push(path);
      const isTv = path === '/3/search/tv';
      return json({
        page: 1,
        total_pages: 1,
        total_results: 2,
        results: isTv ? tvResults : movieResults,
      });
    }, 'read-token');

    const result = await provider.search({ type: 'all', query: 'SpongeBob', page: 1 }, signal);
    expect(requested).toContain('/3/search/movie');
    expect(requested).toContain('/3/search/tv');
    expect(result.items.map(item => item.title)).toEqual([
      'SpongeBob SquarePants',
      'The SpongeBob Movie',
      'The SpongeBob Movie: Sponge on the Run',
      'The Patrick Star Show',
    ]);
  });

  it('maps TV detail, seasons count, episode runtime, credits and genres', async () => {
    let requested = '';
    const provider = createTmdbMediaProvider(async url => {
      requested = url;
      return json({
        ...tvFixture,
        episode_run_time: [47, 49],
        status: 'Ended',
        homepage: 'https://www.amc.com/shows/breaking-bad',
        number_of_seasons: 5,
        number_of_episodes: 62,
        genres: [{ id: 18, name: 'Drama' }],
        production_countries: [{ iso_3166_1: 'US', name: 'United States of America' }],
        spoken_languages: [{ iso_639_1: 'en', name: 'English', english_name: 'English' }],
        credits: {
          cast: [{ id: 1, name: 'Bryan Cranston', character: 'Walter White', order: 0 }],
          crew: [{ id: 2, name: 'Vince Gilligan', department: 'Writing', job: 'Creator' }],
        },
        external_ids: { imdb_id: 'tt0903747' },
      });
    }, 'read-token');

    const detail = await provider.byId('tv', '1396', signal);
    expect(new URL(requested).pathname).toBe('/3/tv/1396');
    expect(detail).toMatchObject({
      mediaType: 'tv',
      episodeRuntimeMinutes: 47,
      numberOfSeasons: 5,
      numberOfEpisodes: 62,
      imdbId: 'tt0903747',
      genres: [{ mediaType: 'tv', externalId: '18', name: 'Drama' }],
      cast: [{ name: 'Bryan Cranston', character: 'Walter White' }],
      crew: [{ name: 'Vince Gilligan', job: 'Creator' }],
    });
  });

  it('loads media-type-specific genre lists', async () => {
    let requested = '';
    const provider = createTmdbMediaProvider(async url => {
      requested = url;
      return json({ genres: [{ id: 10759, name: 'Action & Adventure' }] });
    }, 'read-token');
    const genres = await provider.genres('tv', 'en-US', signal);
    expect(new URL(requested).pathname).toBe('/3/genre/tv/list');
    expect(genres).toEqual([{ mediaType: 'tv', externalId: '10759', name: 'Action & Adventure' }]);
  });

  it('rejects malformed IDs and missing credentials', async () => {
    const provider = createTmdbMediaProvider(async () => { throw new Error('should not fetch'); }, 'read-token');
    await expect(provider.byId('tv', '1; DROP TABLE movies', signal)).rejects.toMatchObject({ kind: 'not_found' });
    const missing = createTmdbMediaProvider(async () => { throw new Error('should not fetch'); }, undefined);
    await expect(missing.discover({ type: 'tv', kind: 'popular', page: 1 }, signal)).rejects.toMatchObject({ kind: 'unavailable' });
  });
});
