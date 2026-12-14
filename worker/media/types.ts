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

export type MediaDetail = MediaSummary & {
  tagline: string;
  runtimeMinutes: number | null;
  episodeRuntimeMinutes: number | null;
  status: string | null;
  homepageUrl: string | null;
  imdbId: string | null;
  numberOfSeasons: number | null;
  numberOfEpisodes: number | null;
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
}

export { ProviderError as MediaProviderError } from '../errors';
