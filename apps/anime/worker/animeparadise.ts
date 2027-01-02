import { getKitsuAnimeForPlayback } from "./kitsu";
import { getAnimeScheduleAnimeByRoute, type AnimeScheduleEnv } from "./animeschedule";
import { getTenraiEpisodes } from "./tenrai";
import { getAniZipEpisodes } from "./anizip";

type JsonRecord = Record<string, unknown>;

const API_BASE = "https://api.animeparadise.moe";
const STREAM_BASE = "https://stream.animeparadise.moe";
const REQUEST_TIMEOUT_MS = 12_000;
const USER_AGENT = "Mozilla/5.0 (compatible; KairoAnime/0.1; +https://github.com/UnpainLlama/kairo)";
const MEDIA_CACHE_TTL_MS = 30 * 60 * 1000;
const EPISODE_CACHE_TTL_MS = 30 * 60 * 1000;
const mediaCache = new Map<string, { value: ProviderMedia; expiresAt: number }>();
const pendingMedia = new Map<string, Promise<ProviderMedia | null>>();
type AnimeParadiseEpisode = { id: string; number: number; title: string; availableLanguages: string[] };
const episodeCache = new Map<string, { value: AnimeParadiseEpisode[]; expiresAt: number }>();
const pendingEpisodes = new Map<string, Promise<AnimeParadiseEpisode[]>>();

type ProviderMedia = {
  id: string;
  title: string;
  similarity: number;
};

type ApiResult = {
  status: number;
  payload: JsonRecord;
};

function record(value: unknown): JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as JsonRecord
    : {};
}

