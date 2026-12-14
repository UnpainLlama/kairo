export type MediaType = 'movie' | 'tv';
export type MediaQueryType = MediaType | 'all';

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

export type MediaPage = {
  items: MediaSummary[];
  page: number;
  totalPages: number;
  totalResults: number;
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

export function mediaYear(media: Pick<MediaSummary, 'releaseYear' | 'releaseDate'>): string | null {
  if (media.releaseYear) return String(media.releaseYear);
  return media.releaseDate?.slice(0, 4) ?? null;
}

export function mediaTypeLabel(type: MediaQueryType): string {
  return type === 'all' ? 'Movies & TV Shows' : type === 'tv' ? 'TV Shows' : 'Movies';
}
