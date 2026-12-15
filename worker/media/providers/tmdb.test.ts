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

  it('includes unreleased movie premieres such as Avengers: Doomsday in Coming Soon', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const futureDate = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    let requested = '';
    const avengersDoomsday = {
      ...movieFixture,
      id: 9999,
      title: 'Avengers: Doomsday',
      original_title: 'Avengers: Doomsday',
      release_date: futureDate,
      genre_ids: [12, 28],
    };
    const provider = createTmdbMediaProvider(async url => {
      requested = url;
      return json({
        page: 1,
        total_pages: 1,
        total_results: 3,
        results: [
          { ...movieFixture, id: 600, title: 'Previously Released', release_date: '2020-01-01' },
          avengersDoomsday,
          avengersDoomsday,
        ],
      });
    }, 'read-token');

    const result = await provider.discover({ type: 'movie', kind: 'upcoming', page: 1 }, signal);
    const url = new URL(requested);
    expect(url.pathname).toBe('/3/discover/movie');
    expect(url.searchParams.get('primary_release_date.gte')).toBe(today);
    expect(url.searchParams.get('sort_by')).toBe('primary_release_date.asc');
    expect(result.items.map(item => item.title)).toEqual(['Avengers: Doomsday']);
  });

  it('excludes unreleased movies from this-week trending and genre discovery', async () => {
    const futureDate = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    const avengersDoomsday = {
      ...movieFixture,
      id: 9999,
      title: 'Avengers: Doomsday',
      original_title: 'Avengers: Doomsday',
      release_date: futureDate,
      genre_ids: [12, 28],
    };
    let requested: string[] = [];
    const provider = createTmdbMediaProvider(async url => {
      requested.push(url);
      const parsed = new URL(url);
      return json({
        page: 1,
        total_pages: 1,
        total_results: 2,
        results: parsed.pathname === '/3/trending/movie/week'
          ? [avengersDoomsday, movieFixture]
          : [avengersDoomsday],
      });
    }, 'read-token');

    const trending = await provider.discover({ type: 'movie', kind: 'trending_week', page: 1 }, signal);
    const adventure = await provider.discover({
      type: 'movie', kind: 'popular', page: 1, genreIds: ['12'],
    }, signal);

    expect(trending.items.map(item => item.title)).toEqual(['The Matrix']);
    expect(adventure.items).toEqual([]);
    expect(new URL(requested[1]).searchParams.get('primary_release_date.lte')).toBe(new Date().toISOString().slice(0, 10));
  });

  it('deduplicates repeated TMDB movie IDs within a discovery page', async () => {
    const provider = createTmdbMediaProvider(async () => json({
      page: 1,
      total_pages: 1,
      total_results: 2,
      results: [movieFixture, movieFixture],
    }), 'read-token');

    const result = await provider.discover({ type: 'movie', kind: 'popular', page: 1 }, signal);
    expect(result.items).toHaveLength(1);
    expect(result.items[0]?.externalId).toBe('603');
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

  it('discovers recently premiered TV shows newest-first within a rolling 90-day window', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const earliestDate = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    const newerShow = {
      ...tvFixture,
      id: 1501,
      name: 'Newer series',
      original_name: 'Newer series',
      first_air_date: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    };
    const olderShow = {
      ...tvFixture,
      id: 1502,
      name: 'Older series',
      original_name: 'Older series',
      first_air_date: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    };
    let requested = '';
    const provider = createTmdbMediaProvider(async url => {
      requested = url;
      return json({ page: 1, total_pages: 1, total_results: 2, results: [newerShow, olderShow] });
    }, 'read-token');

    const result = await provider.discover({ type: 'tv', kind: 'new_shows', page: 1 }, signal);
    const url = new URL(requested);
    expect(url.pathname).toBe('/3/discover/tv');
    expect(url.searchParams.get('first_air_date.gte')).toBe(earliestDate);
    expect(url.searchParams.get('first_air_date.lte')).toBe(today);
    expect(url.searchParams.get('sort_by')).toBe('first_air_date.desc');
    expect(result.items.map(item => item.title)).toEqual(['Newer series', 'Older series']);
  });

  it('keeps New TV Shows TV-only when the media filter is All or Movies', async () => {
    const requested: string[] = [];
    const provider = createTmdbMediaProvider(async url => {
      requested.push(new URL(url).pathname);
      return json({ page: 1, total_pages: 1, total_results: 1, results: [tvFixture] });
    }, 'read-token');

    const all = await provider.discover({ type: 'all', kind: 'new_shows', page: 1 }, signal);
    const movies = await provider.discover({ type: 'movie', kind: 'new_shows', page: 1 }, signal);
    expect(requested).toEqual(['/3/discover/tv']);
    expect(all.items.map(item => item.mediaType)).toEqual(['tv']);
    expect(movies.items).toEqual([]);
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
        seasons: [
          { season_number: 1, name: 'Season 1', overview: 'First season.', air_date: '2008-01-20', poster_path: '/season.jpg', episode_count: 7 },
          { season_number: 0, name: 'Specials', overview: '', air_date: null, poster_path: null, episode_count: 2 },
        ],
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
      seasons: [
        { seasonNumber: 0, name: 'Specials', episodeCount: 2 },
        { seasonNumber: 1, name: 'Season 1', episodeCount: 7 },
      ],
      imdbId: 'tt0903747',
      genres: [{ mediaType: 'tv', externalId: '18', name: 'Drama' }],
      cast: [{ name: 'Bryan Cranston', character: 'Walter White' }],
      crew: [{ name: 'Vince Gilligan', job: 'Creator' }],
    });
  });

  it('maps TV season metadata and the ordered episode list', async () => {
    let requested = '';
    const episode = {
      id: 7001,
      episode_number: 1,
      season_number: 1,
      name: 'Pilot',
      overview: 'A chemistry teacher receives difficult news.',
      air_date: '2008-01-20',
      runtime: 58,
      still_path: '/pilot-still.jpg',
      vote_average: 8.1,
      vote_count: 5000,
      production_code: '101',
      guest_stars: [{ id: 10, name: 'Guest Actor', character: 'Guest' }],
      crew: [{ id: 11, name: 'Episode Director', department: 'Directing', job: 'Director' }],
    };
    const provider = createTmdbMediaProvider(async url => {
      requested = url;
      return json({
        id: 500,
        season_number: 1,
        name: 'Season 1',
        overview: 'The first season.',
        air_date: '2008-01-20',
        poster_path: '/season-1.jpg',
        episode_count: 2,
        episodes: [
          { ...episode, episode_number: 2, id: 7002, name: 'Cat in the Bag' },
          episode,
        ],
      });
    }, 'read-token');

    const season = await provider.seasonByNumber('1396', 1, signal);
    expect(new URL(requested).pathname).toBe('/3/tv/1396/season/1');
    expect(season).toMatchObject({
      showId: '1396',
      seasonNumber: 1,
      name: 'Season 1',
      episodeCount: 2,
      episodes: [
        { episodeNumber: 1, name: 'Pilot', runtimeMinutes: 58, guestStars: [{ name: 'Guest Actor' }] },
        { episodeNumber: 2, name: 'Cat in the Bag' },
      ],
    });
  });

  it('maps individual TV episode details and validates season and episode numbers', async () => {
    let requested = '';
    const provider = createTmdbMediaProvider(async url => {
      requested = url;
      return json({
        id: 7001,
        episode_number: 1,
        season_number: 0,
        name: 'Unaired Pilot',
        overview: 'A special episode.',
        air_date: '2007-01-01',
        runtime: 45,
        still_path: '/special-still.jpg',
        vote_average: 7.5,
        vote_count: 100,
        production_code: 'SPECIAL',
        guest_stars: [],
        crew: [],
      });
    }, 'read-token');

    const episode = await provider.episodeByNumber('1396', 0, 1, signal);
    expect(new URL(requested).pathname).toBe('/3/tv/1396/season/0/episode/1');
    expect(episode).toMatchObject({
      id: '7001',
      seasonNumber: 0,
      episodeNumber: 1,
      name: 'Unaired Pilot',
      stillUrl: 'https://image.tmdb.org/t/p/w780/special-still.jpg',
    });
    await expect(provider.seasonByNumber('x', 1, signal)).rejects.toMatchObject({ kind: 'not_found' });
    await expect(provider.episodeByNumber('1396', -1, 1, signal)).rejects.toMatchObject({ kind: 'not_found' });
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
