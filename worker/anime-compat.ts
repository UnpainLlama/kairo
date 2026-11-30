type JsonRecord = Record<string, unknown>;

export interface AnimeServiceBinding {
  fetch(request: Request): Promise<Response>;
}

type BackendPayload = {
  success?: boolean;
  data?: unknown;
  meta?: unknown;
  error?: { code?: string; message?: string };
};

function record(value: unknown): JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as JsonRecord
    : {};
}

function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function string(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function number(value: unknown): number | null {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : null;
}

function envelope(data: unknown, meta: JsonRecord = {}, status = 200): Response {
  return Response.json({ success: true, data, meta }, {
    status,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

function failure(status: number, code: string, message: string): Response {
  return Response.json({ success: false, error: { code, message } }, {
    status,
    headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
  });
}

async function backendGet(
  service: AnimeServiceBinding,
  requestUrl: URL,
  path: string,
  query = new URLSearchParams(),
): Promise<{ status: number; payload: BackendPayload }> {
  const target = new URL(requestUrl.toString());
  target.pathname = `/api/anime/${path.replace(/^\/+/, "")}`;
  target.search = query.toString();

  try {
    const response = await service.fetch(new Request(target.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
    }));
    const payload = await response.json().catch(() => null) as BackendPayload | null;
    return { status: response.status, payload: payload ?? {} };
  } catch {
    return {
      status: 502,
      payload: { success: false, error: { code: "ANIME_SERVICE_UNAVAILABLE", message: "The Anime service could not be reached." } },
    };
  }
}

function backendFailure(result: { status: number; payload: BackendPayload }): Response {
  return failure(
    result.status >= 400 && result.status <= 599 ? result.status : 502,
    result.payload.error?.code ?? "ANIME_BACKEND_ERROR",
    result.payload.error?.message ?? "The Anime catalogue request could not be completed.",
  );
}

function titleOf(item: JsonRecord): string {
  const title = record(item.title);
  return string(title.english) ?? string(title.userPreferred) ?? string(title.romaji)
    ?? string(title.native) ?? string(item.name) ?? "Untitled anime";
}

function imageOf(value: unknown): string | null {
  if (typeof value === "string") return /^https:\/\//i.test(value) ? value : null;
  const image = record(value);
  return string(image.large) ?? string(image.original) ?? string(image.medium) ?? null;
}

function formatOf(value: unknown): string | null {
  const format = string(value)?.toUpperCase();
  if (!format) return null;
  if (format === "TV" || format === "TV_SHORT") return "series";
  if (format === "MOVIE") return "movie";
  return format.toLowerCase();
}

function statusOf(value: unknown): string | null {
  const status = string(value)?.toUpperCase();
  if (!status) return null;
  if (status === "RELEASING" || status === "CURRENT") return "airing";
  if (status === "FINISHED") return "finished";
  if (status === "NOT_YET_RELEASED" || status === "UPCOMING" || status === "TBA") return "upcoming";
  return status.toLowerCase();
}

function ratingOf(value: unknown): number | null {
  const raw = number(value);
  if (raw === null) return null;
  const score = raw > 10 ? raw / 10 : raw;
  return Math.round(score * 10) / 10;
}

function mapCard(value: unknown): JsonRecord {
  const item = record(value);
  const id = string(item.id);
  const titles = record(item.title);
  const mainTitle = titleOf(item);
  const altTitles = [...new Set([titles.romaji, titles.native, titles.english]
    .map(string).filter((entry): entry is string => Boolean(entry) && entry !== mainTitle))];
  const year = number(item.year) ?? number(item.seasonYear);
  return {
    id: id ?? "",
    slug: id ?? "",
    title: titleOf(item),
    synopsis: string(item.description) ?? string(item.synopsis) ?? "",
    posterUrl: imageOf(item.coverImage) ?? imageOf(item.posterImage),
    bannerUrl: imageOf(item.bannerImage) ?? imageOf(item.coverImage),
    format: formatOf(item.format),
    releaseYear: year,
    season: string(item.season)?.toLowerCase() ?? null,
    status: statusOf(item.status),
    rating: ratingOf(item.score) ?? ratingOf(item.averageRating),
    episodeCount: number(item.episodes) ?? number(item.episodeCount),
    genres: array(item.genres).filter((genre): genre is string => typeof genre === "string"),
    altTitles,
  };
}

function collectionQuery(source: URLSearchParams): URLSearchParams {
  const query = new URLSearchParams();
  query.set("page", source.get("page") ?? "1");
  query.set("per_page", source.get("per_page") ?? source.get("limit") ?? "24");

  const directKeys = ["genre", "tag", "year", "season"];
  for (const key of directKeys) {
    const value = source.get(key);
    if (value) query.set(key, value);
  }

  const format = source.get("format")?.toLowerCase();
  if (format) {
    const formats: Record<string, string> = {
      series: "TV", tv: "TV", movie: "MOVIE", ova: "OVA", ona: "ONA", special: "SPECIAL", music: "MUSIC",
    };
    query.set("format", formats[format] ?? format.toUpperCase());
  }

  const status = source.get("status")?.toLowerCase();
  if (status) {
    const statuses: Record<string, string> = {
      airing: "RELEASING", current: "RELEASING", finished: "FINISHED", upcoming: "NOT_YET_RELEASED",
    };
    query.set("status", statuses[status] ?? status.toUpperCase());
  }

  const sort = source.get("sort")?.toLowerCase();
  if (sort) {
    const sorts: Record<string, string> = {
      popularity: "POPULARITY_DESC",
      trending: "TRENDING_DESC",
      latest: "START_DATE_DESC",
      rating: "SCORE_DESC",
    };
    query.set("sort", sorts[sort] ?? sort);
  }
  return query;
}

function collectionResult(payload: BackendPayload): Response {
  const data = record(payload.data);
  const items = array(data.results).map(mapCard);
  return envelope(
    { items },
    {
      page: number(data.page) ?? 1,
      limit: number(data.perPage) ?? items.length,
      ...(number(data.total) === null ? {} : { total: number(data.total) }),
      hasNextPage: data.hasNextPage === true,
    },
  );
}

async function catalogue(
  requestUrl: URL,
  service: AnimeServiceBinding,
  route: string,
  query: URLSearchParams,
): Promise<Response> {
  const result = await backendGet(service, requestUrl, route, query);
  if (result.status < 200 || result.status >= 300 || result.payload.success !== true) return backendFailure(result);
  return collectionResult(result.payload);
}

async function detail(
  requestUrl: URL,
  service: AnimeServiceBinding,
  id: string,
): Promise<{ result: { status: number; payload: BackendPayload }; data: JsonRecord | null }> {
  if (!/^\d+$/.test(id)) {
    return { result: { status: 404, payload: { error: { code: "KITSU_NOT_FOUND", message: "Anime IDs must be numeric Kitsu IDs." } } }, data: null };
  }
  const result = await backendGet(service, requestUrl, `detail/${encodeURIComponent(id)}`);
  return {
    result,
    data: result.payload.success === true ? record(result.payload.data) : null,
  };
}

function detailsRecord(value: JsonRecord): JsonRecord {
  const card = mapCard(value);
  return { ...card, altTitles: card.altTitles };
}

async function episodesFor(
  requestUrl: URL,
  service: AnimeServiceBinding,
  id: string,
): Promise<{ result: { status: number; payload: BackendPayload }; mediaId: string; items: JsonRecord[] }> {
  const result = await backendGet(service, requestUrl, `episodes/${encodeURIComponent(id)}`);
  const data = record(result.payload.data);
  const mediaId = string(data.mediaId) ?? "";
  const items = array(data.episodes).map((item) => record(item));
  return { result, mediaId, items };
}

function mapEpisode(value: JsonRecord, animeId: string): JsonRecord {
  return {
    id: string(value.id) ?? "",
    animeId,
    episodeNumber: number(value.number) ?? 0,
    title: string(value.title) ?? `Episode ${number(value.number) ?? ""}`,
    synopsis: string(value.description) ?? "",
    thumbnailUrl: null,
    durationSeconds: number(value.durationSeconds),
    publishedAt: null,
  };
}

/**
 * Adapts the original Kairo Anime UI's stable /api/v1 contract to Kitsu and
 * AnimeParadise. The browser retains the original Kairo screens and player;
 * provider identities and stream resolution stay behind the Anime Worker.
 */
export async function handleKairoAnimeApi(
  request: Request,
  service: AnimeServiceBinding | undefined,
): Promise<Response> {
  if (!service) return failure(503, "ANIME_UNAVAILABLE", "The Anime service is not configured.");
  if (request.method !== "GET") return failure(405, "METHOD_NOT_ALLOWED", "Anime catalogue routes only accept GET requests.");

  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/v1\//, "");
  const source = url.searchParams;

  if (path === "catalog/genres") {
    const result = await backendGet(service, url, "genres");
    if (result.status < 200 || result.status >= 300 || result.payload.success !== true) return backendFailure(result);
    const genres = array(record(result.payload.data).genres)
      .filter((value): value is string => typeof value === "string");
    return envelope({ items: genres.map((name) => ({ name, count: 0 })) }, { count: genres.length });
  }

  if (path === "catalog/featured") {
    const result = await backendGet(service, url, "home");
    if (result.status < 200 || result.status >= 300 || result.payload.success !== true) return backendFailure(result);
    const data = record(result.payload.data);
    const spotlight = record(data.spotlight);
    const trending = record(data.trending);
    const popular = record(data.popular);
    const rows = array(spotlight.results).length ? array(spotlight.results)
      : array(trending.results).length ? array(trending.results) : array(popular.results);
    return envelope({ items: rows.map(mapCard).slice(0, 12) }, { count: rows.length, provider: "kitsu" });
  }

  if (path === "catalog/search") {
    const query = collectionQuery(source);
    const q = (source.get("q") ?? "").trim();
    if (q.length < 2) return failure(400, "INVALID_QUERY", "Search text must contain at least two characters.");
    query.set("query", q);
    return catalogue(url, service, "search", query);
  }

  if (path === "catalog/browse" || path === "catalog/trending") {
    const query = collectionQuery(source);
    const sort = (source.get("sort") ?? "").toLowerCase();
    const category = sort === "trending" ? "browse/trending"
      : source.get("status")?.toLowerCase() === "upcoming" ? "browse/upcoming"
        : "browse";
    return catalogue(url, service, category, query);
  }

  if (path === "catalog/latest") {
    return catalogue(url, service, "browse/recent", collectionQuery(source));
  }

  const parts = path.split("/");
  if (parts[0] !== "anime" || !parts[1] || !Array.from(parts[1]).every((char) => char >= "0" && char <= "9")) {
    return failure(404, "RESOURCE_NOT_FOUND", "The requested Anime route does not exist.");
  }
  const id = parts[1];

  if (parts.length === 2) {
    const found = await detail(url, service, id);
    if (!found.data) return backendFailure(found.result);
    return envelope(detailsRecord(found.data), { provider: "kitsu" });
  }

  if (parts.length === 3 && parts[2] === "metadata") {
    const found = await detail(url, service, id);
    if (!found.data) return backendFailure(found.result);
    const mapped = detailsRecord(found.data);
    return envelope({
      title: mapped.title, synopsis: mapped.synopsis, rating: mapped.rating,
      episodeCount: mapped.episodeCount, genres: mapped.genres,
      posterUrl: mapped.posterUrl, bannerUrl: mapped.bannerUrl,
      sources: [{
        providerId: "kitsu", displayName: "Kitsu",
        text: "Catalogue, synopsis and title artwork",
        url: string(found.data.siteUrl) ?? `https://kitsu.io/anime/${id}`, license: null,
      }],
      providers: [{ provider: "kitsu", state: "ok" }],
    }, { provider: "kitsu" });
  }

  if (parts.length === 3 && parts[2] === "related") {
    const found = await detail(url, service, id);
    if (!found.data) return backendFailure(found.result);
    const genre = array(found.data.genres).find((value): value is string => typeof value === "string");
    if (!genre) return envelope({ items: [] }, { count: 0 });
    const query = new URLSearchParams({ page: "1", per_page: source.get("limit") ?? "12", genre });
    const result = await catalogue(url, service, "browse", query);
    if (!result.ok) return result;
    const payload = await result.json() as { data?: { items?: JsonRecord[] } };
    const items = (payload.data?.items ?? []).filter((item) => item.id !== id).slice(0, 12);
    return envelope({ items }, { count: items.length });
  }

  if (parts.length === 3 && parts[2] === "episodes") {
    const listing = await episodesFor(url, service, id);
    if (listing.result.status < 200 || listing.result.status >= 300 || listing.result.payload.success !== true) return backendFailure(listing.result);
    const allItems = listing.items.map((item) => mapEpisode(item, id));
    const requestedPage = Number(source.get("page") ?? "1");
    const requestedLimit = Number(source.get("limit") ?? "50");
    const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
    const limit = Number.isSafeInteger(requestedLimit) && requestedLimit > 0 ? Math.min(100, requestedLimit) : 50;
    const startIndex = (page - 1) * limit;
    const items = allItems.slice(startIndex, startIndex + limit);
    return envelope({ items }, { page, limit, total: allItems.length, hasNextPage: startIndex + limit < allItems.length });
  }

  if (parts.length === 5 && parts[2] === "episodes" && parts[4] === "servers") {
    const rawEpisode = Number(parts[3]);
    const listing = await episodesFor(url, service, id);
    if (listing.result.status < 200 || listing.result.status >= 300 || listing.result.payload.success !== true) return backendFailure(listing.result);
    const episode = listing.items.find((item) => number(item.number) === rawEpisode);
    if (!episode || !string(episode.id)) return failure(404, "EPISODE_NOT_FOUND", "The requested episode is not available.");
    return envelope({ items: [{ id: string(episode.id), type: "sub", name: "AnimeParadise" }] }, { count: 1 });
  }

  if (parts.length === 7 && parts[2] === "episodes" && parts[4] === "servers" && parts[6] === "playback") {
    const rawEpisode = Number(parts[3]);
    let serverId: string;
    try { serverId = decodeURIComponent(parts[5]); }
    catch { return failure(400, "INVALID_SERVER", "The selected AnimeParadise episode ID is invalid."); }
    const listing = await episodesFor(url, service, id);
    if (listing.result.status < 200 || listing.result.status >= 300 || listing.result.payload.success !== true) return backendFailure(listing.result);
    const episode = listing.items.find((item) => number(item.number) === rawEpisode && string(item.id) === serverId);
    if (!episode) return failure(404, "EPISODE_NOT_FOUND", "The selected episode is no longer available.");
    const query = new URLSearchParams({ provider: "animeparadise", mediaId: listing.mediaId, episodeId: serverId });
    const stream = await backendGet(service, url, "stream", query);
    if (stream.status < 200 || stream.status >= 300 || stream.payload.success !== true) return backendFailure(stream);
    const streamUrl = string(record(stream.payload.data).url);
    if (!streamUrl || !streamUrl.toLowerCase().startsWith("https://")) return failure(502, "INVALID_STREAM_URL", "AnimeParadise did not return a secure HLS stream URL.");
    return envelope({ source: { provider: "AnimeParadise", protocol: "hls", manifestUrl: streamUrl }, urlValidated: true }, { provider: "animeparadise" });
  }

  return failure(404, "RESOURCE_NOT_FOUND", "The requested Anime route does not exist.");
}
