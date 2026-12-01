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
const COUNTRY_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const countryCache = new Map<string, { value: string | null; expiresAt: number }>();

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
    bannerImage: imageUrl(anime.bannerImage),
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
    countryOfOrigin: string(anime.countryOfOrigin)?.toUpperCase(),
    donghua: anime.donghua === true,
  };
}

function animeCountryKey(anime: JsonRecord): string | null {
  const aniListId = string(anime.anilistId);
  if (aniListId && /^\d+$/.test(aniListId)) return "anilist:" + aniListId;
  const malId = string(anime.malId);
  if (malId && /^\d+$/.test(malId)) return "mal:" + malId;
  return null;
}

async function lookupAniListCountries(items: JsonRecord[]): Promise<Map<string, string | null>> {
  const requested = new Set<string>();
  const aniListIds = new Set<string>();
  const malIds = new Set<string>();

  for (const item of items) {
    const aniListId = string(item.anilistId);
    const malId = string(item.malId);
    if (aniListId && /^\d+$/.test(aniListId)) {
      const key = "anilist:" + aniListId;
      const cached = countryCache.get(key);
      if (!cached || cached.expiresAt <= Date.now()) {
        requested.add(key);
        aniListIds.add(aniListId);
      }
    }
    if (malId && /^\d+$/.test(malId)) {
      const key = "mal:" + malId;
      const cached = countryCache.get(key);
      if (!cached || cached.expiresAt <= Date.now()) {
        requested.add(key);
        malIds.add(malId);
      }
    }
  }

  if (requested.size) {
    const fields: string[] = [];
    const aliases: string[] = [];
    const aniListGroups = [...aniListIds].reduce<string[][]>((groups, id) => {
      if (!groups.length || groups[groups.length - 1]!.length >= 40) groups.push([]);
      groups[groups.length - 1]!.push(id);
      return groups;
    }, []);
    const malGroups = [...malIds].reduce<string[][]>((groups, id) => {
      if (!groups.length || groups[groups.length - 1]!.length >= 40) groups.push([]);
      groups[groups.length - 1]!.push(id);
      return groups;
    }, []);
    aniListGroups.forEach((group, index) => {
      const alias = index === 0 ? "byAniList" : "byAniList" + index;
      aliases.push(alias);
      fields.push(alias + ": Page(perPage: 50) { media(id_in: [" + group.join(",") + "], type: ANIME) { id idMal countryOfOrigin } }");
    });
    malGroups.forEach((group, index) => {
      const alias = index === 0 ? "byMal" : "byMal" + index;
      aliases.push(alias);
      fields.push(alias + ": Page(perPage: 50) { media(idMal_in: [" + group.join(",") + "], type: ANIME) { id idMal countryOfOrigin } }");
    });
    try {
      const response = await fetch("https://graphql.anilist.co", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ query: "query { " + fields.join(" ") + " }" }),
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      const payload: unknown = await response.json().catch(() => null);
      const root = record(payload);
      if (!response.ok || Array.isArray(root.errors) || !root.data) {
        throw new Error("AniList country lookup failed.");
      }
      const data = record(root.data);
      for (const alias of aliases) {
        const page = record(data[alias]);
        for (const row of array(page.media)) {
          const media = record(row);
          const country = string(media.countryOfOrigin)?.toUpperCase() ?? null;
          const aniListId = number(media.id);
          const malId = number(media.idMal);
          const expiresAt = Date.now() + COUNTRY_CACHE_TTL_MS;
          if (aniListId) countryCache.set("anilist:" + aniListId, { value: country, expiresAt });
          if (malId) countryCache.set("mal:" + malId, { value: country, expiresAt });
        }
      }
      // Cache unresolved external IDs briefly so missing crosswalks do not trigger a request on every render.
      for (const key of requested) {
        if (!countryCache.has(key)) countryCache.set(key, { value: null, expiresAt: Date.now() + 30 * 60 * 1000 });
      }
    } catch {
      // Avoid hammering AniList during a temporary outage. Missing country remains
      // non-blocking for the catalogue until this short negative cache expires.
      for (const key of requested) {
        countryCache.set(key, { value: null, expiresAt: Date.now() + 5 * 60 * 1000 });
      }
      throw new Error("AniList could not verify anime country of origin.");
    }
  }

  const results = new Map<string, string | null>();
  for (const item of items) {
    const key = animeCountryKey(item);
    if (!key) continue;
    const cached = countryCache.get(key);
    results.set(key, cached && cached.expiresAt > Date.now() ? cached.value : null);
  }
  return results;
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  callback: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const worker = async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await callback(items[index]!);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return results;
}

