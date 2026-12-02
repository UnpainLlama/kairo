import type { AnimeEpisodeFeed, AnimeEpisodeRelease, AnimeList, AnimeTitle, TitleText } from "./types";

type UnknownRecord = Record<string, unknown>;

function record(value: unknown): UnknownRecord | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as UnknownRecord
    : null;
}

function text(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim();
  return undefined;
}

function number(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
  return undefined;
}

function image(value: unknown): string | undefined {
  if (typeof value === "string" && value.startsWith("https://")) return value;
  const obj = record(value);
  if (!obj) return undefined;
  return image(obj.extraLarge) ?? image(obj.large) ?? image(obj.medium) ?? image(obj.url);
}

function arrayOfNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((entry) => {
    if (typeof entry === "string") return entry;
    const obj = record(entry);
    return text(obj?.name) ?? text(obj?.english) ?? "";
  }).filter(Boolean);
}

function resolveTitle(value: unknown, item: UnknownRecord): { title: string; romaji?: string; native?: string } {
  const titleObject = record(value) as (Record<string, string | null | undefined> | null);
  const english = text(titleObject?.english) ?? text(item.englishTitle);
  const romaji = text(titleObject?.romaji) ?? text(item.romajiTitle);
  const native = text(titleObject?.native) ?? text(item.nativeTitle);
  const preferred = text(titleObject?.userPreferred);
  return {
    // AnimeSchedule's userPreferred/top-level title can be Japanese. Use the
    // explicit English name first, then the Latin-script Romaji name.
    title: english ?? romaji ?? preferred ?? native ?? text(value) ?? text(item.name) ?? "Untitled anime",
    romaji,
    native,
  };
}

export function normalizeAnime(value: unknown): AnimeTitle | null {
  const item = record(value);
  if (!item) return null;

  const titleInfo = resolveTitle(item.title, item);
  const cover = image(item.coverImage) ?? image(item.poster) ?? image(item.image) ?? image(item.thumbnail);
  const banner = image(item.bannerImage) ?? image(item.banner) ?? image(item.backdrop);
  const studiosRecord = record(item.studios);
  const studioList = studiosRecord?.nodes ?? studiosRecord?.edges ?? item.studios;
  const studios = Array.isArray(studioList)
    ? studioList.map((entry) => {
        const studio = record(entry);
        return text(studio?.name) ?? text(record(studio?.node)?.name) ?? "";
      }).filter(Boolean)
    : arrayOfNames(studioList);
  const genres = arrayOfNames(item.genres);
  const startDate = record(item.startDate);
  const seasonYear = number(item.seasonYear) ?? number(startDate?.year);
  const year = number(item.year) ?? seasonYear;
  const id = item.id ?? item.malId ?? item.mediaId;
  if (id === undefined || id === null) return null;

  return {
    id: String(id),
    miruroId: text(item.miruroId),
    malId: text(item.malId),
    anidbId: text(item.anidbId),
    kitsuId: text(item.kitsuId),
    mappingSource: ["animeschedule", "kitsu", "arm", "kitsu+arm", "unmapped"].includes(String(item.mappingSource))
      ? item.mappingSource as AnimeTitle["mappingSource"]
      : undefined,
    title: titleInfo.title,
    romajiTitle: titleInfo.romaji,
    nativeTitle: titleInfo.native,
    coverImage: cover,
    bannerImage: banner,
    description: text(item.description) ?? text(item.synopsis),
    format: text(item.format),
    status: text(item.status),
    episodes: number(item.episodes) ?? number(item.episodeCount),
    duration: number(item.duration),
    score: number(item.averageScore) ?? number(item.meanScore) ?? number(item.score),
    popularity: number(item.popularity),
    genres,
    studios,
    season: text(item.season),
    seasonYear,
    year,
    siteUrl: text(item.siteUrl) ?? text(item.url),
    countryOfOrigin: text(item.countryOfOrigin)?.toUpperCase(),
    donghua: item.donghua === true,
  };
}

function unwrap(value: unknown): unknown {
  let current = value;
  for (let i = 0; i < 4; i += 1) {
    const obj = record(current);
    if (!obj) break;
    if (obj.data !== undefined) current = obj.data;
    else if (obj.success !== undefined && obj.results !== undefined) current = obj.results;
    else break;
  }
  return current;
}

