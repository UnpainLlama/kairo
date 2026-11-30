import { resolveKitsuExternalIds } from "./mappings";

type JsonRecord = Record<string, unknown>;

const KITSU_BASE_URL = "https://kitsu.io/api/edge/";
const MAX_PAGE = 500;
const KITSU_MAX_PER_PAGE = 20;
const SEASONS = new Set(["WINTER", "SPRING", "SUMMER", "FALL"]);
const FORMATS = new Set(["TV", "TV_SHORT", "MOVIE", "SPECIAL", "OVA", "ONA", "MUSIC"]);
const STATUSES = new Set(["RELEASING", "FINISHED", "NOT_YET_RELEASED"]);
const GENRES = [
  "Action", "Adventure", "Comedy", "Drama", "Fantasy", "Horror",
  "Mystery", "Romance", "Sci-Fi", "Slice of Life", "Sports",
  "Supernatural", "Thriller",
];

type KitsuResult = {
  status: number;
  payload: JsonRecord;
  retryAfter?: string;
};

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asRecord(value: unknown): JsonRecord {
  return isRecord(value) ? value : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function numeric(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

function safeToken(value: string, max = 80): boolean {
  return value.length > 0 && value.length <= max && /^[\p{L}\p{N}._ -]+$/u.test(value);
}

function slugify(value: string): string {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function json(body: unknown, status = 200, cacheSeconds = 0, extraHeaders?: HeadersInit): Response {
  const headers = new Headers(extraHeaders);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", cacheSeconds > 0 ? `public, max-age=${cacheSeconds}, s-maxage=${cacheSeconds}` : "no-store");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return new Response(JSON.stringify(body), { status, headers });
}

function error(status: number, code: string, message: string, retryAfter?: string): Response {
  return json(
    { success: false, error: { code, message } },
    status,
    0,
    retryAfter ? { "Retry-After": retryAfter } : undefined,
  );
}

function upstreamError(result: KitsuResult, context: string): Response {
  if (result.status === 404) return error(404, "KITSU_NOT_FOUND", "The requested anime was not found in Kitsu.");
  if (result.status === 429) {
    return error(429, "KITSU_RATE_LIMITED", "Kitsu is temporarily rate-limiting requests. Please retry shortly.", result.retryAfter);
  }
  return error(
    502,
    "KITSU_UPSTREAM_ERROR",
    `Kitsu could not complete the ${context} request (HTTP ${result.status}).`,
  );
}

async function requestKitsu(path: string, query?: URLSearchParams): Promise<KitsuResult> {
  const url = new URL(path.replace(/^\/+/, ""), KITSU_BASE_URL);
  if (query) url.search = query.toString();

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/vnd.api+json",
        "User-Agent": "KairoAnime/0.1 (+https://github.com/UnpainLlama/kairo)",
      },
      signal: AbortSignal.timeout(12_000),
    });
    const payload = await response.json().catch(() => null) as unknown;
    return {
      status: response.status,
      payload: asRecord(payload),
      retryAfter: response.headers.get("Retry-After") ?? undefined,
    };
  } catch {
    return { status: 0, payload: {} };
  }
}

function yearFromDate(value: unknown): number | undefined {
  const date = text(value);
  if (!date) return undefined;
  const match = date.match(/^(\d{4})-(\d{2})/);
  if (!match) return undefined;
  const year = Number(match[1]);
  return year >= 1900 && year <= 2100 ? year : undefined;
}

function seasonFromDate(value: unknown): string | undefined {
  const date = text(value);
  const match = date?.match(/^\d{4}-(\d{2})/);
  if (!match) return undefined;
  const month = Number(match[1]);
  if (month >= 1 && month <= 3) return "WINTER";
  if (month >= 4 && month <= 6) return "SPRING";
  if (month >= 7 && month <= 9) return "SUMMER";
  if (month >= 10 && month <= 12) return "FALL";
  return undefined;
}

