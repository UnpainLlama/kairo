export type TitleText = string | {
  english?: string | null;
  romaji?: string | null;
  native?: string | null;
  userPreferred?: string | null;
};

export type AnimeTitle = {
  id: string;
  /** Numeric compatibility key that AnimeSchedule exposes for Miruro pipe resolution. */
  miruroId?: string;
  /** MyAnimeList ID, resolved for other independent metadata/playback providers. */
  malId?: string;
  /** AniDB ID, resolved for other independent metadata/playback providers. */
  anidbId?: string;
  /** Kitsu identifier exposed by AnimeSchedule for compatibility with legacy playback routes. */
  kitsuId?: string;
  mappingSource?: "animeschedule" | "kitsu" | "arm" | "kitsu+arm" | "unmapped";
  title: string;
  romajiTitle?: string;
  nativeTitle?: string;
  coverImage?: string;
  bannerImage?: string;
  description?: string;
  format?: string;
  status?: string;
  episodes?: number;
  duration?: number;
  score?: number;
  popularity?: number;
  genres: string[];
  studios: string[];
  season?: string;
  seasonYear?: number;
  year?: number;
  siteUrl?: string;
  countryOfOrigin?: string;
  donghua?: boolean;
};

export type AnimeEpisodeRelease = {
  id: string;
  route: string;
  title: string;
  /** Japanese display name, retained as secondary text below the English title. */
  nativeTitle?: string;
  romajiTitle?: string;
  /** MyAnimeList mapping when supplied for an airing entry. */
  malId?: string;
  episodeNumber: number;
  subtractedEpisodeNumber?: number;
  episodeDate?: string;
  coverImage?: string;
  airingStatus?: string;
  airType: "sub" | "dub";
  format?: string;
  year?: number;
  averageScore?: number;
};

export type AnimeEpisodeFeed = {
  episodes: AnimeEpisodeRelease[];
  airType: "sub" | "dub";
  page: number;
  perPage: number;
  total: number;
  totalPages: number;
  hasNextPage: boolean;
  timezone: string;
};

export type AnimeList = {
  items: AnimeTitle[];
  page: number;
  perPage: number;
  total?: number;
  hasNextPage: boolean;
};

export type ApiEnvelope<T> = {
  success: boolean;
  data?: T;
  error?: { code?: string; message?: string };
  meta?: { partial?: boolean };
};
