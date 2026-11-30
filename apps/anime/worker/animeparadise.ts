type JsonRecord = Record<string, unknown>;

const KITSU_BASE_URL = "https://kitsu.io/api/edge/";
const ANIME_PARADISE_API = "https://api.animeparadise.moe";
const ANIME_PARADISE_STREAM = "https://stream.animeparadise.moe";
const REQUEST_TIMEOUT_MS = 8_000;
const SEARCH_LIMIT = 20;

type AnimeParadiseSearchResult = {
  mediaId: string;
  title: string;
  year?: number;
};

type KitsuTitle = {
  id: string;
  titles: string[];
  year?: number;
};

function record(value: unknown): JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as JsonRecord
    : {};
}

function array(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function year(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isInteger(value) && value >= 1900 && value <= 2100) return value;
  const match = typeof value === "string" ? value.match(/^(\d{4})/) : null;
  if (!match) return undefined;
  const parsed = Number(match[1]);
  return parsed >= 1900 && parsed <= 2100 ? parsed : undefined;
}

function normalizeTitle(value: string): string {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\s+/g, " ");
}

function titleSimilarity(left: string, right: string): number {
  const a = normalizeTitle(left);
  const b = normalizeTitle(right);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const aTokens = new Set(a.split(" "));
  const bTokens = new Set(b.split(" "));
  const intersection = [...aTokens].filter((token) => bTokens.has(token)).length;
  const union = new Set([...aTokens, ...bTokens]).size;
  const jaccard = union ? intersection / union : 0;
  const containment = a.includes(b) || b.includes(a) ? Math.min(a.length, b.length) / Math.max(a.length, b.length) : 0;
  return Math.max(jaccard, containment);
}

function kitsuRecord(payload: unknown, id: string): KitsuTitle | null {
  const data = record(record(payload).data);
  if (!text(data.id)) return null;
  const attributes = record(data.attributes);
  const titles = record(attributes.titles);
  const candidates = [
    text(attributes.canonicalTitle),
    text(titles.en),
    text(titles.en_jp),
    text(titles.ja_jp),
  ].filter((value): value is string => Boolean(value));
  const uniqueTitles = [...new Set(candidates)];
  if (!uniqueTitles.length) return null;
  return {
    id,
    titles: uniqueTitles,
    year: year(attributes.startDate),
  };
}

function animeParadiseCandidates(payload: unknown): AnimeParadiseSearchResult[] {
  return array(record(payload).data).flatMap((value) => {
    const item = record(value);
    const mediaId = text(item._id);
    const title = text(record(item.alternativeTitle).english) ?? text(item.title);
    if (!mediaId || !title) return [];
    const released = text(item.released);
    return [{
      mediaId,
      title,
      year: year(item.year) ?? year(released),
    }];
  });
}

function chooseAnimeParadiseMatch(
  title: KitsuTitle,
  candidates: AnimeParadiseSearchResult[],
): AnimeParadiseSearchResult | null {
  const scored = candidates.map((candidate) => {
    const similarity = Math.max(...title.titles.map((variant) => titleSimilarity(variant, candidate.title)));
    const yearMatches = title.year === undefined || candidate.year === undefined
      ? true
      : Math.abs(title.year - candidate.year) <= 1;
    return { candidate, similarity, yearMatches };
  }).filter((match) => match.similarity >= 0.82 && match.yearMatches)
    .sort((a, b) => {
      const exactA = a.similarity === 1 ? 1 : 0;
      const exactB = b.similarity === 1 ? 1 : 0;
      if (exactA !== exactB) return exactB - exactA;
      if (a.similarity !== b.similarity) return b.similarity - a.similarity;
      return Math.abs((a.candidate.year ?? title.year ?? 0) - (title.year ?? a.candidate.year ?? 0))
        - Math.abs((b.candidate.year ?? title.year ?? 0) - (title.year ?? b.candidate.year ?? 0));
    });
  if (!scored.length) return null;
  if (scored.length > 1 && scored[0].similarity < 0.96
    && Math.abs(scored[0].similarity - scored[1].similarity) < 0.04) return null;
  return scored[0].candidate;
}

async function fetchJson(url: URL, headers: Record<string, string> = {}): Promise<{ ok: boolean; status: number; body: unknown }> {
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/json",
        "User-Agent": "KairoAnime/0.1 (+https://github.com/UnpainLlama/kairo)",
        ...headers,
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const body = await response.json().catch(() => null) as unknown;
    return { ok: response.ok, status: response.status, body };
  } catch {
    return { ok: false, status: 0, body: null };
  }
}

async function loadKitsuTitle(id: string): Promise<KitsuTitle | null> {
  const url = new URL(`anime/${encodeURIComponent(id)}`, KITSU_BASE_URL);
  const result = await fetchJson(url, { Accept: "application/vnd.api+json" });
  if (!result.ok) return null;
  return kitsuRecord(result.body, id);
}

