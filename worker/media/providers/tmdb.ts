import { providerFetch, readJson, USER_AGENT, type FetchLike, isObject, asString } from '../../http';
import { ProviderError } from '../../errors';
import type {
  MediaCatalogProvider,
  MediaCredit,
  MediaDetail,
  MediaEpisode,
  MediaSeasonDetail,
  MediaSeasonSummary,
  MediaTrailer,
  MediaDiscoverQuery,
  MediaGenre,
  MediaPage,
  MediaSearchQuery,
  MediaSummary,
  MediaType,
} from '../types';

const API_BASE = 'https://api.themoviedb.org/3';
const API_HOST = 'api.themoviedb.org';
const IMAGE_BASE = 'https://image.tmdb.org/t/p';

function positiveInt(value: unknown): number | null {
  const n = typeof value === 'number'
    ? value
    : (typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

function boundedPage(value: number): number {
  return Number.isFinite(value) ? Math.min(500, Math.max(1, Math.floor(value))) : 1;
}

function nonNegativeInt(value: unknown): number | null {
  const n = typeof value === 'number'
    ? value
    : (typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : NaN);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}

function isoDate(value: unknown): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return Number.isFinite(Date.parse(value + 'T00:00:00Z')) ? value : null;
}

function yearFromDate(value: string | null): number | null {
  if (!value) return null;
  const year = Number(value.slice(0, 4));
  return Number.isInteger(year) ? year : null;
}

function imageUrl(path: unknown, size: 'w500' | 'w780' | 'w1280'): string | null {
  if (typeof path !== 'string' || !/^\/[A-Za-z0-9_./-]+\.(?:jpg|jpeg|png|webp)$/i.test(path) || path.includes('..')) return null;
  return IMAGE_BASE + '/' + size + path;
}

function finiteNumber(value: unknown, min = 0, max = Number.MAX_SAFE_INTEGER): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : null;
}

function todayUtc(): string {
  return new Date().toISOString().slice(0, 10);
}

function secureUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

function mapSummary(raw: unknown, mediaType: MediaType): MediaSummary {
  if (!isObject(raw)) throw new ProviderError('invalid_response', 'TMDB returned an unexpected media record.');
  const id = positiveInt(raw.id);
  const title = asString(mediaType === 'movie' ? raw.title : raw.name);
  if (id === null || !title) throw new ProviderError('invalid_response', 'TMDB media is missing a valid ID or title.');
  const releaseDate = isoDate(mediaType === 'movie' ? raw.release_date : raw.first_air_date);
  return {
    mediaType,
    providerId: 'tmdb',
    externalId: String(id),
    title,
    originalTitle: asString(mediaType === 'movie' ? raw.original_title : raw.original_name) ?? title,
    overview: asString(raw.overview) ?? '',
    releaseDate,
    releaseYear: yearFromDate(releaseDate),
    originalLanguage: asString(raw.original_language),
    posterUrl: imageUrl(raw.poster_path, 'w500'),
    backdropUrl: imageUrl(raw.backdrop_path, 'w1280'),
    voteAverage: finiteNumber(raw.vote_average, 0, 10),
    voteCount: positiveInt(raw.vote_count) ?? 0,
    popularity: finiteNumber(raw.popularity) ?? 0,
    adult: raw.adult === true,
  };
}

