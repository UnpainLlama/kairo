export type AnimeTitleLite = {
  id: string;
  title: string;
  romajiTitle?: string;
  nativeTitle?: string;
  coverImage?: string;
  bannerImage?: string;
  description?: string;
  format?: string;
  season?: string;
  status?: string;
  malId?: string;
  episodes?: number;
  score?: number;
  genres: string[];
  year?: number;
  seasonYear?: number;
};

export type AnimeEpisodeLite = {
  id: string;
  route: string;
  title: string;
  nativeTitle?: string;
  malId?: string;
  episodeNumber: number;
  subtractedEpisodeNumber?: number;
  episodeDate?: string;
  coverImage?: string;
  airType: 'sub' | 'dub';
  format?: string;
  year?: number;
  averageScore?: number;
};

export type AnimeEpisodeFeedLite = {
  episodes: AnimeEpisodeLite[];
  airType: 'sub' | 'dub';
  page: number;
  totalPages: number;
  hasNextPage: boolean;
};

type UnknownRecord = Record<string, unknown>;

function record(value: unknown): UnknownRecord | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as UnknownRecord : null;
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function number(value: unknown): number | undefined {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : undefined;
}

function image(value: unknown): string | undefined {
  if (typeof value === 'string' && value.startsWith('https://')) return value;
  const item = record(value);
  if (!item) return undefined;
  return image(item.extraLarge) ?? image(item.large) ?? image(item.medium) ?? image(item.url);
}

export function unwrapAnimePayload(payload: unknown): unknown {
  let current = payload;
  for (let index = 0; index < 4; index += 1) {
    const item = record(current);
    if (!item) break;
    if (item.data !== undefined) current = item.data;
    else if (item.success !== undefined && item.results !== undefined) current = item.results;
    else break;
  }
  return current;
}

export function normalizeAnimeTitle(value: unknown): AnimeTitleLite | null {
  const item = record(value);
  if (!item) return null;
  const titleValue = record(item.title);
  const title = text(titleValue?.english)
    ?? text(item.englishTitle)
    ?? text(titleValue?.romaji)
    ?? text(item.romajiTitle)
    ?? text(titleValue?.userPreferred)
    ?? text(item.name)
    ?? text(item.title)
    ?? text(titleValue?.native)
    ?? text(item.nativeTitle)
    ?? 'Untitled anime';
  const rawId = item.id ?? item.route ?? item.slug ?? item.malId;
  if (rawId === undefined || rawId === null) return null;
  const startDate = record(item.startDate);
  const studios = record(item.studios);
  const studioNames = Array.isArray(studios?.nodes)
    ? (studios?.nodes as unknown[]).map(entry => text(record(entry)?.name)).filter((entry): entry is string => Boolean(entry))
    : [];
  const genreValues = Array.isArray(item.genres) ? item.genres : [];
  const genres = genreValues.map(entry => text(entry) ?? text(record(entry)?.name)).filter((entry): entry is string => Boolean(entry));
  return {
    id: String(rawId),
    title,
    romajiTitle: text(titleValue?.romaji) ?? text(item.romajiTitle),
    nativeTitle: text(titleValue?.native) ?? text(item.nativeTitle),
    coverImage: image(item.coverImage) ?? image(item.poster) ?? image(item.image),
    bannerImage: image(item.bannerImage) ?? image(item.banner) ?? image(item.backdrop),
    description: text(item.description) ?? text(item.synopsis),
    format: text(item.format),
    season: text(item.season),
    status: text(item.status),
    malId: text(item.malId) ?? text(record(item.websites)?.mal) ?? text(record(item.websites)?.myanimelist),
    episodes: number(item.episodes) ?? number(item.episodeCount),
    score: number(item.averageScore) ?? number(item.meanScore) ?? number(item.score),
    genres: genres.length ? genres : studioNames,
    year: number(item.year) ?? number(item.seasonYear) ?? number(startDate?.year),
    seasonYear: number(item.seasonYear) ?? number(startDate?.year),
  };
}

export function normalizeAnimeList(payload: unknown): { items: AnimeTitleLite[]; page: number; total?: number; hasNextPage: boolean } {
  const root = unwrapAnimePayload(payload);
  const item = record(root);
  const rows = Array.isArray(root) ? root
    : Array.isArray(item?.results) ? item.results
    : Array.isArray(item?.items) ? item.items
    : Array.isArray(item?.media) ? item.media
    : Array.isArray(item?.anime) ? item.anime
    : Array.isArray(item?.entries) ? item.entries : [];
  const items = rows.map(normalizeAnimeTitle).filter((entry): entry is AnimeTitleLite => entry !== null);
  const page = number(item?.page) ?? 1;
  const perPage = number(item?.perPage) ?? number(item?.per_page) ?? 20;
  const total = number(item?.total) ?? number(item?.totalCount);
  const hasNextPage = typeof item?.hasNextPage === 'boolean' ? item.hasNextPage
    : typeof item?.hasNext === 'boolean' ? item.hasNext
    : total !== undefined ? page * perPage < total : items.length >= perPage;
  return { items, page, total, hasNextPage };
}

export function normalizeLatestAnimeEpisodes(payload: unknown): AnimeEpisodeFeedLite {
  const root = record(unwrapAnimePayload(payload));
  const rows = Array.isArray(root?.episodes) ? root.episodes : Array.isArray(root?.results) ? root.results : [];
  const episodes = rows.map((value): AnimeEpisodeLite | null => {
    const item = record(value);
    if (!item) return null;
    const id = text(item.id) ?? text(item.route);
    const route = text(item.route) ?? id;
    const title = text(item.englishTitle) ?? text(item.english) ?? text(item.romajiTitle)
      ?? text(item.romaji) ?? text(item.title) ?? text(item.nativeTitle) ?? text(item.native);
    const episodeNumber = number(item.episodeNumber);
    const airType = (text(item.airType) ?? text(root?.airType) ?? 'sub').toLowerCase();
    if (!id || !route || !title || !episodeNumber || (airType !== 'sub' && airType !== 'dub')) return null;
    return {
      id, route, title, episodeNumber, airType,
      nativeTitle: text(item.nativeTitle) ?? text(item.native),
      malId: text(item.malId),
      subtractedEpisodeNumber: number(item.subtractedEpisodeNumber),
      episodeDate: text(item.episodeDate),
      coverImage: image(item.coverImage) ?? image(item.poster),
      format: text(item.format) ?? text(item.mediaType),
      year: number(item.year) ?? number(item.seasonYear),
      averageScore: number(item.averageScore),
    };
  }).filter((entry): entry is AnimeEpisodeLite => entry !== null);
  const page = number(root?.page) ?? 1;
  const perPage = number(root?.perPage) ?? 12;
  const total = number(root?.total) ?? episodes.length;
  const totalPages = number(root?.totalPages) ?? Math.max(1, Math.ceil(total / perPage));
  return {
    episodes,
    airType: String(root?.airType ?? 'sub').toLowerCase() === 'dub' ? 'dub' : 'sub',
    page,
    totalPages,
    hasNextPage: typeof root?.hasNextPage === 'boolean' ? root.hasNextPage : page < totalPages,
  };
}

export function stripAnimeHtml(value: string): string {
  return value.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
}