function string(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function positiveNumber(value: unknown): number | undefined {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
}

function json(body: unknown, status = 200, cacheSeconds = 0): Response {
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

async function requestJson(url: URL): Promise<ApiResult> {
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Referer: "https://animeparadise.moe/",
        "User-Agent": USER_AGENT,
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const payload = await response.json().catch(() => null) as unknown;
    return { status: response.status, payload: record(payload) };
  } catch {
    return { status: 0, payload: {} };
  }
}

function animeParadiseRows(payload: JsonRecord): JsonRecord[] {
  const data = payload.data;
  if (Array.isArray(data)) return data.map(record);
  const nested = record(data);
  if (Array.isArray(nested.results)) return nested.results.map(record);
  if (Array.isArray(nested.items)) return nested.items.map(record);
  if (Array.isArray(payload.results)) return (payload.results as unknown[]).map(record);
  return [];
}

function yearOf(value: unknown): number | undefined {
  const direct = positiveNumber(value);
  if (direct && direct >= 1900 && direct <= 2100) return Math.trunc(direct);
  const date = string(value);
  const match = date?.match(/(?:^|\D)(\d{4})(?:\D|$)/);
  if (!match) return undefined;
  const year = Number(match[1]);
  return year >= 1900 && year <= 2100 ? year : undefined;
}

function normalizeTitle(value: string): string {
  return value.normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function titleSimilarity(left: string, right: string): number {
  const a = normalizeTitle(left);
  const b = normalizeTitle(right);
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.includes(b) || b.includes(a)) return 0.9;
  const wordsA = new Set(a.split(" "));
  const wordsB = new Set(b.split(" "));
  let intersection = 0;
  for (const word of wordsA) if (wordsB.has(word)) intersection += 1;
  const dice = (2 * intersection) / (wordsA.size + wordsB.size);
  const union = new Set([...wordsA, ...wordsB]).size;
  const jaccard = union > 0 ? intersection / union : 0;
  return dice * 0.65 + jaccard * 0.35;
}

function titleVariants(anime: JsonRecord): string[] {
  const title = record(anime.title);
  const values = [
    title.english,
    title.userPreferred,
    title.romaji,
    title.native,
    anime.englishTitle,
    anime.romajiTitle,
    anime.nativeTitle,
  ].map(string).filter((value): value is string => Boolean(value));
  const out: string[] = [];
  const seen = new Set<string>();
  for (const value of values) {
    const normalized = normalizeTitle(value);
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    out.push(value);
  }
  return out.slice(0, 3);
}

async function findAnimeParadiseMedia(kitsuId: string, anime: JsonRecord): Promise<ProviderMedia | null> {
  const cached = mediaCache.get(kitsuId);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  if (cached) mediaCache.delete(kitsuId);

  const pending = pendingMedia.get(kitsuId);
  if (pending) return pending;

  const lookup = (async (): Promise<ProviderMedia | null> => {
    const variants = titleVariants(anime);
    if (variants.length === 0) return null;

    const results = await Promise.allSettled(variants.slice(0, 3).map(async (query) => {
      const url = new URL("/search", API_BASE);
      url.searchParams.set("q", query);
      url.searchParams.set("limit", "20");
      const response = await requestJson(url);
      if (response.status < 200 || response.status >= 300) return [];
      return animeParadiseRows(response.payload);
    }));

    const expectedYear = yearOf(anime.year) ?? yearOf(anime.seasonYear);
    const expectedEpisodes = positiveNumber(anime.episodes);
    const candidates = new Map<string, { id: string; title: string; year?: number; similarity: number; episodes?: number }>();

    for (const result of results) {
      if (result.status !== "fulfilled") continue;
      for (const item of result.value) {
        const id = string(item._id) ?? string(item.id);
        const alternativeTitle = record(item.alternativeTitle);
        const title = string(alternativeTitle.english) ?? string(item.title) ?? string(item.name);
        if (!id || !title || !/^[a-z0-9_-]{1,120}$/i.test(id)) continue;

        const candidateYear = yearOf(item.year) ?? yearOf(item.released);
        if (expectedYear && candidateYear && Math.abs(expectedYear - candidateYear) > 2) continue;

        const similarity = Math.max(...variants.map((variant) => titleSimilarity(variant, title)));
        const candidateEpisodes = positiveNumber(item.episodeCount) ?? positiveNumber(item.episodes);
        if (expectedEpisodes && candidateEpisodes
          && Math.abs(expectedEpisodes - candidateEpisodes) > Math.max(8, expectedEpisodes * 0.2)) continue;

        const previous = candidates.get(id);
        if (!previous || similarity > previous.similarity) {
          candidates.set(id, { id, title, year: candidateYear, similarity, episodes: candidateEpisodes });
        }
      }
    }

    const best = [...candidates.values()].sort((a, b) => b.similarity - a.similarity)[0];
    // Avoid silently resolving a sequel, recap or similarly named special.
    if (!best || best.similarity < 0.67) return null;

    const resolved = { id: best.id, title: best.title, similarity: best.similarity };
    mediaCache.set(kitsuId, { value: resolved, expiresAt: Date.now() + MEDIA_CACHE_TTL_MS });
    return resolved;
  })();

  pendingMedia.set(kitsuId, lookup);
  try {
    return await lookup;
  } finally {
    pendingMedia.delete(kitsuId);
  }
}

async function getAnimeParadiseEpisodes(
  cacheId: string,
  media: ProviderMedia,
): Promise<AnimeParadiseEpisode[]> {
  const key = cacheId + ":" + media.id;
  const cached = episodeCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  if (cached) episodeCache.delete(key);
  const pending = pendingEpisodes.get(key);
  if (pending) return pending;

  const lookup = (async () => {
    const url = new URL(`/anime/${encodeURIComponent(media.id)}/episode`, API_BASE);
    const response = await requestJson(url);
    if (response.status < 200 || response.status >= 300) return [];
    const episodes = animeParadiseRows(response.payload).map((item) => {
      const id = string(item.uid) ?? string(item._id) ?? string(item.id);
      const number = positiveNumber(item.number) ?? positiveNumber(item.episodeNumber);
      if (!id || !number || !/^[a-z0-9._:-]{1,180}$/i.test(id)) return null;
      return {
        id,
        number,
        title: string(item.title) ?? `Episode ${number}`,
        availableLanguages: ["sub"],
      };
    }).filter((item): item is AnimeParadiseEpisode => item !== null)
      .sort((a, b) => a.number - b.number);
    episodeCache.set(key, { value: episodes, expiresAt: Date.now() + EPISODE_CACHE_TTL_MS });
    if (episodeCache.size > 150) {
      const oldest = episodeCache.keys().next().value;
      if (oldest) episodeCache.delete(oldest);
    }
    return episodes;
  })();

  pendingEpisodes.set(key, lookup);
  try {
    return await lookup;
  } finally {
    pendingEpisodes.delete(key);
  }
}

async function handleEpisodesForAnime(
  cacheId: string,
  anime: JsonRecord,
  identifiers: { kitsuId?: string; animeScheduleRoute?: string },
  requestedPage = 1,
): Promise<Response> {
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? Math.min(20_000, requestedPage) : 1;
  const malId = string(anime.malId);
  const aniListId = string(anime.miruroId);
  const [aniZipPage, tenraiPage, media] = await Promise.all([
    getAniZipEpisodes({ aniListId, malId }),
    malId ? getTenraiEpisodes(malId, page) : Promise.resolve(null),
    findAnimeParadiseMedia(cacheId, anime),
  ]);
  const animeParadiseEpisodes = media ? await getAnimeParadiseEpisodes(cacheId, media) : [];
  const animeParadiseByNumber = new Map(animeParadiseEpisodes.map((item) => [item.number, item]));

  const totalFromAnimeSchedule = positiveNumber(anime.episodes);
  const totalFromAnimeParadise = animeParadiseEpisodes.length
    ? Math.max(...animeParadiseEpisodes.map((item) => item.number))
    : undefined;
  const total = aniZipPage?.total ?? aniZipPage?.episodes.length ?? tenraiPage?.total ?? totalFromAnimeSchedule ?? totalFromAnimeParadise;

  let episodes: Array<Record<string, unknown>>;
  let episodeProvider: "anizip" | "tenrai" | "animeparadise" | "animeschedule";
  let hasNextPage = false;
  let perPage = 100;

  if (aniZipPage?.episodes.length) {
    episodeProvider = "anizip";
    perPage = 100;
    const offset = (page - 1) * perPage;
    const pageItems = aniZipPage.episodes.slice(offset, offset + perPage);
    hasNextPage = offset + pageItems.length < aniZipPage.episodes.length;
    const tenraiByNumber = new Map((tenraiPage?.episodes ?? []).map((item) => [item.number, item]));
    episodes = pageItems.map((episode) => {
      const playbackEpisode = animeParadiseByNumber.get(episode.number);
      const fallback = tenraiByNumber.get(episode.number);
      return {
        id: "anizip-episode-" + episode.id,
        number: episode.number,
        title: episode.title || fallback?.title || "Episode " + episode.number,
        ...((episode.titleJapanese || fallback?.titleJapanese) ? { titleJapanese: episode.titleJapanese ?? fallback?.titleJapanese } : {}),
        ...((episode.synopsis || fallback?.synopsis) ? { synopsis: episode.synopsis ?? fallback?.synopsis } : {}),
        ...((episode.imageUrl || fallback?.imageUrl) ? { imageUrl: episode.imageUrl ?? fallback?.imageUrl } : {}),
        ...((episode.aired || fallback?.aired) ? { aired: episode.aired ?? fallback?.aired } : {}),
        ...((episode.durationSeconds ?? fallback?.durationSeconds) !== undefined ? { durationSeconds: episode.durationSeconds ?? fallback?.durationSeconds } : {}),
        ...(playbackEpisode ? { animeParadiseEpisodeId: playbackEpisode.id } : {}),
        availableLanguages: malId ? ["sub", "hsub", "dub"] : ["sub"],
      };
    });
  } else if (tenraiPage?.episodes.length) {
    episodeProvider = "tenrai";
    hasNextPage = tenraiPage.hasNextPage;
    perPage = tenraiPage.perPage;
    episodes = tenraiPage.episodes.map((episode) => {
      const playbackEpisode = animeParadiseByNumber.get(episode.number);
      return {
        id: "mal-episode-" + episode.id,
        number: episode.number,
        title: episode.title,
        ...(episode.titleJapanese ? { titleJapanese: episode.titleJapanese } : {}),
        ...(episode.titleRomanji ? { titleRomanji: episode.titleRomanji } : {}),
        ...(episode.synopsis ? { synopsis: episode.synopsis } : {}),
        ...(episode.imageUrl ? { imageUrl: episode.imageUrl } : {}),
        ...(episode.aired ? { aired: episode.aired } : {}),
        ...(episode.score !== undefined ? { score: episode.score } : {}),
        ...(episode.durationSeconds !== undefined ? { durationSeconds: episode.durationSeconds } : {}),
        ...(episode.filler !== undefined ? { filler: episode.filler } : {}),
        ...(episode.recap !== undefined ? { recap: episode.recap } : {}),
        ...(playbackEpisode ? { animeParadiseEpisodeId: playbackEpisode.id } : {}),
        availableLanguages: malId ? ["sub", "dub"] : ["sub"],
      };
    });
  } else if (animeParadiseEpisodes.length) {
    episodeProvider = "animeparadise";
    perPage = 100;
    const offset = (page - 1) * perPage;
    episodes = animeParadiseEpisodes.slice(offset, offset + perPage).map((item) => ({
      ...item,
      animeParadiseEpisodeId: item.id,
    }));
    hasNextPage = offset + episodes.length < animeParadiseEpisodes.length;
  } else if (totalFromAnimeSchedule) {
    episodeProvider = "animeschedule";
    perPage = 100;
    const offset = (page - 1) * perPage;
    const end = Math.min(totalFromAnimeSchedule, offset + perPage);
    episodes = Array.from({ length: Math.max(0, end - offset) }, (_, index) => {
      const number = offset + index + 1;
      return {
        id: "schedule-episode-" + number,
        number,
        title: "Episode " + number,
        availableLanguages: malId ? ["sub", "dub"] : [],
      };
    });
    hasNextPage = end < totalFromAnimeSchedule;
  } else {
    return error(404, "EPISODES_NOT_AVAILABLE", "No episode metadata is available from AnimeSchedule, Tenrai or AnimeParadise for this title.");
  }

  return json({
    success: true,
    data: {
      provider: malId ? "zokoanime" : "animeparadise",
      episodeProvider,
      malId: malId ?? null,
      providerTitle: media?.title ?? null,
      mediaId: media?.id ?? null,
      matchedTitleScore: media ? Math.round(media.similarity * 100) : null,
      ...(identifiers.kitsuId ? { kitsuId: identifiers.kitsuId } : {}),
      ...(identifiers.animeScheduleRoute ? { animeScheduleRoute: identifiers.animeScheduleRoute } : {}),
      mappingSource: string(anime.mappingSource) ?? "unmapped",
      page: tenraiPage?.page ?? page,
      perPage,
      total: total ?? episodes.length,
      hasNextPage,
      episodes,
    },
  }, 200, 300);
}

async function handleEpisodes(kitsuId: string, page = 1): Promise<Response> {
  const anime = await getKitsuAnimeForPlayback(kitsuId);
  if (!anime) return error(404, "KITSU_NOT_FOUND", "This Kitsu anime could not be loaded for playback.");
  return handleEpisodesForAnime("kitsu:" + kitsuId, anime, { kitsuId }, page);
}

async function handleAnimeScheduleEpisodes(route: string, env: AnimeScheduleEnv, page = 1): Promise<Response> {
  const anime = await getAnimeScheduleAnimeByRoute(route, env);
  if (!anime) return error(404, "ANIMESCHEDULE_NOT_FOUND", "This AnimeSchedule anime could not be loaded for playback.");
  const kitsuId = string(anime.kitsuId);
  return handleEpisodesForAnime("animeschedule:" + route, anime, {
    animeScheduleRoute: route,
    ...(kitsuId ? { kitsuId } : {}),
  }, page);
}

function animeParadiseSubtitleTracks(value: unknown, requestUrl: string): Array<{ src: string; label: string; language: string }> {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const tracks: Array<{ src: string; label: string; language: string }> = [];
  for (const entry of value) {
    const item = record(entry);
    const rawUrl = string(item.url) ?? string(item.src) ?? string(item.file);
    if (!rawUrl || rawUrl.length > 4096) continue;
    const url = allowedStreamUrl(rawUrl);
    if (!url) continue;
    const format = (string(item.format) ?? string(item.type) ?? "").toLowerCase();
    if (format && format !== "vtt" && format !== "text/vtt" && format !== "subtitles") continue;
    if (!format && !url.pathname.toLowerCase().endsWith(".vtt")) continue;
    if (seen.has(url.toString())) continue;
    seen.add(url.toString());
    const label = (string(item.label) ?? string(item.name) ?? string(item.language) ?? "Subtitle").slice(0, 80);
    const language = (string(item.language) ?? ({
      english: "en", japanese: "ja", french: "fr", spanish: "es",
      german: "de", italian: "it", portuguese: "pt", arabic: "ar",
    }[label.toLowerCase()] ?? label.slice(0, 2).toLowerCase())).slice(0, 12);
    tracks.push({ src: proxyUrlFor(url, requestUrl), label, language });
    if (tracks.length >= 12) break;
  }
  return tracks;
}

async function handleStream(request: Request): Promise<Response> {
  const source = new URL(request.url).searchParams;
  const mediaId = source.get("mediaId") ?? "";
  const episodeId = source.get("episodeId") ?? "";
  if (!/^[a-z0-9_-]{1,120}$/i.test(mediaId) || !/^[a-z0-9._:-]{1,180}$/i.test(episodeId)) {
    return error(400, "INVALID_PLAYBACK_REQUEST", "AnimeParadise media or episode identifier is invalid.");
  }

  const url = new URL(`/ep/${encodeURIComponent(episodeId)}`, API_BASE);
  url.searchParams.set("origin", mediaId);
  const response = await requestJson(url);
  if (response.status < 200 || response.status >= 300) {
    return error(502, "ANIMEPARADISE_STREAM_UNAVAILABLE", "AnimeParadise could not resolve this episode.");
  }

  const episode = record(record(response.payload.data).episode);
  const streamLink = string(episode.streamLink);
  if (!streamLink || streamLink.length > 4096) {
    return error(404, "ANIMEPARADISE_STREAM_MISSING", "No playable stream is available for this episode.");
  }

  const manifestUrl = new URL("/m3u8", STREAM_BASE);
  manifestUrl.searchParams.set("url", streamLink);
  const proxyUrl = new URL("/api/anime/stream-proxy", request.url);
  proxyUrl.searchParams.set("url", manifestUrl.toString());

  return json({
    success: true,
    data: {
      provider: "animeparadise",
      type: "hls",
      url: proxyUrl.toString(),
      subtitles: animeParadiseSubtitleTracks(episode.subData, request.url),
    },
  }, 200, 0);
}

function allowedStreamUrl(value: string): URL | null {
  try {
    const url = new URL(value);
    const hostname = url.hostname.toLowerCase();
    if (url.protocol !== "https:" || url.username || url.password
      || !(hostname === "animeparadise.moe" || hostname.endsWith(".animeparadise.moe"))) return null;
    return url;
  } catch {
    return null;
  }
}

function proxyUrlFor(target: URL, requestUrl: string): string {
  const proxy = new URL("/api/anime/stream-proxy", requestUrl);
  proxy.searchParams.set("url", target.toString());
  return proxy.toString();
}

function rewriteManifest(body: string, sourceUrl: URL, requestUrl: string): string {
  return body.split(/\r?\n/).map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return line;

    if (trimmed.startsWith("#")) {
      return line.replace(/URI="([^"]+)"/g, (_match, uri: string) => {
        try {
          const target = allowedStreamUrl(new URL(uri, sourceUrl).toString());
          return target ? `URI="${proxyUrlFor(target, requestUrl)}"` : `URI="${uri}"`;
        } catch {
          return `URI="${uri}"`;
        }
      });
    }

    try {
      const target = allowedStreamUrl(new URL(trimmed, sourceUrl).toString());
      return target ? proxyUrlFor(target, requestUrl) : line;
    } catch {
      return line;
    }
  }).join("\n");
}