function mappedExternalId(
  anime: JsonRecord,
  included: unknown[],
  acceptedSites: string[],
): string | undefined {
  const relationship = asRecord(asRecord(anime.relationships).mappings);
  const references = new Set(asArray(relationship.data)
    .map(asRecord)
    .filter((item) => item.type === "mappings")
    .map((item) => String(item.id ?? "")));
  for (const candidate of included) {
    const mapping = asRecord(candidate);
    if (mapping.type !== "mappings" || !references.has(String(mapping.id ?? ""))) continue;
    const attributes = asRecord(mapping.attributes);
    const site = String(attributes.externalSite ?? "").toLowerCase();
    const externalId = String(attributes.externalId ?? "").trim();
    if (acceptedSites.includes(site) && /^\d+$/.test(externalId) && Number(externalId) > 0) return externalId;
  }
  return undefined;
}

function mappedExternalIds(anime: JsonRecord, included: unknown[]): {
  anilistId?: string;
  malId?: string;
  anidbId?: string;
} {
  return {
    anilistId: mappedExternalId(anime, included, ["anilist/anime", "anilist"]),
    malId: mappedExternalId(anime, included, ["myanimelist/anime", "myanimelist", "mal/anime", "mal"]),
    anidbId: mappedExternalId(anime, included, ["anidb/anime", "anidb"]),
  };
}

function relatedNames(anime: JsonRecord, included: unknown[]): string[] {
  const relationships = asRecord(anime.relationships);
  const refs = [
    ...asArray(asRecord(relationships.genres).data),
    ...asArray(asRecord(relationships.categories).data),
  ].map(asRecord);
  const ids = new Set(refs.map((item) => String(item.id ?? "")));
  const names = included
    .filter((item) => {
      const resource = asRecord(item);
      return (resource.type === "genres" || resource.type === "categories") && ids.has(String(resource.id ?? ""));
    })
    .map((item) => {
      const attributes = asRecord(asRecord(item).attributes);
      return text(attributes.title) ?? text(attributes.name);
    })
    .filter((name): name is string => Boolean(name));
  return [...new Set(names)];
}

function normalizeKitsuAnime(value: unknown, included: unknown[]): JsonRecord | null {
  const anime = asRecord(value);
  const attributes = asRecord(anime.attributes);
  const id = text(anime.id);
  if (!id) return null;

  const titles = asRecord(attributes.titles);
  const canonicalTitle = text(attributes.canonicalTitle) ?? text(titles.en) ?? text(titles.en_jp) ?? id;
  const startDate = text(attributes.startDate);
  const subtype = text(attributes.subtype);
  const rawStatus = (text(attributes.status) ?? "").toLowerCase();
  const status = rawStatus === "current"
    ? "RELEASING"
    : rawStatus === "finished"
      ? "FINISHED"
      : rawStatus === "upcoming" || rawStatus === "tba"
        ? "NOT_YET_RELEASED"
        : text(attributes.status)?.toUpperCase();

  const poster = asRecord(attributes.posterImage);
  const cover = asRecord(attributes.coverImage);
  const averageRating = numeric(attributes.averageRating);
  const externalIds = mappedExternalIds(anime, included);

  return {
    id,
    ...externalIds,
    title: {
      english: text(titles.en) ?? canonicalTitle,
      romaji: text(titles.en_jp),
      native: text(titles.ja_jp),
      userPreferred: canonicalTitle,
    },
    coverImage: {
      large: text(poster.large) ?? text(poster.original) ?? text(poster.medium),
    },
    bannerImage: {
      large: text(cover.large) ?? text(cover.original),
    },
    description: text(attributes.synopsis) ?? text(attributes.description),
    format: subtype?.toUpperCase(),
    status,
    episodes: numeric(attributes.episodeCount),
    duration: numeric(attributes.episodeLength),
    score: averageRating,
    popularity: numeric(attributes.userCount),
    genres: relatedNames(anime, included),
    studios: [],
    season: seasonFromDate(startDate),
    seasonYear: yearFromDate(startDate),
    year: yearFromDate(startDate),
    siteUrl: `https://kitsu.io/anime/${encodeURIComponent(id)}`,
  };
}

function mapRecords(value: unknown, included: unknown[]): JsonRecord[] {
  return asArray(value)
    .map((item) => normalizeKitsuAnime(item, included))
    .filter((item): item is JsonRecord => item !== null);
}

