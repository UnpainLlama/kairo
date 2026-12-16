export type MediaType = 'movie' | 'tv';
export type MediaQueryType = MediaType | 'all';

export type MediaWatchProgress = {
  currentTime: number;
  duration: number;
  completed: boolean;
  updatedAt: number;
};

export type MediaSummary = {
  /** Client-side playback state; never part of TMDB catalogue responses. */
  watchProgress?: MediaWatchProgress;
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

export type MediaPage = {
  items: MediaSummary[];
  page: number;
  totalPages: number;
  totalResults: number;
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
  id: string; name: string; key: string; publishedAt: string | null;
  official: boolean; type: 'Trailer' | 'Teaser';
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

export type MediaGenre = {
  mediaType: MediaType;
  externalId: string;
  name: string;
};

export function mediaHref(media: Pick<MediaSummary, 'mediaType' | 'externalId'>): string {
  const id = encodeURIComponent(media.externalId);
  return media.mediaType === 'tv' ? '/movies/tv/' + id : '/movies/' + id;
}

export function mediaSeasonHref(externalId: string, seasonNumber: number): string {
  return mediaHref({ mediaType: 'tv', externalId }) + '/season/' + encodeURIComponent(String(seasonNumber));
}

export function mediaEpisodeHref(externalId: string, seasonNumber: number, episodeNumber: number): string {
  return mediaSeasonHref(externalId, seasonNumber) + '/episode/' + encodeURIComponent(String(episodeNumber));
}

export function mediaEpisodeWatchHref(externalId: string, seasonNumber: number, episodeNumber: number): string {
  return mediaEpisodeHref(externalId, seasonNumber, episodeNumber) + '/watch';
}

export function mediaYear(media: Pick<MediaSummary, 'releaseYear' | 'releaseDate'>): string | null {
  if (media.releaseYear) return String(media.releaseYear);
  return media.releaseDate?.slice(0, 4) ?? null;
}

export function mediaTypeLabel(type: MediaQueryType): string {
  return type === 'all' ? 'Movies & TV Shows' : type === 'tv' ? 'TV Shows' : 'Movies';
}

/** Stable media identity prevents duplicate cards when providers repeat a record across pages. */
export function uniqueMediaSummaries(items: MediaSummary[]): MediaSummary[] {
  const seen = new Set<string>();
  return items.filter(item => {
    const key = item.mediaType + ':' + item.providerId + ':' + item.externalId;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Top-ten ranking only includes titles with a confirmed release or first-air date today or earlier. */
export function isMediaReleased(
  media: Pick<MediaSummary, 'releaseDate'>,
  today = new Date().toISOString().slice(0, 10),
): boolean {
  return Boolean(media.releaseDate && media.releaseDate <= today);
}
