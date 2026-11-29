type JsonRecord = Record<string, unknown>;

export interface MiruroEnv {
  MIRURO_API_BASE?: string;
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

function resolveBase(value?: string): URL | null {
  if (!value?.trim()) return null;
  try {
    const base = new URL(value.trim());
    if (base.protocol !== "https:" || base.username || base.password || base.search || base.hash) {
      return null;
    }
    base.pathname = base.pathname.replace(/\/+$/, "");
    if (!base.pathname.endsWith("/api")) base.pathname += "/api";
    return base;
  } catch {
    return null;
  }
}

async function requestMiruro(
  env: MiruroEnv,
  endpoint: string,
  query?: URLSearchParams,
  cacheSeconds = 120,
): Promise<ApiResult> {
  if (!env.MIRURO_API_BASE?.trim()) {
    return {
      status: 503,
      body: { success: false, error: { code: "MIRURO_CONFIG_MISSING", message: "A self-hosted Miruro API URL has not been configured." } },
      cacheSeconds: 0,
    };
  }
  const base = resolveBase(env.MIRURO_API_BASE);
  if (!base) {
    return { status: 503, body: { success: false, error: { code: "MIRURO_CONFIG_INVALID", message: "Miruro API configuration must be a valid HTTPS URL without credentials, query parameters or a fragment." } }, cacheSeconds: 0 };
  }

  const url = new URL(base.toString() + "/" + endpoint.replace(/^\/+/, ""));
  if (query) url.search = query.toString();

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(12_000),
    });
    const payload = await response.json().catch(() => null) as unknown;
    if (!response.ok || !isRecord(payload) || payload.success === false) {
      return {
        status: 502,
        body: {
          success: false,
          error: {
            code: "MIRURO_UPSTREAM_ERROR",
            message: "The anime data provider could not complete this request.",
            upstreamStatus: response.status,
            upstreamContentType: response.headers.get("content-type") ?? "unknown",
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

    return {
      status: 200,
      body: { success: true, data },
      cacheSeconds,
    };
  } catch {
    return {
      status: 502,
      body: { success: false, error: { code: "MIRURO_UNAVAILABLE", message: "The anime data provider is temporarily unavailable. Please try again." } },
      cacheSeconds: 0,
    };
  }
}

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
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

  if (route === "home") {
    const results = await Promise.all([
      requestMiruro(env, "spotlight", undefined, 120),
      requestMiruro(env, "trending", new URLSearchParams({ page: "1", per_page: "20" }), 120),
      requestMiruro(env, "popular", new URLSearchParams({ page: "1", per_page: "20" }), 300),
    ]);
    const available = results.filter((item) => item.status === 200);
    if (available.length === 0) return error(502, "MIRURO_UNAVAILABLE", "Anime discovery is temporarily unavailable.");
    return json({
      success: true,
      data: {
        spotlight: results[0].status === 200 ? results[0].body.data : null,
        trending: results[1].status === 200 ? results[1].body.data : null,
        popular: results[2].status === 200 ? results[2].body.data : null,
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
    target = simpleEndpoint(`season/${year}/${season}`, pagination, 300);
  } else if (route === "genres" || route === "tags") {
    target = simpleEndpoint(route, new URLSearchParams(), 3600);
  } else if (route === "schedule") {
    const pagination = pageParams(source);
    if (pagination instanceof Response) return pagination;
    target = simpleEndpoint("schedule", pagination, 60);
  } else if (route === "calendar") {
    const year = positiveInt(source.get("year"), new Date().getUTCFullYear(), 2100);
    const month = positiveInt(source.get("month"), new Date().getUTCMonth() + 1, 12);
    if (year === null || year < 1940 || month === null) return error(400, "INVALID_DATE", "Calendar year or month is invalid.");
    target = simpleEndpoint("calendar", new URLSearchParams({ year: String(year), month: String(month) }), 60);
  } else if (route === "stats" || route === "stats/genre") {
    target = simpleEndpoint("stats/genre", new URLSearchParams(), 600);
  } else if (route === "random") {
    target = simpleEndpoint("random", new URLSearchParams(), 30);
  } else if (route === "providers") {
    target = simpleEndpoint("providers", new URLSearchParams(), 600);
  } else if (route === "download") {
    const provider = source.get("provider") ?? "";
    const id = source.get("anilistId") ?? "";
    const category = source.get("category") ?? "sub";
    const slug = source.get("slug") ?? "";
    if (!/^[a-z0-9_-]{1,32}$/i.test(provider) || !/^\\d+$/.test(id) || !["sub", "dub"].includes(category) || !/^[a-z0-9._-]{1,100}$/i.test(slug)) {
      return error(400, "INVALID_DOWNLOAD_REQUEST", "Provider, anime ID, category or episode identifier is invalid.");
    }
    target = simpleEndpoint("download", new URLSearchParams({ provider, anilistId: id, category, slug }), 0);
  } else if (route === "stream" || route === "sources") {
    return error(501, "STREAM_RESOLUTION_NOT_AVAILABLE_ON_WORKERS", "M3U8 stream resolution is not enabled on this Cloudflare Worker.");
  } else if (route === "characters" || route === "staff/search") {
    const query = (source.get("query") ?? "").trim();
    if (query.length < 2 || query.length > 80) return error(400, "INVALID_QUERY", "Query must contain between 2 and 80 characters.");
    target = simpleEndpoint(route === "characters" ? "characters" : "staff", new URLSearchParams({ query }), 120);
  } else {
    const detailMatch = route.match(/^detail\/(\d+)(?:\/(characters|relations|recommendations))?$/);
    const characterMatch = route.match(/^character\/(\d+)$/);
    const staffMatch = route.match(/^staff\/(\d+)$/);
    const compareMatch = route.match(/^compare\/(\d+)\/(\d+)$/);
    const episodesMatch = route.match(/^episodes\/(\d+)$/);
    const embedMatch = route.match(/^embed\/(\d+)\/(\d+)(?:\/([a-z0-9_-]+))?$/i);

    if (detailMatch) {
      const [, id, subroute] = detailMatch;
      target = simpleEndpoint(
        subroute ? `anime/${id}/${subroute}` : `info/${id}`,
        subroute === "characters" || subroute === "recommendations" ? pageParamsAsQuery(source) : new URLSearchParams(),
        180,
      );
    } else if (characterMatch) {
      target = simpleEndpoint(`character/${characterMatch[1]}`, new URLSearchParams(), 3600);
    } else if (staffMatch) {
      target = simpleEndpoint(`staff/${staffMatch[1]}`, new URLSearchParams(), 3600);
    } else if (compareMatch) {
      target = simpleEndpoint(`compare/${compareMatch[1]}/${compareMatch[2]}`, new URLSearchParams(), 180);
    } else if (episodesMatch) {
      target = simpleEndpoint(`episodes/${episodesMatch[1]}`, new URLSearchParams(), 30);
    } else if (embedMatch) {
      const provider = embedMatch[3];
      target = simpleEndpoint(`embed/${embedMatch[1]}/${embedMatch[2]}${provider ? `/${provider}` : ""}`, new URLSearchParams(), 0);
    } else {
      return error(404, "ANIME_ROUTE_NOT_FOUND", "This Anime API endpoint does not exist.");
    }
  }

  if (!target) return error(404, "ANIME_ROUTE_NOT_FOUND", "This Anime API endpoint does not exist.");

  const result = await requestMiruro(env, target.endpoint, target.query, target.cacheSeconds);
  return json(result.body, result.status, result.cacheSeconds);
}

function pageParamsAsQuery(source: URLSearchParams): URLSearchParams {
  const page = positiveInt(source.get("page"), 1, MAX_PAGE) ?? 1;
  const perPage = positiveInt(source.get("per_page"), 20, MAX_PER_PAGE) ?? 20;
  return new URLSearchParams({ page: String(page), per_page: String(perPage) });
}
