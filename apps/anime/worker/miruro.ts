type JsonRecord = Record<string, unknown>;

export interface MiruroService {
  fetch(request: Request): Promise<Response>;
}

export interface MiruroEnv {
  MIRURO_API?: MiruroService;
}

type ApiResult = {
  status: number;
  body: JsonRecord;
  cacheSeconds: number;
};

const MAX_PAGE = 500;
const MAX_PER_PAGE = 50;
const SEASONS = new Set(["WINTER", "SPRING", "SUMMER", "FALL"]);
const FORMATS = new Set(["TV", "TV_SHORT", "MOVIE", "SPECIAL", "OVA", "ONA", "MUSIC"]);
const STATUSES = new Set(["RELEASING", "FINISHED", "NOT_YET_RELEASED", "CANCELLED"]);
const SORTS = new Set([
  "POPULARITY_DESC", "SCORE_DESC", "TRENDING_DESC", "START_DATE_DESC",
  "START_DATE", "TITLE_ROMAJI", "TITLE_ENGLISH", "EPISODES_DESC",
]);

function json(body: JsonRecord, status = 200, cacheSeconds = 0): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": cacheSeconds > 0 ? `public, max-age=${cacheSeconds}, s-maxage=${cacheSeconds}` : "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    },
  });
}

function error(status: number, code: string, message: string): Response {
  return json({ success: false, error: { code, message } }, status);
}

function positiveInt(value: string | null, fallback: number, max: number): number | null {
  if (value === null || value === "") return fallback;
  if (!/^\d+$/.test(value)) return null;
  const number = Number(value);
  if (!Number.isSafeInteger(number) || number < 1 || number > max) return null;
  return number;
}

function safeToken(value: string, max = 80): boolean {
  return value.length > 0 && value.length <= max && /^[\p{L}\p{N}._ -]+$/u.test(value);
}

function setIfPresent(target: URLSearchParams, source: URLSearchParams, key: string, outputKey = key): void {
  const value = source.get(key);
  if (value !== null && value !== "") target.set(outputKey, value);
}

function pageParams(source: URLSearchParams): URLSearchParams | Response {
  const page = positiveInt(source.get("page"), 1, MAX_PAGE);
  const perPage = positiveInt(source.get("per_page"), 20, MAX_PER_PAGE);
  if (page === null || perPage === null) {
    return error(400, "INVALID_PAGINATION", `page must be 1-${MAX_PAGE} and per_page must be 1-${MAX_PER_PAGE}.`);
  }
  return new URLSearchParams({ page: String(page), per_page: String(perPage) });
}

async function requestMiruro(
  env: MiruroEnv,
  endpoint: string,
  query?: URLSearchParams,
  cacheSeconds = 120,
  timeoutMs = 12_000,
): Promise<ApiResult> {
  if (!env.MIRURO_API) {
    return {
      status: 503,
      body: { success: false, error: { code: "MIRURO_SERVICE_UNBOUND", message: "The Miruro Cloudflare Worker service binding is not configured." } },
      cacheSeconds: 0,
    };
  }

  const url = new URL(endpoint.replace(/^\/+/, ""), "https://miruro-api.internal/api/");
  if (query) url.search = query.toString();

  try {
    const response = await env.MIRURO_API.fetch(new Request(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    }));
    const payload = await response.json().catch(() => null) as unknown;
    if (!response.ok || !isRecord(payload) || payload.success === false) {
      return {
        status: 502,
        body: {
          success: false,
          error: {
            code: "MIRURO_UPSTREAM_ERROR",
            message: "The Miruro API Worker could not complete this request.",
            upstreamStatus: response.status,
            upstreamContentType: response.headers.get("content-type") ?? "unknown",
            upstreamMessage: safeUpstreamMessage(payload),
          },
        },
        cacheSeconds: 0,
      };
    }

    const data = Object.prototype.hasOwnProperty.call(payload, "results")
      ? payload.results
      : Object.prototype.hasOwnProperty.call(payload, "data")
        ? payload.data
        : payload;

    return { status: 200, body: { success: true, data }, cacheSeconds };
  } catch {
    return {
      status: 502,
      body: { success: false, error: { code: "MIRURO_WORKER_UNAVAILABLE", message: "The Miruro API Worker is temporarily unavailable." } },
      cacheSeconds: 0,
    };
  }
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function safeUpstreamMessage(payload: unknown): string | undefined {
  if (!isRecord(payload) || typeof payload.message !== "string") return undefined;
  const message = payload.message
    .replace(/https?:\/\/\S+/gi, "[url]")
    .replace(/(?:token|secret|api[_ -]?key)\s*[=:]\s*\S+/gi, "[redacted]")
    .replace(/[\r\n\t]+/g, " ")
    .trim()
    .slice(0, 180);
  return message || undefined;
}
function simpleEndpoint(path: string, query: URLSearchParams, cacheSeconds = 120): { endpoint: string; query: URLSearchParams; cacheSeconds: number } {
  return { endpoint: path, query, cacheSeconds };
}

