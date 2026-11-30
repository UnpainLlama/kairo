import { createTmdbArtworkProvider, type ArtworkLookup } from "./tmdb";

type JsonRecord = Record<string, unknown>;

export interface AnimeScheduleEnv {
  ANIMESCHEDULE_API_TOKEN?: string;
  ANIMESCHEDULE_CATALOGUE_ENABLED?: string;
  TMDB_ACCESS_TOKEN?: string;
}

type CachedResponse = {
  payload: unknown;
  status: number;
  retryAfter?: string;
  expiresAt: number;
};

const API_BASE = "https://animeschedule.net/api/v3/";
const IMAGE_BASE = "https://img.animeschedule.net/production/assets/public/img/";
const REQUEST_TIMEOUT_MS = 12_000;
const MAX_PAGE = 500;
const PAGE_SIZE = 18;
const cache = new Map<string, CachedResponse>();
const artworkCache = new Map<string, { value: { posterUrl: string | null; bannerUrl: string | null } | null; expiresAt: number }>();
const pendingArtwork = new Map<string, Promise<{ posterUrl: string | null; bannerUrl: string | null } | null>>();

function record(value: unknown): JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as JsonRecord
    : {};
}

function string(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function number(value: unknown): number | undefined {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : undefined;
}

function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function json(body: unknown, status = 200, cacheSeconds = 0, extraHeaders?: HeadersInit): Response {
  const headers = new Headers(extraHeaders);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("Cache-Control", cacheSeconds > 0
    ? "public, max-age=" + cacheSeconds + ", s-maxage=" + cacheSeconds
    : "no-store");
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

function categoryNames(value: unknown): string[] {
  return array(value).map((item) => {
    if (typeof item === "string") return item.trim();
    return string(record(item).name) ?? "";
  }).filter(Boolean);
}

function imageUrl(value: unknown): string | undefined {
  const route = string(value);
  if (!route) return undefined;
  const normalized = route.replace(/^\/+/, "");
  if (normalized.includes("..") || normalized.includes("\\")
    || !/^[A-Za-z0-9/_-][A-Za-z0-9._/-]*$/.test(normalized)) return undefined;
  try {
    const url = new URL(normalized, IMAGE_BASE);
    return url.origin === "https://img.animeschedule.net" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

function externalId(value: unknown, site: "anilist" | "mal" | "anidb" | "kitsu"): string | undefined {
  const raw = string(value);
  if (!raw) return undefined;
  if (/^\d+$/.test(raw) && Number(raw) > 0) return raw;
  try {
    const url = new URL(raw.startsWith("http") ? raw : "https://" + raw);
    const hosts: Record<typeof site, string[]> = {
      anilist: ["anilist.co"],
      mal: ["myanimelist.net"],
      anidb: ["anidb.net"],
      kitsu: ["kitsu.io", "kitsu.app"],
    };
    if (!hosts[site].some((host) => url.hostname === host || url.hostname.endsWith("." + host))) return undefined;
    const patterns: Record<typeof site, RegExp> = {
      anilist: /\/anime\/(\d+)/i,
      mal: /\/anime\/(\d+)/i,
      anidb: /\/anime\/(\d+)/i,
      kitsu: /\/anime\/(\d+)/i,
    };
    const match = url.pathname.match(patterns[site]);
    return match?.[1] && Number(match[1]) > 0 ? match[1] : undefined;
  } catch {
    return undefined;
  }
}

function formatValue(value: unknown): string | undefined {
  const raw = categoryNames(value)[0] ?? string(value);
  if (!raw) return undefined;
  const normalized = raw.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
  const known: Record<string, string> = {
    tv: "TV", "tv_short": "TV_SHORT", movie: "MOVIE", ova: "OVA", ona: "ONA",
    special: "SPECIAL", music: "MUSIC",
  };
  return known[normalized] ?? normalized.toUpperCase();
}

function statusValue(value: unknown): string | undefined {
  const raw = string(value)?.toLowerCase();
  if (!raw) return undefined;
  if (raw === "ongoing" || raw === "airing" || raw === "releasing") return "RELEASING";
  if (raw === "finished" || raw === "complete" || raw === "completed") return "FINISHED";
  if (raw === "upcoming" || raw === "not yet released") return "NOT_YET_RELEASED";
  if (raw === "delayed") return "DELAYED";
  return raw.toUpperCase().replace(/[^A-Z0-9]+/g, "_");
}

function normalizeAnime(value: unknown): JsonRecord | null {
  const anime = record(value);
  const route = string(anime.route);
  const names = record(anime.names);
  const stats = record(anime.stats);
  const websites = record(anime.websites);
  const season = record(anime.season);
  const title = string(anime.title) ?? string(names.english) ?? string(names.romaji) ?? string(names.native);
  if (!route || !title || !/^[a-z0-9][a-z0-9-]{0,119}$/i.test(route)) return null;

  return {
    id: route,
    anilistId: externalId(websites.aniList, "anilist"),
    malId: externalId(websites.mal, "mal"),
    anidbId: externalId(websites.anidb, "anidb"),
    kitsuId: externalId(websites.kitsu, "kitsu"),
    mappingSource: "animeschedule",
    title: {
      english: string(names.english) ?? title,
      romaji: string(names.romaji),
      native: string(names.native),
      userPreferred: title,
    },
    romajiTitle: string(names.romaji),
    nativeTitle: string(names.native),
    coverImage: imageUrl(anime.imageVersionRoute),
    description: string(anime.description),
    format: formatValue(anime.mediaTypes),
    status: statusValue(anime.status),
    episodes: number(anime.episodes),
    duration: number(anime.lengthMin),
    averageScore: number(stats.averageScore),
    popularity: number(stats.trackedCount),
    genres: categoryNames(anime.genres),
    studios: categoryNames(anime.studios),
    season: string(season.season),
    seasonYear: number(season.year) ?? number(anime.year),
    year: number(anime.year) ?? number(season.year),
    siteUrl: "https://animeschedule.net/anime/" + encodeURIComponent(route),
  };
}

function unwrap(value: unknown): unknown {
  const root = record(value);
  if (root.data !== undefined) return root.data;
  return value;
}

function collectionRows(value: unknown): unknown[] {
  const root = unwrap(value);
  if (Array.isArray(root)) return root;
  const item = record(root);
  for (const key of ["anime", "results", "items", "entries", "timetable", "categories"]) {
    if (Array.isArray(item[key])) return item[key] as unknown[];
  }
  const data = item.data;
  return Array.isArray(data) ? data : [];
}

function collectionMeta(value: unknown): JsonRecord {
  const outer = record(value);
  const root = record(unwrap(value));
  return {
    ...record(outer.pagination),
    ...record(outer.meta),
    ...outer,
    ...record(root.pagination),
    ...record(root.meta),
    ...root,
  };
}

function validPage(value: string | null): number | null {
  if (value === null) return 1;
  if (!/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= MAX_PAGE ? parsed : null;
}

function slug(value: string): string {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function buildAnimeQuery(source: URLSearchParams): URLSearchParams | Response {
  const page = validPage(source.get("page"));
  if (page === null) return error(400, "INVALID_PAGINATION", "page must be between 1 and " + MAX_PAGE + ".");

  const query = new URLSearchParams({ page: String(page), st: "popularity" });
  const q = (source.get("q") ?? source.get("query") ?? "").trim();
  if (q) {
    if (q.length > 200) return error(400, "INVALID_QUERY", "Search query must be at most 200 characters.");
    query.set("q", q);
  }

  const sort = (source.get("sort") ?? "").toUpperCase();
  const sortValues: Record<string, string> = {
    POPULARITY_DESC: "popularity",
    TRENDING_DESC: "popularity",
    SCORE_DESC: "score",
    TITLE_ROMAJI: "alphabetic",
    TITLE_ENGLISH: "alphabetic",
    START_DATE: "releaseDate",
    START_DATE_DESC: "releaseDate",
  };
  if (sort) {
    if (!sortValues[sort]) return error(400, "INVALID_SORT", "The requested sort order is not supported.");
    query.set("st", sortValues[sort]!);
    if (sort === "START_DATE_DESC") query.set("reverse", "1");
  }

  const addMany = (target: string, values: string[]) => {
    for (const value of values) {
      const normalized = slug(value);
      if (normalized) query.append(target, normalized);
    }
  };
  addMany("genres", [...source.getAll("genre"), ...source.getAll("genres")]);
  addMany("studios", source.getAll("studio"));
  addMany("sources", source.getAll("source"));
  addMany("media-types", [...source.getAll("media-type"), ...source.getAll("media-types"), ...source.getAll("format")]);

  const yearValues = [...source.getAll("year"), ...source.getAll("years")];
  for (const year of yearValues) {
    if (!/^\d{4}$/.test(year) || Number(year) < 1900 || Number(year) > 2100) {
      return error(400, "INVALID_YEAR", "Year filters must be between 1900 and 2100.");
    }
    query.append("years", year);
  }

  const seasonValues = [...source.getAll("season"), ...source.getAll("seasons")];
  for (const season of seasonValues) {
    const normalized = season.toLowerCase();
    if (!["winter", "spring", "summer", "fall"].includes(normalized)) {
      return error(400, "INVALID_SEASON", "Season must be WINTER, SPRING, SUMMER or FALL.");
    }
    query.append("seasons", normalized);
  }

  const statusValues = [...source.getAll("status"), ...source.getAll("airing-statuses")];
  const statusMap: Record<string, string> = {
    RELEASING: "ongoing", ONGOING: "ongoing",
    FINISHED: "finished",
    NOT_YET_RELEASED: "upcoming", UPCOMING: "upcoming",
  };
  for (const status of statusValues) {
    const normalized = statusMap[status.toUpperCase()];
    if (!normalized) return error(400, "INVALID_STATUS", "Status must be ongoing, finished or upcoming.");
    query.append("airing-statuses", normalized);
  }

  const duration = source.get("duration");
  if (duration) {
    if (!/^\d{1,4}-\d{1,4}$/.test(duration)) return error(400, "INVALID_DURATION", "Duration must use the format min-max.");
    query.set("duration", duration);
  }
  const episodes = source.get("episodes");
  if (episodes) {
    if (!/^\d{1,5}-\d{1,5}$/.test(episodes)) return error(400, "INVALID_EPISODES", "Episodes must use the format min-max.");
    query.set("episodes", episodes);
  }

  const streams = source.getAll("stream");
  for (const stream of streams) {
    if (!/^[a-z0-9-]{1,60}$/i.test(stream)) return error(400, "INVALID_STREAM", "Streaming platform filter is invalid.");
    query.append("streams", stream.toLowerCase());
  }

  return query;
}

async function requestApi(
  path: string,
  query: URLSearchParams,
  token: string,
  ttlSeconds: number,
): Promise<{ status: number; payload?: unknown; retryAfter?: string }> {
  const url = new URL(path.replace(/^\/+/, ""), API_BASE);
  url.search = query.toString();
  const cacheKey = url.toString();
  const cached = cache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return { status: cached.status, payload: cached.payload, retryAfter: cached.retryAfter };
  }
  if (cached) cache.delete(cacheKey);

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: "Bearer " + token,
        "User-Agent": "KairoAnime/0.1 (+https://github.com/UnpainLlama/kairo)",
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const payload: unknown = await response.json().catch(() => null);
    const result = {
      status: response.status,
      payload,
      retryAfter: response.headers.get("Retry-After") ?? undefined,
    };
    if (response.ok && payload !== null && ttlSeconds > 0) {
      if (cache.size >= 100) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey) cache.delete(oldestKey);
      }
      cache.set(cacheKey, {
        payload,
        status: response.status,
        expiresAt: Date.now() + ttlSeconds * 1000,
      });
    }
    return result;
  } catch {
    return { status: 0 };
  }
}

function upstreamFailure(result: { status: number; retryAfter?: string }, context: string): Response {
  if (result.status === 404) return error(404, "ANIMESCHEDULE_NOT_FOUND", "The requested AnimeSchedule record was not found.");
  if (result.status === 429) return error(429, "ANIMESCHEDULE_RATE_LIMITED", "AnimeSchedule is temporarily rate-limiting requests. Please retry shortly.", result.retryAfter);
  if (result.status === 401 || result.status === 403) {
    return error(502, "ANIMESCHEDULE_AUTH_FAILED", "AnimeSchedule rejected the configured application token.");
  }
  return error(502, "ANIMESCHEDULE_UPSTREAM_ERROR", "AnimeSchedule could not complete the " + context + " request.");
}


function artworkLookup(anime: JsonRecord): ArtworkLookup | null {
  const names = record(anime.title);
  const title = string(names.english) ?? string(names.userPreferred) ?? string(anime.title);
  if (!title) return null;
  const format = string(anime.format)?.toLowerCase();
  return {
    title,
    alternateTitles: [string(names.romaji), string(names.native)].filter((value): value is string => Boolean(value)),
    year: number(anime.year) ?? number(anime.seasonYear) ?? null,
    format: format === "movie" ? "movie" : "series",
  };
}

async function tmdbFallback(
  anime: JsonRecord,
  env: AnimeScheduleEnv,
): Promise<{ posterUrl: string | null; bannerUrl: string | null } | null> {
  const token = env.TMDB_ACCESS_TOKEN?.trim();
  if (!token) return null;
  const route = string(anime.id);
  const lookup = artworkLookup(anime);
  if (!route || !lookup) return null;
  const cached = artworkCache.get(route);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  if (cached) artworkCache.delete(route);
  const pending = pendingArtwork.get(route);
  if (pending) return pending;

  const request = (async () => {
    try {
      const provider = createTmdbArtworkProvider(fetch, token);
      const result = await provider.lookup(lookup, AbortSignal.timeout(12_000));
      const value = result ? { posterUrl: result.posterUrl, bannerUrl: result.bannerUrl } : null;
      if (artworkCache.size >= 300) {
        const oldest = artworkCache.keys().next().value;
        if (oldest) artworkCache.delete(oldest);
      }
      artworkCache.set(route, { value, expiresAt: Date.now() + 6 * 60 * 60 * 1000 });
      return value;
    } catch {
      // A missing TMDB credential, low-confidence match or provider outage must not block AnimeSchedule.
      artworkCache.set(route, { value: null, expiresAt: Date.now() + 15 * 60 * 1000 });
      return null;
    }
  })();
  pendingArtwork.set(route, request);
  try {
    return await request;
  } finally {
    pendingArtwork.delete(route);
  }
}

async function withArtworkFallback(
  anime: JsonRecord,
  env: AnimeScheduleEnv,
  includeBanner = false,
): Promise<JsonRecord> {
  if (anime.coverImage && (!includeBanner || anime.bannerImage)) return anime;
  const fallback = await tmdbFallback(anime, env);
  if (!fallback) return anime;
  return {
    ...anime,
    coverImage: anime.coverImage ?? fallback.posterUrl ?? undefined,
    bannerImage: anime.bannerImage ?? fallback.bannerUrl ?? undefined,
  };
}

async function withArtworkFallbackBatch(items: JsonRecord[], env: AnimeScheduleEnv): Promise<JsonRecord[]> {
  const out = [...items];
  let cursor = 0;
  const worker = async () => {
    while (cursor < out.length) {
      const index = cursor++;
      const item = out[index]!;
      if (!item.coverImage) out[index] = await withArtworkFallback(item, env);
    }
  };
  await Promise.all(Array.from({ length: Math.min(3, items.length) }, () => worker()));
  return out;
}

export async function getAnimeScheduleAnimeByRoute(
  route: string,
  env: AnimeScheduleEnv,
): Promise<JsonRecord | null> {
  if (!/^[a-z0-9][a-z0-9-]{0,119}$/i.test(route)) return null;
  const token = env.ANIMESCHEDULE_API_TOKEN?.trim();
  if (!token || env.ANIMESCHEDULE_CATALOGUE_ENABLED !== "true") return null;
  const result = await requestApi("anime/" + encodeURIComponent(route), new URLSearchParams(), token, 300);
  if (result.status < 200 || result.status >= 300) return null;
  const detailRoot = record(unwrap(result.payload));
  const anime = normalizeAnime(detailRoot.anime ?? detailRoot.result ?? detailRoot);
  return anime ?? null;
}

function normalizeTimetableItem(value: unknown): JsonRecord {
  const item = record(value);
  return {
    id: string(item.route) ?? "",
    route: string(item.route) ?? "",
    title: string(item.title) ?? string(item.english) ?? string(item.romaji) ?? "Untitled anime",
    romaji: string(item.romaji),
    english: string(item.english),
    native: string(item.native),
    status: string(item.status),
    delayedText: string(item.delayedText),
    delayedFrom: string(item.delayedFrom),
    delayedUntil: string(item.delayedUntil),
    episodeDate: string(item.episodeDate),
    episodeNumber: number(item.episodeNumber),
    subtractedEpisodeNumber: number(item.subtractedEpisodeNumber),
    episodes: number(item.episodes),
    lengthMin: number(item.lengthMin),
    donghua: item.donghua === true,
    airType: string(item.airType),
    mediaTypes: categoryNames(item.mediaTypes),
    imageVersionRoute: string(item.imageVersionRoute),
    coverImage: imageUrl(item.imageVersionRoute),
    streams: array(item.streams),
    airingStatus: string(item.airingStatus),
  };
}

export async function handleAnimeScheduleRequest(
  request: Request,
  env: AnimeScheduleEnv,
): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/anime/animeschedule/")) return null;
  if (request.method !== "GET") return error(405, "METHOD_NOT_ALLOWED", "AnimeSchedule API routes only accept GET requests.");

  const route = url.pathname.slice("/api/anime/animeschedule/".length).replace(/\/+$/, "");
  const enabled = env.ANIMESCHEDULE_CATALOGUE_ENABLED === "true";
  if (route === "status") {
    return json({
      success: true,
      data: {
        enabled,
        configured: Boolean(env.ANIMESCHEDULE_API_TOKEN?.trim()),
        tmdbConfigured: Boolean(env.TMDB_ACCESS_TOKEN?.trim()),
      },
    });
  }
  if (!enabled) return error(503, "ANIMESCHEDULE_DISABLED", "AnimeSchedule integration is installed but disabled pending usage-permission review.");
  const token = env.ANIMESCHEDULE_API_TOKEN?.trim();
  if (!token) return error(503, "ANIMESCHEDULE_NOT_CONFIGURED", "AnimeSchedule API credentials are not configured on this Worker.");

  if (route === "catalogue" || route === "search") {
    const query = buildAnimeQuery(url.searchParams);
    if (query instanceof Response) return query;
    const result = await requestApi("anime", query, token, 60);
    if (result.status < 200 || result.status >= 300) return upstreamFailure(result, "catalogue");
    const rows = collectionRows(result.payload);
    const items = await withArtworkFallbackBatch(rows.map(normalizeAnime).filter((item): item is JsonRecord => item !== null), env);
    const meta = collectionMeta(result.payload);
    const page = number(meta.page) ?? (Number(query.get("page")) || 1);
    const total = number(meta.total) ?? number(meta.count) ?? number(meta.amount) ?? number(meta.totalCount);
    const hasNextPage = typeof meta.hasNextPage === "boolean"
      ? meta.hasNextPage
      : typeof meta.hasNext === "boolean"
        ? meta.hasNext
        : total !== undefined ? page * PAGE_SIZE < total : rows.length === PAGE_SIZE;
    return json({
      success: true,
      data: { page, perPage: PAGE_SIZE, total, hasNextPage, results: items },
    }, 200, 60);
  }

  const detailMatch = route.match(/^(?:detail|anime)\/([a-z0-9][a-z0-9-]{0,119})$/i);
  if (detailMatch) {
    const slugValue = detailMatch[1]!;
    const result = await requestApi("anime/" + encodeURIComponent(slugValue), new URLSearchParams(), token, 300);
    if (result.status < 200 || result.status >= 300) return upstreamFailure(result, "detail");
    const anime = await getAnimeScheduleAnimeByRoute(slugValue, env);
    if (!anime) return error(502, "ANIMESCHEDULE_INVALID_RESPONSE", "AnimeSchedule returned an invalid anime record.");
    return json({ success: true, data: await withArtworkFallback(anime, env, true) }, 200, 300);
  }

  if (route === "timetable" || route.startsWith("timetables/")) {
    const airTypeFromPath = route.startsWith("timetables/") ? route.slice("timetables/".length) : "";
    const airType = (airTypeFromPath || url.searchParams.get("airType") || "all").toLowerCase();
    if (!["raw", "sub", "dub", "all"].includes(airType)) {
      return error(400, "INVALID_AIR_TYPE", "Air type must be raw, sub, dub or all.");
    }
    const query = new URLSearchParams();
    const year = url.searchParams.get("year");
    const week = url.searchParams.get("week");
    if ((year === null) !== (week === null)) return error(400, "INVALID_WEEK", "year and week must be supplied together.");
    if (year !== null && week !== null) {
      if (!/^\d{4}$/.test(year) || Number(year) < 1900 || Number(year) > 2100
        || !/^\d{1,2}$/.test(week) || Number(week) < 1 || Number(week) > 53) {
        return error(400, "INVALID_WEEK", "year must be 1900-2100 and week must be 1-53.");
      }
      query.set("year", year);
      query.set("week", week);
    }
    const timezone = url.searchParams.get("tz") ?? "Africa/Johannesburg";
    try {
      new Intl.DateTimeFormat("en", { timeZone: timezone });
    } catch {
      return error(400, "INVALID_TIMEZONE", "tz must be a valid IANA timezone.");
    }
    query.set("tz", timezone);
    const result = await requestApi("timetables/" + airType, query, token, 30);
    if (result.status < 200 || result.status >= 300) return upstreamFailure(result, "timetable");
    const events = collectionRows(result.payload).map(normalizeTimetableItem);
    return json({ success: true, data: { airType, timezone, events } }, 200, 30);
  }

  const categoryMatch = route.match(/^categories\/(genres|studios|sources|media-types)$/);
  if (categoryMatch) {
    const categoryType = categoryMatch[1]!;
    const query = new URLSearchParams();
    const q = (url.searchParams.get("q") ?? "").trim();
    if (q) {
      if (q.length > 200) return error(400, "INVALID_QUERY", "Category query must be at most 200 characters.");
      query.set("q", q);
    }
    const result = await requestApi("categories/" + categoryType, query, token, 300);
    if (result.status < 200 || result.status >= 300) return upstreamFailure(result, "category");
    const root = unwrap(result.payload);
    const categories = collectionRows(root).map((item) => {
      const entry = record(item);
      return string(entry.name) ?? string(entry.title);
    }).filter((item): item is string => Boolean(item));
    return json({ success: true, data: { categories } }, 200, 300);
  }

  return error(404, "ANIMESCHEDULE_ROUTE_NOT_FOUND", "This AnimeSchedule adapter route does not exist.");
}