function pagination(source: URLSearchParams): { page: number; perPage: number; offset: number } | Response {
  const rawPage = source.get("page");
  const rawPerPage = source.get("per_page");
  const page = rawPage ? Number(rawPage) : 1;
  const requestedPerPage = rawPerPage ? Number(rawPerPage) : KITSU_MAX_PER_PAGE;
  if ((rawPage !== null && !/^\d+$/.test(rawPage))
    || (rawPerPage !== null && !/^\d+$/.test(rawPerPage))
    || !Number.isSafeInteger(page) || page < 1 || page > MAX_PAGE
    || !Number.isSafeInteger(requestedPerPage) || requestedPerPage < 1 || requestedPerPage > 50) {
    return error(400, "INVALID_PAGINATION", `page must be 1-${MAX_PAGE} and per_page must be 1-50.`);
  }
  const perPage = Math.min(requestedPerPage, KITSU_MAX_PER_PAGE);
  return { page, perPage, offset: (page - 1) * perPage };
}

function sortValue(value: string | null, fallback: string): string {
  const sort = (value ?? "").toUpperCase();
  switch (sort) {
    case "POPULARITY_DESC": return "popularityRank";
    case "SCORE_DESC": return "ratingRank";
    case "TRENDING_DESC": return "-userCount";
    case "START_DATE_DESC": return "-startDate";
    case "START_DATE": return "startDate";
    case "TITLE_ROMAJI":
    case "TITLE_ENGLISH": return "canonicalTitle";
    case "EPISODES_DESC": return "-episodeCount";
    default: return fallback;
  }
}

function subtypeFilter(value: string): string {
  switch (value.toUpperCase()) {
    case "TV_SHORT": return "TV";
    case "MOVIE": return "movie";
    case "SPECIAL": return "special";
    case "OVA": return "OVA";
    case "ONA": return "ONA";
    case "MUSIC": return "music";
    default: return value.toUpperCase();
  }
}

function statusFilter(value: string): string {
  switch (value.toUpperCase()) {
    case "RELEASING": return "current";
    case "FINISHED": return "finished";
    case "NOT_YET_RELEASED": return "upcoming";
    default: return value.toLowerCase();
  }
}

function buildCollectionQuery(
  source: URLSearchParams,
  page: { page: number; perPage: number; offset: number },
  options: { category?: string } = {},
): URLSearchParams | Response {
  const query = new URLSearchParams({
    "page[limit]": String(page.perPage),
    "page[offset]": String(page.offset),
    include: "mappings,categories",
  });

  const genre = source.get("genre");
  const tag = source.get("tag");
  const categoryValues = [genre, tag].filter((value): value is string => Boolean(value));
  for (const value of categoryValues) {
    if (!safeToken(value, 80)) return error(400, "INVALID_CATEGORY", "Genre or tag contains unsupported characters.");
  }
  if (categoryValues.length) query.set("filter[categories]", categoryValues.map(slugify).join(","));

  const year = source.get("year");
  if (year) {
    if (!/^\d{4}$/.test(year) || Number(year) < 1900 || Number(year) > 2100) {
      return error(400, "INVALID_YEAR", "Year must be between 1900 and 2100.");
    }
    query.set("filter[seasonYear]", year);
  }

  const season = source.get("season")?.toUpperCase();
  if (season) {
    if (!SEASONS.has(season)) return error(400, "INVALID_SEASON", "Season must be WINTER, SPRING, SUMMER or FALL.");
    query.set("filter[season]", season.toLowerCase());
  }

  const format = source.get("format")?.toUpperCase();
  if (format) {
    if (!FORMATS.has(format)) return error(400, "INVALID_FORMAT", "Anime format is invalid.");
    query.set("filter[subtype]", subtypeFilter(format));
  }

  const status = source.get("status")?.toUpperCase();
  if (status) {
    if (!STATUSES.has(status)) return error(400, "INVALID_STATUS", "Anime status is invalid.");
    query.set("filter[status]", statusFilter(status));
  }

  const fallbackSort = options.category === "top" ? "ratingRank"
    : options.category === "popular" ? "-userCount"
      : options.category === "upcoming" ? "startDate"
        : options.category === "recent" ? "-startDate"
          : "popularityRank";
  query.set("sort", sortValue(source.get("sort"), fallbackSort));
  return query;
}

type CollectionResult = {
  records: JsonRecord[];
  page: number;
  perPage: number;
  total?: number;
  hasNextPage: boolean;
};