async function findAnimeParadiseTitle(title: KitsuTitle): Promise<AnimeParadiseSearchResult | null> {
  const searchTerms = title.titles.slice(0, 3);
  const candidateMap = new Map<string, AnimeParadiseSearchResult>();

  for (const term of searchTerms) {
    const url = new URL("/search", ANIME_PARADISE_API);
    url.searchParams.set("q", term);
    url.searchParams.set("limit", String(SEARCH_LIMIT));
    const result = await fetchJson(url);
    if (!result.ok) continue;
    const candidates = animeParadiseCandidates(result.body);
    for (const candidate of candidates) candidateMap.set(candidate.mediaId, candidate);
    const match = chooseAnimeParadiseMatch(title, candidates);
    if (match && Math.max(...title.titles.map((variant) => titleSimilarity(variant, match.title))) === 1) {
      return match;
    }
  }
  return chooseAnimeParadiseMatch(title, [...candidateMap.values()]);
}

async function fetchEpisodes(mediaId: string): Promise<Array<{ id: string; number: number; title: string }>> {
  const url = new URL(`/anime/${encodeURIComponent(mediaId)}/episode`, ANIME_PARADISE_API);
  const result = await fetchJson(url);
  if (!result.ok) return [];
  return array(record(result.body).data).flatMap((entry, index) => {
    const episode = record(entry);
    const id = text(episode.uid);
    const numberValue = typeof episode.number === "number" ? episode.number
      : typeof episode.number === "string" ? Number.parseFloat(episode.number) : Number.NaN;
    if (!id || !Number.isFinite(numberValue) || numberValue < 0) return [];
    return [{
      id,
      number: numberValue || index + 1,
      title: text(episode.title) ?? `Episode ${numberValue || index + 1}`,
    }];
  }).sort((a, b) => a.number - b.number);
}

function normalizeSubtitles(value: unknown): Array<{ url: string; label: string; language: string; format?: string }> {
  return array(value).flatMap((entry) => {
    const subtitle = record(entry);
    const url = text(subtitle.url) ?? text(subtitle.src) ?? text(subtitle.file);
    if (!url || !/^https?:\\/\\//i.test(url)) return [];
    const label = text(subtitle.label) ?? text(subtitle.name) ?? text(subtitle.language) ?? "Unknown";
    const format = text(subtitle.format) ?? text(subtitle.type);
    return [{
      url,
      label,
      language: text(subtitle.language) ?? label.slice(0, 2).toLowerCase(),
      ...(format ? { format } : {}),
    }];
  });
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

export async function handleAnimeParadiseRequest(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith("/api/anime/")) return null;
  if (request.method !== "GET") return null;

  const route = url.pathname.slice("/api/anime/".length).replace(/\/+$/, "");
  const episodeMatch = route.match(/^episodes\/(\d+)$/);
  if (episodeMatch) {
    const kitsuId = episodeMatch[1];
    const title = await loadKitsuTitle(kitsuId);
    if (!title) return null;

    const match = await findAnimeParadiseTitle(title);
    if (!match) return null;

    const episodes = await fetchEpisodes(match.mediaId);
    if (!episodes.length) return null;

    return json({
      success: true,
      data: {
        providers: {
          AnimeParadise: {
            id: "animeparadise",
            episodes: { sub: episodes },
          },
        },
        catalogue: {
          provider: "kitsu",
          id: kitsuId,
          title: title.titles[0],
        },
        playback: {
          provider: "animeparadise",
          matchedTitle: match.title,
          matchedYear: match.year,
        },
      },
    }, 200, 120);
  }

  if (route === "stream" && url.searchParams.get("provider")?.toLowerCase() === "animeparadise") {
    const kitsuId = url.searchParams.get("kitsuId") ?? "";
    const episodeUid = url.searchParams.get("slug") ?? url.searchParams.get("episodeId") ?? "";
    if (!/^\\d+$/.test(kitsuId) || !/^[\\p{L}\\p{N}._-]{1,120}$/u.test(episodeUid)) {
      return json({ success: false, error: { code: "INVALID_EPISODE", message: "A valid Kitsu ID and AnimeParadise episode ID are required." } }, 400);
    }

    const title = await loadKitsuTitle(kitsuId);
    if (!title) return null;
    const match = await findAnimeParadiseTitle(title);
    if (!match) return null;

    const episodeUrl = new URL(`/ep/${encodeURIComponent(episodeUid)}`, ANIME_PARADISE_API);
    episodeUrl.searchParams.set("origin", match.mediaId);
    const result = await fetchJson(episodeUrl);
    const episode = record(record(result.body).data).episode;
    const streamLink = text(record(episode).streamLink);
    if (!result.ok || !streamLink || !/^https?:\\/\\//i.test(streamLink)) return null;

    const streamUrl = new URL("/m3u8", ANIME_PARADISE_STREAM);
    streamUrl.searchParams.set("url", streamLink);
    return json({
      success: true,
      data: {
        provider: "animeparadise",
        type: "hls",
        url: streamUrl.toString(),
        headers: { Referer: "https://animeparadise.moe/" },
        subtitles: normalizeSubtitles(record(episode).subData),
      },
    }, 200, 30);
  }

  return null;
}
