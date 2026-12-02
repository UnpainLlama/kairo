type JsonRecord = Record<string, unknown>;

export type AniZipEpisode = {
  id: string;
  number: number;
  title: string;
  titleJapanese?: string;
  synopsis?: string;
  imageUrl?: string;
  aired?: string;
  durationSeconds?: number;
};

export type AniZipEpisodePage = {
  lookupId: string;
  lookupType: "anilist" | "mal";
  episodes: AniZipEpisode[];
  total?: number;
};

const API_BASE = "https://api.ani.zip/";
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const FAILURE_TTL_MS = 10 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 12_000;
const cache = new Map<string, { value: AniZipEpisodePage | null; expiresAt: number }>();
const pending = new Map<string, Promise<AniZipEpisodePage | null>>();

function record(value: unknown): JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as JsonRecord : {};
}
function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
function numeric(value: unknown): number | undefined {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : undefined;
}
function safeImage(value: unknown): string | undefined {
  const candidate = text(value);
  if (!candidate || candidate.length > 4096) return undefined;
  try {
    const url = new URL(candidate);
    return url.protocol === "https:" ? url.toString() : undefined;
  } catch { return undefined; }
}
function normalizeEpisode(value: unknown): AniZipEpisode | null {
  const item = record(value);
  const number = numeric(item.number) ?? numeric(item.absoluteNumber) ?? numeric(item.episodeNumber);
  if (!number || !Number.isSafeInteger(number) || number < 1 || number > 100_000) return null;
  const titles = record(item.titles);
  const title = text(item.titleEn) ?? text(titles.en) ?? text(item.title) ?? "Episode " + number;
  const synopsis = text(item.overviewEn) ?? text(item.overview) ?? text(item.description) ?? text(item.summary);
  const imageUrl = safeImage(item.image) ?? safeImage(item.imageUrl) ?? safeImage(item.thumbnail);
  const aired = text(item.aired) ?? text(item.airDate);
  const durationMinutes = numeric(item.runtime) ?? numeric(item.duration);
  return {
    id: String(Math.trunc(number)),
    number: Math.trunc(number),
    title,
    ...(text(titles.ja) ? { titleJapanese: text(titles.ja) } : {}),
    ...(synopsis ? { synopsis } : {}),
    ...(imageUrl ? { imageUrl } : {}),
    ...(aired ? { aired } : {}),
    ...(durationMinutes && durationMinutes > 0 ? { durationSeconds: Math.round(durationMinutes * 60) } : {}),
  };
}
function parse(payload: unknown, lookupId: string, lookupType: "anilist" | "mal"): AniZipEpisodePage | null {
  const root = record(payload);
  const rawEpisodes = Array.isArray(root.episodes) ? root.episodes : [];
  const episodes = rawEpisodes.map(normalizeEpisode).filter((item): item is AniZipEpisode => item !== null)
    .sort((a, b) => a.number - b.number);
  if (!episodes.length) return null;
  const count = numeric(root.episodeCount);
  return { lookupId, lookupType, episodes, ...(count ? { total: count } : {}) };
}

/** AniZip mappings are keyed by MAL or AniList IDs and contain episode metadata/artwork. */
export async function getAniZipEpisodes(
  identifiers: { malId?: unknown; aniListId?: unknown },
): Promise<AniZipEpisodePage | null> {
  const aniListId = typeof identifiers.aniListId === "string" ? identifiers.aniListId : String(identifiers.aniListId ?? "");
  const malId = typeof identifiers.malId === "string" ? identifiers.malId : String(identifiers.malId ?? "");
  const lookupType = /^[1-9][0-9]{0,9}$/.test(aniListId) ? "anilist"
    : /^[1-9][0-9]{0,9}$/.test(malId) ? "mal" : null;
  const lookupId = lookupType === "anilist" ? aniListId : malId;
  if (!lookupType) return null;

  const key = lookupType + ":" + lookupId;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  if (cached) cache.delete(key);
  const inFlight = pending.get(key);
  if (inFlight) return inFlight;

  const request = (async (): Promise<AniZipEpisodePage | null> => {
    try {
      const url = new URL("mappings", API_BASE);
      url.searchParams.set(lookupType === "anilist" ? "anilist_id" : "mal_id", lookupId);
      const response = await fetch(url, {
        headers: { Accept: "application/json", "User-Agent": "KairoAnime/0.1 (+https://github.com/UnpainLlama/kairo)" },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) {
        cache.set(key, { value: null, expiresAt: Date.now() + FAILURE_TTL_MS });
        return null;
      }
      const payload: unknown = await response.json().catch(() => null);
      const value = parse(payload, lookupId, lookupType);
      cache.set(key, { value, expiresAt: Date.now() + (value ? CACHE_TTL_MS : FAILURE_TTL_MS) });
      if (cache.size > 250) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
      }
      return value;
    } catch {
      cache.set(key, { value: null, expiresAt: Date.now() + FAILURE_TTL_MS });
      return null;
    }
  })();
  pending.set(key, request);
  try { return await request; }
  finally { pending.delete(key); }
}