async function filterJapaneseAnime(
  items: JsonRecord[],
  env: AnimeScheduleEnv,
  resolveMissingIdentity = true,
): Promise<JsonRecord[]> {
  let candidates = items.filter((item) => item.donghua !== true);
  if (!candidates.length) return [];

  if (resolveMissingIdentity) {
    candidates = await mapWithConcurrency(candidates, 3, async (item) => {
      if (animeCountryKey(item) || item.countryOfOrigin) return item;
      const route = string(item.route) ?? string(item.id);
      if (!route || !/^[a-z0-9][a-z0-9-]{0,119}$/i.test(route)) return item;
      const detail = await fetchAnimeScheduleAnimeByRoute(route, env);
      if (!detail) return item;
      return {
        ...detail,
        ...item,
        anilistId: detail.anilistId,
        malId: detail.malId,
        countryOfOrigin: detail.countryOfOrigin,
        coverImage: item.coverImage ?? detail.coverImage,
        bannerImage: item.bannerImage ?? detail.bannerImage,
        year: item.year ?? detail.year,
        format: item.format ?? detail.format,
        averageScore: item.averageScore ?? detail.averageScore,
        popularity: item.popularity ?? detail.popularity,
        mediaTypes: Array.isArray(item.mediaTypes) && item.mediaTypes.length > 0 ? item.mediaTypes : detail.mediaTypes,
      };
    });
  }

  // AnimeSchedule does not consistently include origin country. AniList is an
  // optional cross-check: known non-Japanese titles are removed, but missing
  // country data or an upstream outage never blocks catalogue/feed delivery.
  const needsLookup = candidates.filter((item) => !string(item.countryOfOrigin) && animeCountryKey(item));
  let countries = new Map<string, string | null>();
  try {
    countries = await lookupAniListCountries(needsLookup);
  } catch {
    countries = new Map();
  }

  return candidates.flatMap((item) => {
    if (item.donghua === true) return [];
    const direct = string(item.countryOfOrigin)?.toUpperCase();
    if (direct && direct !== "JP") return [];
    const key = animeCountryKey(item);
    const resolvedCountry = direct ?? (key ? countries.get(key) ?? undefined : undefined);
    if (resolvedCountry && resolvedCountry !== "JP") return [];
    return [{
      ...item,
      ...(resolvedCountry === "JP" ? { countryOfOrigin: "JP" } : {}),
      donghua: false,
    }];
  });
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

async function withTmdbHeroArtwork(anime: JsonRecord, env: AnimeScheduleEnv): Promise<JsonRecord> {
  const fallback = await tmdbFallback(anime, env);
  // Never reuse AnimeSchedule's banner for the homepage hero.
  return { ...anime, bannerImage: fallback?.bannerUrl ?? null, heroArtworkProvider: "tmdb" };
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

async function fetchAnimeScheduleAnimeByRoute(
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

export async function getAnimeScheduleAnimeByRoute(
  route: string,
  env: AnimeScheduleEnv,
): Promise<JsonRecord | null> {
  const anime = await fetchAnimeScheduleAnimeByRoute(route, env);
  if (!anime) return null;
  try {
    const japanese = await filterJapaneseAnime([anime], env, false);
    return japanese[0] ?? null;
  } catch {
    return null;
  }
}

function isoWeek(date: Date): { year: number; week: number } {
  const thursday = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const weekday = thursday.getUTCDay() || 7;
  thursday.setUTCDate(thursday.getUTCDate() + 4 - weekday);
  const year = thursday.getUTCFullYear();
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const week = Math.ceil((((thursday.getTime() - yearStart.getTime()) / 86_400_000) + 1) / 7);
  return { year, week };
}

function recentIsoWeeks(count: number): Array<{ year: number; week: number }> {
  const monday = new Date();
  monday.setUTCHours(0, 0, 0, 0);
  const weekday = monday.getUTCDay() || 7;
  monday.setUTCDate(monday.getUTCDate() - weekday + 1);
  return Array.from({ length: count }, (_, index) => {
    const date = new Date(monday);
    date.setUTCDate(monday.getUTCDate() - index * 7);
    return isoWeek(date);
  });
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
    year: number(item.year) ?? number(record(item.season).year),
    averageScore: number(item.averageScore) ?? number(record(item.stats).averageScore),
    donghua: item.donghua === true,
    airType: string(item.airType),
    format: formatValue(item.mediaTypes),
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
        countryOfOriginProvider: "animeschedule+anilist-optional",
        countryOfOriginPolicy: "exclude-known-non-jp-and-explicit-donghua",
        latestEpisodesProvider: "animeschedule-sub-dub-timetables",
        heroArtworkProvider: "tmdb",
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
    const normalized = rows.map(normalizeAnime).filter((item): item is JsonRecord => item !== null);
    const visible = await filterJapaneseAnime(normalized, env);
    const items = await withArtworkFallbackBatch(visible, env);
    const meta = collectionMeta(result.payload);
    const page = number(meta.page) ?? (Number(query.get("page")) || 1);
    const total = number(meta.total) ?? number(meta.count) ?? number(meta.amount) ?? number(meta.totalCount);
    const hasNextPage = typeof meta.hasNextPage === "boolean"
      ? meta.hasNextPage
      : typeof meta.hasNext === "boolean"
        ? meta.hasNext
        : total !== undefined ? page * PAGE_SIZE < total : rows.length === PAGE_SIZE;
    // AnimeSchedule's total includes entries excluded by the best-effort origin filter, so omit the raw count.
    return json({
      success: true,
      data: { page, perPage: PAGE_SIZE, hasNextPage, results: items },
    }, 200, 60);
  }

  if (route === "latest-episodes") {
    const airType = (url.searchParams.get("airType") ?? "sub").toLowerCase();
    if (!["sub", "dub"].includes(airType)) {
      return error(400, "INVALID_AIR_TYPE", "Latest episode feed airType must be sub or dub.");
    }
    const rawLimit = url.searchParams.get("limit");
    const limit = rawLimit === null ? 12 : Number(rawLimit);
    if (!Number.isInteger(limit) || limit < 1 || limit > 24) {
      return error(400, "INVALID_LIMIT", "limit must be between 1 and 24.");
    }
    const page = validPage(url.searchParams.get("page"));
    if (page === null) return error(400, "INVALID_PAGINATION", "page must be between 1 and " + MAX_PAGE + ".");
    const timezone = url.searchParams.get("tz") ?? "Africa/Johannesburg";
    try {
      new Intl.DateTimeFormat("en", { timeZone: timezone });
    } catch {
      return error(400, "INVALID_TIMEZONE", "tz must be a valid IANA timezone.");
    }

    const weeks = recentIsoWeeks(3);
    const results = await Promise.all(weeks.map(({ year, week }) => {
      const query = new URLSearchParams({ year: String(year), week: String(week), tz: timezone });
      return requestApi("timetables/" + airType, query, token, 30);
    }));
    const failed = results.find((result) => result.status < 200 || result.status >= 300);
    if (failed) return upstreamFailure(failed, "latest episode feed");

    const now = Date.now();
    const cutoff = now - 21 * 24 * 60 * 60 * 1000;
    const seen = new Set<string>();
    const episodes = results.flatMap((result) => collectionRows(result.payload).map(normalizeTimetableItem))
      .filter((item) => {
        const date = string(item.episodeDate);
        const timestamp = date ? new Date(date).getTime() : NaN;
        const route = string(item.route);
        const episodeNumber = number(item.episodeNumber);
        if (!route || !episodeNumber || item.airingStatus !== "aired" || !Number.isFinite(timestamp)
          || timestamp > now || timestamp < cutoff || item.donghua === true) return false;
        const key = route + ":" + episodeNumber + ":" + airType;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((left, right) => new Date(string(right.episodeDate) ?? 0).getTime() - new Date(string(left.episodeDate) ?? 0).getTime())
      .slice(0, Math.min(240, Math.max(120, limit * 10)));

    // Resolve origin once per title, rather than once per episode.
    const seriesByRoute = new Map<string, JsonRecord>();
    for (const episode of episodes) {
      const route = string(episode.route);
      if (route && !seriesByRoute.has(route)) seriesByRoute.set(route, episode);
    }
    const allowedSeries = await filterJapaneseAnime([...seriesByRoute.values()], env);
    const allowedByRoute = new Map(allowedSeries.map((anime) => [string(anime.route) ?? string(anime.id) ?? "", anime]));
    const visibleEpisodes = episodes.flatMap((episode) => {
      const route = string(episode.route) ?? "";
      const series = allowedByRoute.get(route);
      if (!series) return [];
      return [{
        ...series,
        ...episode,
        countryOfOrigin: series.countryOfOrigin,
        donghua: false,
        year: episode.year ?? series.year ?? series.seasonYear,
        format: episode.format ?? series.format,
        averageScore: episode.averageScore ?? series.averageScore,
        coverImage: episode.coverImage ?? series.coverImage,
      }];
    });

    const total = visibleEpisodes.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const offset = (page - 1) * limit;
    const pageItems = visibleEpisodes.slice(offset, offset + limit);
    const withArtwork = await withArtworkFallbackBatch(pageItems, env);
    return json({
      success: true,
      data: {
        airType,
        timezone,
        page,
        perPage: limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        episodes: withArtwork,
      },
    }, 200, 30);
  }

  const heroMatch = route.match(/^hero\/([a-z0-9][a-z0-9-]{0,119})$/i);
  if (heroMatch) {
    const slugValue = heroMatch[1]!;
    const title = (url.searchParams.get("title") ?? "").trim();
    if (!title || title.length > 200) {
      return error(400, "INVALID_HERO_TITLE", "A valid catalogue title is required for the TMDB hero artwork lookup.");
    }
    const rawYear = url.searchParams.get("year");
    const year = rawYear && /^\d{4}$/.test(rawYear) && Number(rawYear) >= 1900 && Number(rawYear) <= 2100
      ? Number(rawYear)
      : undefined;
    const anime: JsonRecord = {
      id: slugValue,
      route: slugValue,
      title: {
        english: title,
        userPreferred: title,
        romaji: string(url.searchParams.get("romaji")),
        native: string(url.searchParams.get("native")),
      },
      year,
      format: formatValue(url.searchParams.get("format")) ?? "TV",
    };
    // The homepage already selected this title from its filtered catalogue payload.
    // Only artwork is resolved here; no second AnimeSchedule detail lookup is needed.
    const hero = await withTmdbHeroArtwork(anime, env);
    return json({ success: true, data: hero }, 200, 300);
  }

  const detailMatch = route.match(/^(?:detail|anime)\/([a-z0-9][a-z0-9-]{0,119})$/i);
  if (detailMatch) {
    const slugValue = detailMatch[1]!;
    const result = await requestApi("anime/" + encodeURIComponent(slugValue), new URLSearchParams(), token, 300);
    if (result.status < 200 || result.status >= 300) return upstreamFailure(result, "detail");
    const anime = await fetchAnimeScheduleAnimeByRoute(slugValue, env);
    if (!anime) return error(502, "ANIMESCHEDULE_INVALID_RESPONSE", "AnimeSchedule returned an invalid anime record.");
    const visible = await filterJapaneseAnime([anime], env, false);
    if (!visible.length) return error(404, "ANIMESCHEDULE_NOT_JAPANESE", "This title is marked as originating outside Japan or as donghua.");
    return json({ success: true, data: await withArtworkFallback(visible[0]!, env, true) }, 200, 300);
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
    const normalized = collectionRows(result.payload).map(normalizeTimetableItem);
    const events = await filterJapaneseAnime(normalized, env);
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