function uniqueMediaSummaries(items: MediaSummary[]): MediaSummary[] {
  const seen = new Set<string>();
  return items.filter(item => {
    const key = item.mediaType + ':' + item.providerId + ':' + item.externalId;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function mapCredit(raw: unknown, kind: 'cast' | 'crew'): MediaCredit | null {
  if (!isObject(raw)) return null;
  const name = asString(raw.name);
  if (!name) return null;
  const personId = positiveInt(raw.id);
  const order = finiteNumber(raw.order, 0, 100000);
  return {
    externalPersonId: personId === null ? null : String(personId),
    name,
    department: asString(raw.known_for_department) ?? asString(raw.department),
    job: asString(raw.job),
    character: kind === 'cast' ? asString(raw.character) : null,
    profileUrl: imageUrl(raw.profile_path, 'w500'),
    order: order === null ? 0 : Math.floor(order),
  };
}

function mapSeasonSummary(raw: unknown): MediaSeasonSummary | null {
  if (!isObject(raw)) return null;
  const seasonNumber = nonNegativeInt(raw.season_number);
  const name = asString(raw.name);
  if (seasonNumber === null || !name) return null;
  return {
    seasonNumber,
    name,
    overview: asString(raw.overview) ?? '',
    airDate: isoDate(raw.air_date),
    posterUrl: imageUrl(raw.poster_path, 'w500'),
    episodeCount: nonNegativeInt(raw.episode_count) ?? 0,
  };
}

function mapEpisode(raw: unknown): MediaEpisode {
  if (!isObject(raw)) throw new ProviderError('invalid_response', 'TMDB returned an unexpected episode record.');
  const id = positiveInt(raw.id);
  const episodeNumber = nonNegativeInt(raw.episode_number);
  const seasonNumber = nonNegativeInt(raw.season_number);
  const name = asString(raw.name);
  if (id === null || episodeNumber === null || seasonNumber === null || !name) {
    throw new ProviderError('invalid_response', 'TMDB episode is missing a valid ID, number or title.');
  }
  const guestStars = Array.isArray(raw.guest_stars) ? raw.guest_stars : [];
  const crew = Array.isArray(raw.crew) ? raw.crew : [];
  return {
    id: String(id),
    episodeNumber,
    seasonNumber,
    name,
    overview: asString(raw.overview) ?? '',
    airDate: isoDate(raw.air_date),
    runtimeMinutes: positiveInt(raw.runtime),
    stillUrl: imageUrl(raw.still_path, 'w780'),
    voteAverage: finiteNumber(raw.vote_average, 0, 10),
    voteCount: positiveInt(raw.vote_count) ?? 0,
    productionCode: asString(raw.production_code),
    guestStars: guestStars.slice(0, 30).flatMap(item => {
      const credit = mapCredit(item, 'cast');
      return credit ? [credit] : [];
    }),
    crew: crew.slice(0, 30).flatMap(item => {
      const credit = mapCredit(item, 'crew');
      return credit ? [credit] : [];
    }),
  };
}

function mapGenres(raw: unknown, mediaType: MediaType): MediaGenre[] {
  if (!Array.isArray(raw)) return [];
  const out: MediaGenre[] = [];
  const seen = new Set<string>();
  for (const value of raw) {
    if (!isObject(value)) continue;
    const id = positiveInt(value.id);
    const name = asString(value.name);
    if (id === null || !name || seen.has(String(id))) continue;
    seen.add(String(id));
    out.push({ mediaType, externalId: String(id), name });
  }
  return out;
}

function mapCountries(raw: unknown): { code: string; name: string }[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap(value => {
    if (!isObject(value)) return [];
    const code = asString(value.iso_3166_1);
    const name = asString(value.name);
    return code && /^[A-Z]{2}$/.test(code) && name ? [{ code, name }] : [];
  });
}

function mapLanguages(raw: unknown): { code: string; name: string; englishName: string | null }[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap(value => {
    if (!isObject(value)) return [];
    const code = asString(value.iso_639_1);
    const name = asString(value.name);
    if (!code || !/^[a-z]{2,3}$/.test(code) || !name) return [];
    return [{ code, name, englishName: asString(value.english_name) }];
  });
}

function mapPage(raw: unknown, mediaType: MediaType, releaseWindow: 'released' | 'future' = 'released'): MediaPage {
  if (!isObject(raw) || !Array.isArray(raw.results)) {
    throw new ProviderError('invalid_response', 'TMDB returned an unexpected media page.');
  }
  const today = todayUtc();
  const items = uniqueMediaSummaries(raw.results.flatMap(item => {
    try {
      const media = mapSummary(item, mediaType);
      if (releaseWindow === 'future') return media.releaseDate && media.releaseDate > today ? [media] : [];
      return media.releaseDate && media.releaseDate > today ? [] : [media];
    } catch {
      return [];
    }
  }));
  return {
    items,
    page: positiveInt(raw.page) ?? 1,
    totalPages: positiveInt(raw.total_pages) ?? 0,
    totalResults: positiveInt(raw.total_results) ?? 0,
  };
}

function mergePages(
  pages: MediaPage[],
  page: number,
  sortBy: 'popularity' | 'rating' | 'releaseDate' = 'popularity',
): MediaPage {
  const items = uniqueMediaSummaries(pages.flatMap(result => result.items)).sort((a, b) => {
    if (sortBy === 'rating') return (b.voteAverage ?? 0) - (a.voteAverage ?? 0) || b.voteCount - a.voteCount;
    if (sortBy === 'releaseDate') return (a.releaseDate ?? '9999-12-31').localeCompare(b.releaseDate ?? '9999-12-31');
    return b.popularity - a.popularity || b.voteCount - a.voteCount;
  });
  return {
    items,
    page,
    totalPages: Math.max(0, ...pages.map(result => result.totalPages)),
    totalResults: pages.reduce((sum, result) => sum + result.totalResults, 0),
  };
}

function normalizedSearchText(value: string): string {
  return value.normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function searchTitleRank(title: string, originalTitle: string, query: string): number {
  const normalizedQuery = normalizedSearchText(query);
  if (!normalizedQuery) return 0;
  const candidates = [title, originalTitle].map(normalizedSearchText).filter(Boolean);
  if (candidates.some(value => value === normalizedQuery)) return 0;
  if (candidates.some(value => value.startsWith(normalizedQuery))) return 1;
  if (candidates.some(value => value.includes(normalizedQuery))) return 2;
  return 3;
}

/** Keep TMDB's relevance order within each media type instead of popularity-sorting search results. */
function mergeSearchPages(pages: MediaPage[], page: number, query: string): MediaPage {
  const ranked = pages.flatMap((result, sourceIndex) => result.items.map((item, rank) => ({
    item,
    rank,
    sourceIndex,
    titleRank: searchTitleRank(item.title, item.originalTitle, query),
  })));
  ranked.sort((a, b) =>
    a.titleRank - b.titleRank ||
    a.rank - b.rank ||
    a.sourceIndex - b.sourceIndex
  );
  return {
    items: ranked.map(entry => entry.item),
    page,
    totalPages: Math.max(0, ...pages.map(result => result.totalPages)),
    totalResults: pages.reduce((sum, result) => sum + result.totalResults, 0),
  };
}

function emptyPage(page: number): MediaPage {
  return { items: [], page, totalPages: 0, totalResults: 0 };
}

function dateField(mediaType: MediaType): string {
  return mediaType === 'movie' ? 'primary_release_date' : 'first_air_date';
}

function discoverPath(mediaType: MediaType, kind: MediaDiscoverQuery['kind']): string {
  if (kind === 'trending_day' || kind === 'trending_week') {
    return `/trending/${mediaType}/${kind === 'trending_day' ? 'day' : 'week'}`;
  }
  const paths: Record<MediaType, Record<MediaDiscoverQuery['kind'], string>> = {
    movie: {
      trending_day: '/trending/movie/day',
      trending_week: '/trending/movie/week',
      popular: '/movie/popular',
      top_rated: '/movie/top_rated',
      upcoming: '/discover/movie',
      now_playing: '/movie/now_playing',
      airing_today: '',
      on_the_air: '',
    },
    tv: {
      trending_day: '/trending/tv/day',
      trending_week: '/trending/tv/week',
      popular: '/tv/popular',
      top_rated: '/tv/top_rated',
      upcoming: '/discover/tv',
      now_playing: '/tv/on_the_air',
      airing_today: '/tv/airing_today',
      on_the_air: '/tv/on_the_air',
    },
  };
  return paths[mediaType][kind];
}

export function createTmdbMediaProvider(
  fetchImpl: FetchLike,
  accessToken: string | undefined,
): MediaCatalogProvider {
  const token = accessToken?.trim() ?? '';

  async function get(path: string, params: Record<string, string>, signal: AbortSignal): Promise<unknown> {
    if (!token) throw new ProviderError('unavailable', 'TMDB is not configured. Set the TMDB_ACCESS_TOKEN Worker secret.');
    const url = new URL(API_BASE + path);
    Object.entries(params).forEach(([key, value]) => url.searchParams.set(key, value));
    const response = await providerFetch(fetchImpl, url.toString(), {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: 'Bearer ' + token,
        'User-Agent': USER_AGENT,
      },
      signal,
    }, API_HOST);
    if (response.status === 404) throw new ProviderError('not_found', 'TMDB has no matching title.');
    if (response.status === 401 || response.status === 403) throw new ProviderError('unavailable', 'TMDB rejected the configured API credentials.');
    if (response.status === 400) throw new ProviderError('invalid_response', 'TMDB rejected the media request.');
    if (!response.ok) throw new ProviderError('unavailable', 'TMDB could not complete the media request.');
    return readJson(response);
  }

  async function discoverOne(query: MediaDiscoverQuery, mediaType: MediaType, signal: AbortSignal): Promise<MediaPage> {
    const page = boundedPage(query.page);
    const params: Record<string, string> = { page: String(page) };
    const validYear = query.year !== undefined && Number.isInteger(query.year) && query.year >= 1800 && query.year <= 2200;
    const validGenres = (query.genreIds ?? []).filter(id => /^\d+$/.test(id)).slice(0, 10);
    const validLanguage = Boolean(query.originalLanguage && /^[a-z]{2,3}$/.test(query.originalLanguage));
    const includeAdult = query.includeAdult === true;
    if (validGenres.length) params.with_genres = validGenres.join(',');
    if (validLanguage) params.with_original_language = query.originalLanguage!;
    const field = dateField(mediaType);
    const today = todayUtc();
    const hasFilters = Boolean(validYear || validGenres.length || validLanguage || includeAdult);
    const path = hasFilters || query.kind === 'upcoming' ? `/discover/${mediaType}` : discoverPath(mediaType, query.kind);

    if (hasFilters || query.kind === 'upcoming') {
      const sortBy = query.kind === 'top_rated' ? 'vote_average.desc'
        : query.kind === 'upcoming' ? `${field}.asc` : 'popularity.desc';
      params.include_adult = String(includeAdult);
      params.sort_by = sortBy;
      if (query.kind === 'top_rated') params['vote_count.gte'] = '50';
    }
    if (validYear) params[mediaType === 'movie' ? 'primary_release_year' : 'first_air_date_year'] = String(query.year);
    if (query.kind === 'upcoming') {
      params[field + '.gte'] = today;
    } else if (hasFilters && query.kind === 'airing_today') {
      params['air_date.gte'] = today;
      params['air_date.lte'] = today;
    } else if (hasFilters) {
      params[field + '.lte'] = today;
    }

    if (!path) return emptyPage(page);
    const raw = await get(path, params, signal);
    return mapPage(raw, mediaType, query.kind === 'upcoming' ? 'future' : 'released');
  }

  return {
    id: 'tmdb',
    async discover(query: MediaDiscoverQuery, signal: AbortSignal): Promise<MediaPage> {
      if (query.type === 'all') {
        const types: MediaType[] = query.kind === 'airing_today' || query.kind === 'on_the_air'
          ? ['tv']
          : ['movie', 'tv'];
        const pages = await Promise.all(types.map(type => discoverOne(query, type, signal)));
        const sortBy = query.kind === 'top_rated' ? 'rating' : query.kind === 'upcoming' ? 'releaseDate' : 'popularity';
        return mergePages(pages, boundedPage(query.page), sortBy);
      }
      return discoverOne(query, query.type, signal);
    },

    async search(query: MediaSearchQuery, signal: AbortSignal): Promise<MediaPage> {
      const term = query.query.trim().slice(0, 120);
      const page = boundedPage(query.page);
      if (!term) return emptyPage(page);
      const searchOne = async (mediaType: MediaType): Promise<MediaPage> => {
        const params: Record<string, string> = {
          query: term,
          page: String(page),
          include_adult: String(query.includeAdult === true),
        };
        if (query.year !== undefined && Number.isInteger(query.year) && query.year >= 1800 && query.year <= 2200) {
          params[mediaType === 'movie' ? 'primary_release_year' : 'first_air_date_year'] = String(query.year);
        }
        if (query.language && /^[a-z]{2}-[A-Z]{2}$/.test(query.language)) params.language = query.language;
        return mapPage(await get(`/search/${mediaType}`, params, signal), mediaType);
      };
      if (query.type === 'all') return mergeSearchPages(await Promise.all([searchOne('movie'), searchOne('tv')]), page, term);
      return searchOne(query.type);
    },

    async byId(mediaType: MediaType, externalId: string, signal: AbortSignal): Promise<MediaDetail> {
      if (!/^\d{1,12}$/.test(externalId) || positiveInt(externalId) === null) {
        throw new ProviderError('not_found', 'TMDB media ID must be a positive integer.');
      }
      const raw = await get(`/${mediaType}/${externalId}`, { append_to_response: 'credits,external_ids,videos' }, signal);
      if (!isObject(raw)) throw new ProviderError('invalid_response', 'TMDB returned an unexpected media detail shape.');
      const summary = mapSummary(raw, mediaType);
      const credits = isObject(raw.credits) ? raw.credits : {};
      const castRaw = Array.isArray(credits.cast) ? credits.cast : [];
      const crewRaw = Array.isArray(credits.crew) ? credits.crew : [];
      const videoBlock = isObject(raw.videos) ? raw.videos : {};
      const videoResults = Array.isArray(videoBlock.results) ? videoBlock.results : [];
      const trailers: MediaTrailer[] = videoResults.flatMap((item): MediaTrailer[] => {
        if (!isObject(item) || item.site !== 'YouTube' ||
            (item.type !== 'Trailer' && item.type !== 'Teaser') ||
            typeof item.key !== 'string' || !/^[A-Za-z0-9_-]{6,20}$/.test(item.key)) return [];
        const published = asString(item.published_at);
        const publishedAt = published && Number.isFinite(Date.parse(published)) ? published.slice(0, 10) : null;
        return [{
          id: asString(item.id) ?? item.key,
          name: asString(item.name) ?? (item.type === 'Trailer' ? 'Official trailer' : 'Teaser'),
          key: item.key,
          publishedAt,
          official: item.official === true,
          type: item.type,
        }];
      }).sort((a, b) => Number(b.official) - Number(a.official) ||
        Number(b.type === 'Trailer') - Number(a.type === 'Trailer') ||
        (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '')).slice(0, 8);
      const external = isObject(raw.external_ids) ? raw.external_ids : {};
      const imdb = asString(external.imdb_id) ?? asString(raw.imdb_id);
      const episodeRuntime = Array.isArray(raw.episode_run_time)
        ? positiveInt(raw.episode_run_time.find(value => positiveInt(value) !== null)) : null;
      const seasonsRaw = Array.isArray(raw.seasons) ? raw.seasons : [];
      const seasons = seasonsRaw.flatMap(item => {
        const season = mapSeasonSummary(item);
        return season ? [season] : [];
      }).sort((a, b) => a.seasonNumber - b.seasonNumber);
      return {
        ...summary,
        trailers,
        tagline: asString(raw.tagline) ?? '',
        runtimeMinutes: positiveInt(raw.runtime),
        episodeRuntimeMinutes: episodeRuntime,
        status: asString(raw.status),
        homepageUrl: secureUrl(raw.homepage),
        imdbId: imdb && /^tt\d+$/.test(imdb) ? imdb : null,
        numberOfSeasons: positiveInt(raw.number_of_seasons),
        numberOfEpisodes: positiveInt(raw.number_of_episodes),
        seasons,
        genres: mapGenres(raw.genres, mediaType),
        productionCountries: mapCountries(raw.production_countries),
        spokenLanguages: mapLanguages(raw.spoken_languages),
        cast: castRaw.slice(0, 40).flatMap(item => {
          const credit = mapCredit(item, 'cast');
          return credit ? [credit] : [];
        }),
        crew: crewRaw.slice(0, 80).flatMap(item => {
          const credit = mapCredit(item, 'crew');
          return credit ? [credit] : [];
        }),
      };
    },

    async genres(mediaType: MediaType, language: string, signal: AbortSignal): Promise<MediaGenre[]> {
      const params: Record<string, string> = {};
      if (/^[a-z]{2}-[A-Z]{2}$/.test(language)) params.language = language;
      const raw = await get(`/genre/${mediaType}/list`, params, signal);
      if (!isObject(raw)) throw new ProviderError('invalid_response', 'TMDB returned an unexpected genre list.');
      return mapGenres(raw.genres, mediaType);
    },
    async seasonByNumber(externalId: string, seasonNumber: number, signal: AbortSignal): Promise<MediaSeasonDetail> {
      if (!/^\d{1,12}$/.test(externalId) || positiveInt(externalId) === null ||
          !Number.isInteger(seasonNumber) || seasonNumber < 0 || seasonNumber > 999) {
        throw new ProviderError('not_found', 'TMDB show or season identifier is invalid.');
      }
      const raw = await get(`/tv/${externalId}/season/${seasonNumber}`, {}, signal);
      if (!isObject(raw)) throw new ProviderError('invalid_response', 'TMDB returned an unexpected season detail shape.');
      const season = mapSeasonSummary(raw);
      if (!season || season.seasonNumber !== seasonNumber) {
        throw new ProviderError('not_found', 'TMDB has no matching TV season.');
      }
      const episodesRaw = Array.isArray(raw.episodes) ? raw.episodes : [];
      const episodes = episodesRaw.flatMap(item => {
        try {
          const episode = mapEpisode(item);
          return episode.seasonNumber === seasonNumber ? [episode] : [];
        } catch {
          return [];
        }
      }).sort((a, b) => a.episodeNumber - b.episodeNumber);
      return { ...season, showId: externalId, episodes };
    },

    async episodeByNumber(externalId: string, seasonNumber: number, episodeNumber: number, signal: AbortSignal): Promise<MediaEpisode> {
      if (!/^\d{1,12}$/.test(externalId) || positiveInt(externalId) === null ||
          !Number.isInteger(seasonNumber) || seasonNumber < 0 || seasonNumber > 999 ||
          !Number.isInteger(episodeNumber) || episodeNumber < 0 || episodeNumber > 9999) {
        throw new ProviderError('not_found', 'TMDB show, season or episode identifier is invalid.');
      }
      const raw = await get(`/tv/${externalId}/season/${seasonNumber}/episode/${episodeNumber}`, {}, signal);
      const episode = mapEpisode(raw);
      if (episode.seasonNumber !== seasonNumber || episode.episodeNumber !== episodeNumber) {
        throw new ProviderError('not_found', 'TMDB has no matching TV episode.');
      }
      return episode;
    },
  };
}