export function normalizeAnimeList(payload: unknown): AnimeList {
  const outer = record(payload);
  const root = outer?.data ?? (outer?.success !== undefined ? outer.results : payload);
  const obj = record(root);
  let rows: unknown[] = [];

  if (Array.isArray(root)) {
    rows = root;
  } else if (Array.isArray(obj?.results)) {
    rows = obj.results;
  } else if (Array.isArray(obj?.items)) {
    rows = obj.items;
  } else if (Array.isArray(obj?.media)) {
    rows = obj.media;
  } else if (Array.isArray(obj?.anime)) {
    rows = obj.anime;
  } else if (Array.isArray(obj?.entries)) {
    rows = obj.entries;
  }

  const items = rows.map(normalizeAnime).filter((entry): entry is AnimeTitle => entry !== null);
  const pagination = obj ?? {};
  const page = number(pagination.page) ?? 1;
  const perPage = number(pagination.perPage) ?? number(pagination.per_page) ?? 20;
  const total = number(pagination.total) ?? number(pagination.totalCount);
  const hasNextPage = typeof pagination.hasNextPage === "boolean"
    ? pagination.hasNextPage
    : typeof pagination.hasNext === "boolean"
      ? pagination.hasNext
      : total !== undefined ? page * perPage < total : items.length >= perPage;

  return { items, page, perPage, total, hasNextPage };
}

export function normalizeLatestEpisodeFeed(payload: unknown): AnimeEpisodeFeed {
  const root = record(unwrap(payload));
  const rows = Array.isArray(root?.episodes) ? root.episodes : Array.isArray(root?.results) ? root.results : [];
  const episodes = rows.map((value): AnimeEpisodeRelease | null => {
    const item = record(value);
    if (!item) return null;
    const id = text(item.id) ?? text(item.route);
    const route = text(item.route) ?? id;
    const englishTitle = text(item.englishTitle) ?? text(item.english);
    const romajiTitle = text(item.romajiTitle) ?? text(item.romaji);
    const nativeTitle = text(item.nativeTitle) ?? text(item.native);
    const title = englishTitle ?? romajiTitle ?? text(item.title) ?? nativeTitle;
    const episodeNumber = number(item.episodeNumber);
    const airType = text(item.airType)?.toLowerCase() ?? text(root?.airType)?.toLowerCase();
    if (!id || !route || !title || !episodeNumber || (airType !== "sub" && airType !== "dub")) return null;
    return {
      id, route, title, episodeNumber,
      ...(nativeTitle ? { nativeTitle } : {}),
      ...(romajiTitle ? { romajiTitle } : {}),
      ...(text(item.malId) ? { malId: text(item.malId) } : {}),
      subtractedEpisodeNumber: number(item.subtractedEpisodeNumber),
      episodeDate: text(item.episodeDate),
      coverImage: image(item.coverImage) ?? image(item.poster),
      airingStatus: text(item.airingStatus),
      airType,
      format: text(item.format) ?? text(item.mediaType),
      year: number(item.year) ?? number(item.seasonYear),
      averageScore: number(item.averageScore),
    };
  }).filter((item): item is AnimeEpisodeRelease => item !== null);
  const page = number(root?.page) ?? 1;
  const perPage = number(root?.perPage) ?? 12;
  const total = number(root?.total) ?? episodes.length;
  const totalPages = number(root?.totalPages) ?? Math.max(1, Math.ceil(total / perPage));
  const requestedType = text(root?.airType)?.toLowerCase();
  return {
    episodes,
    airType: requestedType === "dub" ? "dub" : "sub",
    page,
    perPage,
    total,
    totalPages,
    hasNextPage: typeof root?.hasNextPage === "boolean" ? root.hasNextPage : page < totalPages,
    timezone: text(root?.timezone) ?? "Africa/Johannesburg",
  };
}

export function normalizeNameList(payload: unknown): string[] {
  const outer = record(payload);
  const root = outer?.data ?? (outer?.success !== undefined ? outer.results : payload);
  if (Array.isArray(root)) return arrayOfNames(root);
  const obj = record(root);
  return arrayOfNames(obj?.genres ?? obj?.categories ?? obj?.tags ?? obj?.items ?? obj?.results);
}

export function normalizeAnimeDetail(payload: unknown): AnimeTitle | null {
  const root = unwrap(payload);
  const obj = record(root);
  if (!obj) return normalizeAnime(root);
  const candidate = obj.media ?? obj.anime ?? obj.info ?? obj;
  return normalizeAnime(candidate);
}

export function displayTitle(title: TitleText | unknown): string {
  if (typeof title === "string") return title;
  const obj = record(title);
  return text(obj?.english) ?? text(obj?.userPreferred) ?? text(obj?.romaji) ?? text(obj?.native) ?? "Untitled anime";
}

export function stripHtml(value: string): string {
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .trim();
}