async function handleStreamProxy(request: Request): Promise<Response> {
  const requestUrl = new URL(request.url);
  const target = allowedStreamUrl(requestUrl.searchParams.get("url") ?? "");
  if (!target) return error(400, "STREAM_PROXY_URL_REJECTED", "Only HTTPS AnimeParadise stream URLs can be proxied.");

  if (request.method !== "GET" && request.method !== "HEAD") {
    return error(405, "METHOD_NOT_ALLOWED", "The stream proxy only accepts GET or HEAD.");
  }

  try {
    const headers = new Headers({
      Accept: "*/*",
      Referer: "https://animeparadise.moe/",
      "User-Agent": USER_AGENT,
    });
    const range = request.headers.get("Range");
    if (range) headers.set("Range", range);

    const upstream = await fetch(target, {
      method: request.method,
      headers,
      signal: AbortSignal.timeout(20_000),
    });
    if (!upstream.ok) {
      return new Response("AnimeParadise stream upstream failed.", {
        status: upstream.status,
        headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
      });
    }

    const contentType = upstream.headers.get("content-type") ?? "";
    const isManifest = target.pathname.toLowerCase().includes("m3u8")
      || contentType.toLowerCase().includes("mpegurl");
    // The playlist is rewritten below, so the upstream byte length is no
    // longer valid. Use the final URL (when exposed) as the relative URI base.
    const manifestBase = allowedStreamUrl(upstream.url) ?? target;

    const responseHeaders = new Headers({
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Access-Control-Allow-Origin": requestUrl.origin,
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      "Access-Control-Allow-Headers": "Range",
    });

    for (const name of ["content-length", "content-range", "accept-ranges"]) {
      if (isManifest && name === "content-length") continue;
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }

    if (isManifest) {
      const body = rewriteManifest(await upstream.text(), manifestBase, request.url);
      responseHeaders.set("Content-Type", "application/vnd.apple.mpegurl; charset=utf-8");
      return new Response(body, { status: 200, headers: responseHeaders });
    }

    responseHeaders.set("Content-Type", contentType || "application/octet-stream");
    return new Response(request.method === "HEAD" ? null : upstream.body, {
      status: upstream.status,
      headers: responseHeaders,
    });
  } catch {
    return error(502, "STREAM_PROXY_FAILED", "The AnimeParadise stream could not be proxied.");
  }
}

export async function handleAnimeParadiseRequest(request: Request, env?: AnimeScheduleEnv): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/anime/")) return null;

  if (url.pathname === "/api/anime/stream-proxy") return handleStreamProxy(request);
  if (request.method !== "GET") return error(405, "METHOD_NOT_ALLOWED", "Anime API endpoints only accept GET requests.");

  const animeScheduleEpisodesMatch = url.pathname.match(/^\/api\/anime\/episodes\/animeschedule\/([a-z0-9][a-z0-9-]{0,119})\/?$/i);
  if (animeScheduleEpisodesMatch && env) return handleAnimeScheduleEpisodes(animeScheduleEpisodesMatch[1]!, env, Number(url.searchParams.get("page") ?? "1"));

  const episodesMatch = url.pathname.match(/^\/api\/anime\/episodes\/(\d+)\/?$/);
  if (episodesMatch) return handleEpisodes(episodesMatch[1]!, Number(url.searchParams.get("page") ?? "1"));

  if (url.pathname === "/api/anime/stream"
    && url.searchParams.get("provider") === "animeparadise") return handleStream(request);

  return null;
}
