export type MediaType = 'movie' | 'tv';
export type MediaQueryType = MediaType | 'all';
export type MediaListKind =
  | 'trending_day'
  | 'trending_week'
  | 'popular'
  | 'top_rated'
  | 'upcoming'
  | 'now_playing'
  | 'airing_today'
  | 'on_the_air';

export type MediaDiscoverQuery = {
  type: MediaQueryType;
  kind: MediaListKind;
  page: number;
  year?: number;
  genreIds?: string[];
  originalLanguage?: string;
  includeAdult?: boolean;
};

export type MediaSearchQuery = {
  type: MediaQueryType;
  query: string;
  page: number;
  year?: number;
  includeAdult?: boolean;
  language?: string;
};

export type MediaGenre = {
  mediaType: MediaType;
  externalId: string;
  name: string;
};

export type MediaSummary = {
  mediaType: MediaType;
  providerId: 'tmdb';
  externalId: string;
  title: string;
  originalTitle: string;
  overview: string;
  releaseDate: string | null;
  releaseYear: number | null;
  originalLanguage: string | null;
  posterUrl: string | null;
  backdropUrl: string | null;
  voteAverage: number | null;
  voteCount: number;
  popularity: number;
  adult: boolean;
};

export type MediaCredit = {
  externalPersonId: string | null;
  name: string;
  department: string | null;
  job: string | null;
  character: string | null;
  profileUrl: string | null;
  order: number;
};

export type MediaSeasonSummary = {
  seasonNumber: number;
  name: string;
  overview: string;
  airDate: string | null;
  posterUrl: string | null;
  episodeCount: number;
};

export type MediaEpisode = {
  id: string;
  episodeNumber: number;
  seasonNumber: number;
  name: string;
  overview: string;
  airDate: string | null;
  runtimeMinutes: number | null;
  stillUrl: string | null;
  voteAverage: number | null;
  voteCount: number;
  productionCode: string | null;
  guestStars: MediaCredit[];
  crew: MediaCredit[];
};

export type MediaSeasonDetail = MediaSeasonSummary & {
  showId: string;
  episodes: MediaEpisode[];
};

export type MediaTrailer = {
  id: string;
  name: string;
  key: string;
  publishedAt: string | null;
  official: boolean;
  type: 'Trailer' | 'Teaser';
};

export type MediaDetail = MediaSummary & {
  trailers: MediaTrailer[];
  tagline: string;
  runtimeMinutes: number | null;
  episodeRuntimeMinutes: number | null;
  status: string | null;
  homepageUrl: string | null;
  imdbId: string | null;
  numberOfSeasons: number | null;
  numberOfEpisodes: number | null;
  seasons: MediaSeasonSummary[];
  genres: MediaGenre[];
  productionCountries: { code: string; name: string }[];
  spokenLanguages: { code: string; name: string; englishName: string | null }[];
  cast: MediaCredit[];
  crew: MediaCredit[];
};

export type MediaPage = {
  items: MediaSummary[];
  page: number;
  totalPages: number;
  totalResults: number;
};

export interface MediaCatalogProvider {
  readonly id: string;
  discover(query: MediaDiscoverQuery, signal: AbortSignal): Promise<MediaPage>;
  search(query: MediaSearchQuery, signal: AbortSignal): Promise<MediaPage>;
  byId(mediaType: MediaType, externalId: string, signal: AbortSignal): Promise<MediaDetail>;
  genres(mediaType: MediaType, language: string, signal: AbortSignal): Promise<MediaGenre[]>;
  seasonByNumber(externalId: string, seasonNumber: number, signal: AbortSignal): Promise<MediaSeasonDetail>;
  episodeByNumber(externalId: string, seasonNumber: number, episodeNumber: number, signal: AbortSignal): Promise<MediaEpisode>;
}

export { ProviderError as MediaProviderError } from '../errors';