export async function handleMiruroRequest(request: Request, env: MiruroEnv): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/anime/")) return null;
  if (request.method !== "GET") return error(405, "METHOD_NOT_ALLOWED", "Anime API endpoints only accept GET requests.");

  const route = url.pathname.slice("/api/anime/".length).replace(/\/+$/, "");
  const source = url.searchParams;
  let target: { endpoint: string; query?: URLSearchParams; cacheSeconds: number } | null = null;

  // Keep Miruro playback diagnostics separate from AnimeParadise's legacy numeric episode routes.
  const miruroEpisodeMatch = route.match(/^miruro\/episodes\/(\d+)$/);
  if (route === "miruro/providers") {
    target = simpleEndpoint("providers", new URLSearchParams(), 600);
  } else if (route === "miruro/health") {
    target = simpleEndpoint("health", new URLSearchParams(), 30);
  } else if (miruroEpisodeMatch) {
    target = simpleEndpoint(`episodes/${miruroEpisodeMatch[1]}`, new URLSearchParams(), 15);
  } else if (route === "miruro/stream") {
    const provider = source.get("provider") ?? "";
    const id = source.get("miruroId") ?? "";
    const category = source.get("category") ?? "sub";
    const slug = source.get("slug") ?? "";
    if (!/^[a-z0-9_-]{1,32}$/i.test(provider)
      || !/^\d+$/.test(id)
      || !/^[a-z][a-z0-9_-]{0,15}$/i.test(category)
      || !/^[a-z0-9._-]{1,100}$/i.test(slug)) {
      return error(400, "INVALID_MIRURO_STREAM_REQUEST", "Provider, AnimeSchedule-sourced Miruro ID, category or episode slug is invalid.");
    }
    // The upstream MiruroAPI contract calls its required numeric mapping anilistId.
    // KAIRO accepts miruroId sourced from AnimeSchedule and translates only at this boundary.
    target = simpleEndpoint("stream", new URLSearchParams({ provider, anilistId: id, category, slug }), 0);
  }

  if (target) {
    const timeoutMs = target.endpoint === "stream" || target.endpoint.startsWith("episodes/")
      ? 45_000
      : 12_000;
    const result = await requestMiruro(env, target.endpoint, target.query, target.cacheSeconds, timeoutMs);
    return json(result.body, result.status, result.cacheSeconds);
  }

  if (route === "home") {
    const results = await Promise.all([
      requestMiruro(env, "trending", new URLSearchParams({ page: "1", per_page: "20" }), 120),
      requestMiruro(env, "popular", new URLSearchParams({ page: "1", per_page: "20" }), 300),
    ]);
    const available = results.filter((item) => item.status === 200);
    if (available.length === 0) return error(502, "MIRURO_UNAVAILABLE", "Anime discovery is temporarily unavailable.");
    return json({
      success: true,
      data: {
        spotlight: null,
        trending: results[0].status === 200 ? results[0].body.data : null,
        popular: results[1].status === 200 ? results[1].body.data : null,
      },
      meta: { partial: available.length !== results.length },
    }, 200, 90);
  }

  if (route === "search" || route === "suggestions") {
    const query = (source.get("query") ?? "").trim();
    if (query.length < 2 || query.length > 100) return error(400, "INVALID_QUERY", "Search query must contain between 2 and 100 characters.");
    if (route === "suggestions") {
      target = simpleEndpoint("suggestions", new URLSearchParams({ query }), 30);
    } else {
      const pagination = pageParams(source);
      if (pagination instanceof Response) return pagination;
      pagination.set("query", query);
      target = simpleEndpoint("search", pagination, 60);
    }
  } else if (route === "browse" || route.startsWith("browse/")) {
    const category = route === "browse" ? "" : route.slice("browse/".length);
    if (category && !new Set(["trending", "popular", "top", "upcoming", "recent"]).has(category)) {
      return error(404, "UNKNOWN_BROWSE_CATEGORY", "This anime collection does not exist.");
    }
    const pagination = pageParams(source);
    if (pagination instanceof Response) return pagination;

    const filterKeys = ["genre", "tag", "year", "season", "format", "status", "sort"] as const;
    const hasFilters = filterKeys.some((key) => source.has(key));
    if (category) {
      target = simpleEndpoint(category, pagination, category === "popular" || category === "top" ? 300 : 120);
    } else if (hasFilters) {
      const genre = source.get("genre");
      const tag = source.get("tag");
      const season = source.get("season")?.toUpperCase();
      const format = source.get("format")?.toUpperCase();
      const status = source.get("status")?.toUpperCase();
      const sort = source.get("sort")?.toUpperCase();
      const year = source.get("year");
      if (genre && !safeToken(genre)) return error(400, "INVALID_GENRE", "Genre contains unsupported characters.");
      if (tag && !safeToken(tag)) return error(400, "INVALID_TAG", "Tag contains unsupported characters.");
      if (season && !SEASONS.has(season)) return error(400, "INVALID_SEASON", "Season must be WINTER, SPRING, SUMMER or FALL.");
      if (format && !FORMATS.has(format)) return error(400, "INVALID_FORMAT", "Anime format is invalid.");
      if (status && !STATUSES.has(status)) return error(400, "INVALID_STATUS", "Anime status is invalid.");
      if (sort && !SORTS.has(sort)) return error(400, "INVALID_SORT", "Sort order is invalid.");
      if (year && (!/^\d{4}$/.test(year) || Number(year) < 1940 || Number(year) > 2100)) return error(400, "INVALID_YEAR", "Year must be between 1940 and 2100.");

      for (const key of ["genre", "tag", "year"] as const) setIfPresent(pagination, source, key);
      if (season) pagination.set("season", season);
      if (format) pagination.set("format", format);
      if (status) pagination.set("status", status);
      if (sort) pagination.set("sort", sort);
      target = simpleEndpoint("filter", pagination, 120);
    } else {
      target = simpleEndpoint("trending", pagination, 120);
    }
  } else if (route === "seasonal") {
    const year = source.get("year") ?? String(new Date().getUTCFullYear());
    const season = (source.get("season") ?? "WINTER").toLowerCase();
    if (!/^\d{4}$/.test(year) || Number(year) < 1940 || Number(year) > 2100) return error(400, "INVALID_YEAR", "Year must be between 1940 and 2100.");
    if (!SEASONS.has(season.toUpperCase())) return error(400, "INVALID_SEASON", "Season must be WINTER, SPRING, SUMMER or FALL.");
    const pagination = pageParams(source);
    if (pagination instanceof Response) return pagination;
    target = simpleEndpoint(`season/${year}/${season.toUpperCase()}`, pagination, 300);
  } else if (route === "genres" || route === "tags") {
    target = simpleEndpoint(route, new URLSearchParams(), 3600);
  } else if (route === "schedule" || route === "calendar" || route === "stats" || route === "stats/genre") {
    return error(501, "MIRURO_WORKER_ENDPOINT_UNAVAILABLE", "This endpoint is not included in upstream Miruro Worker v2.3.2.");
  } else if (route === "random") {
    target = simpleEndpoint("random", new URLSearchParams(), 30);
  } else if (route === "providers") {
    target = simpleEndpoint("providers", new URLSearchParams(), 600);
  } else if (route === "download" || route === "sources") {
    return error(501, "MIRURO_WORKER_ENDPOINT_UNAVAILABLE", "This endpoint is not included in upstream Miruro Worker v2.3.2.");
  } else if (route === "stream") {
    const provider = source.get("provider") ?? "";
    const id = source.get("miruroId") ?? "";
    const category = source.get("category") ?? "sub";
    const slug = source.get("slug") ?? "";
    if (!/^[a-z0-9_-]{1,32}$/i.test(provider) || !/^\d+$/.test(id) || !["sub", "dub"].includes(category) || !/^[a-z0-9._-]{1,100}$/i.test(slug)) {
      return error(400, "INVALID_STREAM_REQUEST", "Provider, AnimeSchedule-sourced Miruro ID, category or episode identifier is invalid.");
    }
    // Translate AnimeSchedule-mapped Miruro ID to the field required by upstream MiruroAPI.
    target = simpleEndpoint("stream", new URLSearchParams({ provider, anilistId: id, category, slug }), 0);
  } else if (route === "characters" || route === "staff/search" || route.startsWith("character/") || route.startsWith("staff/") || route.startsWith("compare/")) {
    return error(501, "MIRURO_WORKER_ENDPOINT_UNAVAILABLE", "This endpoint is not included in upstream Miruro Worker v2.3.2.");
  } else {
    const detailMatch = route.match(/^detail\/(\d+)(?:\/(characters|relations|recommendations))?$/);
    const characterMatch = route.match(/^character\/(\d+)$/);
    const staffMatch = route.match(/^staff\/(\d+)$/);
    const compareMatch = route.match(/^compare\/(\d+)\/(\d+)$/);
    const episodesMatch = route.match(/^episodes\/(\d+)$/);
    const embedMatch = route.match(/^embed\/(\d+)\/(\d+)(?:\/([a-z0-9_-]+))?$/i);

    if (detailMatch) {
      const [, id, subroute] = detailMatch;
      if (subroute) return error(501, "MIRURO_WORKER_ENDPOINT_UNAVAILABLE", "Relations, characters and recommendations are not included in upstream Miruro Worker v2.3.2.");
      target = simpleEndpoint(`info/${id}`, new URLSearchParams(), 180);
    } else if (characterMatch || staffMatch || compareMatch) {
      return error(501, "MIRURO_WORKER_ENDPOINT_UNAVAILABLE", "This endpoint is not included in upstream Miruro Worker v2.3.2.");
    } else if (episodesMatch) {
      target = simpleEndpoint(`episodes/${episodesMatch[1]}`, new URLSearchParams(), 30);
    } else if (embedMatch) {
      return error(501, "MIRURO_WORKER_ENDPOINT_UNAVAILABLE", "Direct embed routes are not included in upstream Miruro Worker v2.3.2.");
    } else {
      return error(404, "ANIME_ROUTE_NOT_FOUND", "This Anime API endpoint does not exist.");
    }
  }

  if (!target) return error(404, "ANIME_ROUTE_NOT_FOUND", "This Anime API endpoint does not exist.");

  const result = await requestMiruro(env, target.endpoint, target.query, target.cacheSeconds);
  return json(result.body, result.status, result.cacheSeconds);
}