async function fetchCollection(query: URLSearchParams): Promise<{ status: number; result?: CollectionResult; retryAfter?: string }> {
  const response = await requestKitsu("anime", query);
  if (response.status < 200 || response.status >= 300) {
    return { status: response.status, retryAfter: response.retryAfter };
  }
  const data = asArray(response.payload.data);
  const included = asArray(response.payload.included);
  const pageLimit = numeric(query.get("page[limit]")) ?? KITSU_MAX_PER_PAGE;
  const offset = numeric(query.get("page[offset]")) ?? 0;
  const total = numeric(asRecord(response.payload.meta).count);
  const links = asRecord(response.payload.links);
  return {
    status: response.status,
    result: {
      records: mapRecords(data, included),
      page: Math.floor(offset / pageLimit) + 1,
      perPage: pageLimit,
      total,
      hasNextPage: Boolean(links.next),
    },
  };
}

function collectionResponse(result: CollectionResult, cacheSeconds: number): Response {
  return json({
    success: true,
    data: {
      page: result.page,
      perPage: result.perPage,
      total: result.total,
      hasNextPage: result.hasNextPage,
      results: result.records,
    },
  }, 200, cacheSeconds);
}

export async function handleKitsuRequest(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/anime/")) return null;
  if (request.method !== "GET") return error(405, "METHOD_NOT_ALLOWED", "Anime API endpoints only accept GET requests.");

  const route = url.pathname.slice("/api/anime/".length).replace(/\/+$/, "");
  const source = url.searchParams;

  if (route === "home") {
    const [trending, popular] = await Promise.all([
      fetchCollection(new URLSearchParams({
        "page[limit]": "20", "page[offset]": "0", include: "mappings,categories", sort: "popularityRank",
      })),
      fetchCollection(new URLSearchParams({
        "page[limit]": "20", "page[offset]": "0", include: "mappings,categories", sort: "-userCount",
      })),
    ]);
    const available = [trending, popular].filter((item) => item.result);
    if (!available.length) return error(502, "KITSU_UNAVAILABLE", "Anime discovery is temporarily unavailable from Kitsu.");
    return json({
      success: true,
      data: {
        spotlight: trending.result ? {
          page: trending.result.page, perPage: trending.result.perPage, total: trending.result.total,
          hasNextPage: trending.result.hasNextPage, results: trending.result.records,
        } : null,
        trending: trending.result ? {
          page: trending.result.page, perPage: trending.result.perPage, total: trending.result.total,
          hasNextPage: trending.result.hasNextPage, results: trending.result.records,
        } : null,
        popular: popular.result ? {
          page: popular.result.page, perPage: popular.result.perPage, total: popular.result.total,
          hasNextPage: popular.result.hasNextPage, results: popular.result.records,
        } : null,
      },
      meta: { partial: available.length !== 2 },
    }, 200, 90);
  }

  if (route === "search" || route === "suggestions") {
    const queryText = (source.get("query") ?? "").trim();
    if (queryText.length < 2 || queryText.length > 100) return error(400, "INVALID_QUERY", "Search query must contain between 2 and 100 characters.");
    const page = pagination(route === "suggestions"
      ? new URLSearchParams({ page: "1", per_page: "5" })
      : source);
    if (page instanceof Response) return page;
    const query = new URLSearchParams({
      "filter[text]": queryText,
      "page[limit]": String(route === "suggestions" ? 5 : page.perPage),
      "page[offset]": String(page.offset),
      include: "mappings,categories",
      sort: "popularityRank",
    });
    // Search filters use the same validation and Kitsu parameter mapping as browse.
    // Suggestions stay intentionally small and unfiltered for autocomplete.
    if (route === "search") {
      const filters = buildCollectionQuery(source, page);
      if (filters instanceof Response) return filters;
      for (const key of [
        "filter[categories]",
        "filter[seasonYear]",
        "filter[season]",
        "filter[subtype]",
        "filter[status]",
      ]) {
        const value = filters.get(key);
        if (value) query.set(key, value);
      }
      if (source.has("sort")) query.set("sort", filters.get("sort") ?? "popularityRank");
    }
    const result = await fetchCollection(query);
    if (!result.result) return upstreamError({ status: result.status, payload: {}, retryAfter: result.retryAfter }, "search");
    return collectionResponse(result.result, route === "suggestions" ? 20 : 60);
  }

  if (route === "browse" || route.startsWith("browse/")) {
    const category = route === "browse" ? "" : route.slice("browse/".length);
    if (category && !new Set(["trending", "popular", "top", "upcoming", "recent"]).has(category)) {
      return error(404, "UNKNOWN_BROWSE_CATEGORY", "This anime collection does not exist.");
    }
    const page = pagination(source);
    if (page instanceof Response) return page;
    const query = buildCollectionQuery(source, page, { category: category || undefined });
    if (query instanceof Response) return query;
    if (category === "upcoming") query.set("filter[status]", "upcoming");
    if (category === "recent") query.set("filter[status]", "current");
    if (category === "trending") query.set("sort", "-userCount");
    const result = await fetchCollection(query);
    if (!result.result) return upstreamError({ status: result.status, payload: {}, retryAfter: result.retryAfter }, "browse");
    return collectionResponse(result.result, category === "popular" || category === "top" ? 300 : 120);
  }

  if (route === "seasonal") {
    const page = pagination(source);
    if (page instanceof Response) return page;
    const season = (source.get("season") ?? "WINTER").toUpperCase();
    const year = source.get("year") ?? String(new Date().getUTCFullYear());
    if (!SEASONS.has(season)) return error(400, "INVALID_SEASON", "Season must be WINTER, SPRING, SUMMER or FALL.");
    if (!/^\d{4}$/.test(year) || Number(year) < 1900 || Number(year) > 2100) return error(400, "INVALID_YEAR", "Year must be between 1900 and 2100.");
    const query = new URLSearchParams({
      "filter[season]": season.toLowerCase(),
      "filter[seasonYear]": year,
      "page[limit]": String(page.perPage),
      "page[offset]": String(page.offset),
      include: "mappings,categories",
      sort: "popularityRank",
    });
    const result = await fetchCollection(query);
    if (!result.result) return upstreamError({ status: result.status, payload: {}, retryAfter: result.retryAfter }, "seasonal");
    return collectionResponse(result.result, 300);
  }

  if (route === "genres" || route === "tags") {
    return json({ success: true, data: { genres: GENRES } }, 200, 3600);
  }

  const detailMatch = route.match(/^detail\/(\d+)$/);
  if (detailMatch) {
    const id = detailMatch[1];
    const result = await requestKitsu(`anime/${id}`, new URLSearchParams({ include: "mappings,categories" }));
    if (result.status < 200 || result.status >= 300) return upstreamError(result, "detail");
    const anime = normalizeKitsuAnime(result.payload.data, asArray(result.payload.included));
    if (!anime) return error(404, "KITSU_NOT_FOUND", "The requested anime was not found in Kitsu.");
    const resolvedIds = await resolveKitsuExternalIds(id, {
      anilistId: text(anime.anilistId),
      malId: text(anime.malId),
      anidbId: text(anime.anidbId),
    });
    return json({ success: true, data: { ...anime, ...resolvedIds } }, 200, 180);
  }

  if (route === "random") {
    return error(501, "KITSU_ENDPOINT_UNAVAILABLE", "Kitsu does not expose a verified public random-anime endpoint.");
  }

  return null;
}


/**
 * Internal metadata lookup used by content-provider adapters.
 * This deliberately reuses the same Kitsu-first + ARM-fallback path as
 * the public detail route, so playback never needs AniList GraphQL.
 */
export async function getKitsuAnimeForPlayback(kitsuId: string): Promise<Record<string, unknown> | null> {
  if (!/^\d+$/.test(kitsuId)) return null;
  const result = await requestKitsu(
    `anime/${encodeURIComponent(kitsuId)}`,
    new URLSearchParams({ include: "mappings,categories" }),
  );
  if (result.status < 200 || result.status >= 300) return null;

  const anime = normalizeKitsuAnime(result.payload.data, asArray(result.payload.included));
  if (!anime) return null;
  const ids = await resolveKitsuExternalIds(kitsuId, {
    anilistId: text(anime.anilistId),
    malId: text(anime.malId),
    anidbId: text(anime.anidbId),
  });
  return { ...anime, ...ids };
}
