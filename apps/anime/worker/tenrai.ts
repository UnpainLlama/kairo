type JsonRecord = Record<string, unknown>;

export type TenraiEpisode = {
  id: string;
  number: number;
  title: string;
  titleJapanese?: string;
  titleRomanji?: string;
  synopsis?: string;
  imageUrl?: string;
  aired?: string;
  score?: number;
  durationSeconds?: number;
  filler?: boolean;
  recap?: boolean;
};

export type TenraiEpisodePage = {
  malId: string;
  episodes: TenraiEpisode[];
  page: number;
  perPage: number;
  total?: number;
  hasNextPage: boolean;
};

const API_BASE = "https://api.tenrai.org/v1/";
const USER_AGENT = "KairoAnime/0.1 (+https://github.com/UnpainLlama/kairo)";
const REQUEST_TIMEOUT_MS = 12_000;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const FAILURE_TTL_MS = 10 * 60 * 1000;

type CachedPage = { value: TenraiEpisodePage | null; expiresAt: number };
const cache = new Map<string, CachedPage>();
const pending = new Map<string, Promise<TenraiEpisodePage | null>>();

function record(value: unknown): JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as JsonRecord
    : {};
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function numeric(value: unknown): number | undefined {
  const parsed = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : undefined;
}

function episodeImage(value: unknown): string | undefined {
  const images = record(value);
  const webp = record(images.webp);
  const jpg = record(images.jpg);
  const candidate = [
    webp.image_url, webp.large_image_url, webp.small_image_url,
    jpg.image_url, jpg.large_image_url, jpg.small_image_url,
  ].map(text).find((item) => item?.startsWith("https://") && item.length < 4096);
  return candidate;
}

function normalizeEpisode(value: unknown): TenraiEpisode | null {
  const item = record(value);
  const number = numeric(item.mal_id) ?? numeric(item.episode_number) ?? numeric(item.number);
  if (!number || !Number.isSafeInteger(number) || number < 1 || number > 100_000) return null;
  const title = text(item.title) ?? text(item.title_romanji) ?? text(item.title_japanese) ?? "Episode " + number;
  const aired = text(record(item.aired).from) ?? text(item.aired);
  const durationMinutes = numeric(item.duration);
  const id = String(Math.trunc(number));
  return {
    id,
    number: Math.trunc(number),
    title,
    ...(text(item.title_japanese) ? { titleJapanese: text(item.title_japanese) } : {}),
    ...(text(item.title_romanji) ? { titleRomanji: text(item.title_romanji) } : {}),
    ...(text(item.synopsis) ? { synopsis: text(item.synopsis) } : {}),
    ...(episodeImage(item.images) ? { imageUrl: episodeImage(item.images) } : {}),
    ...(aired ? { aired } : {}),
    ...(numeric(item.score) !== undefined ? { score: numeric(item.score) } : {}),
    ...(durationMinutes !== undefined && durationMinutes > 0 ? { durationSeconds: Math.round(durationMinutes * 60) } : {}),
    ...(typeof item.filler === "boolean" ? { filler: item.filler } : {}),
    ...(typeof item.recap === "boolean" ? { recap: item.recap } : {}),
  };
}

function parsePage(payload: unknown, malId: string, requestedPage: number): TenraiEpisodePage | null {
  const root = record(payload);
  const rawEpisodes = Array.isArray(root.data) ? root.data : [];
  const episodes = rawEpisodes
    .map(normalizeEpisode)
    .filter((item): item is TenraiEpisode => item !== null)
    .sort((a, b) => a.number - b.number);
  if (!episodes.length) return null;

  const pagination = record(root.pagination);
  const items = record(pagination.items);
  const page = numeric(pagination.current_page) ?? requestedPage;
  const perPage = numeric(items.per_page) ?? numeric(pagination.per_page) ?? 100;
  const total = numeric(items.total) ?? numeric(pagination.total) ?? numeric(pagination.items_total);
  const hasNextPage = typeof pagination.has_next_page === "boolean"
    ? pagination.has_next_page
    : numeric(pagination.last_visible_page) !== undefined
      ? page < Number(pagination.last_visible_page)
      : total !== undefined ? page * perPage < total : false;

  return {
    malId,
    episodes,
    page,
    perPage,
    ...(total !== undefined ? { total } : {}),
    hasNextPage,
  };
}

/**
 * Tenrai is the maintained, Jikan-compatible public MAL metadata API. Cache by
 * MAL ID and page so episode detail screens never issue a request per episode.
 */
export async function getTenraiEpisodes(malIdValue: unknown, requestedPage = 1): Promise<TenraiEpisodePage | null> {
  const malId = typeof malIdValue === "string" ? malIdValue : String(malIdValue ?? "");
  if (!/^[1-9][0-9]{0,9}$/.test(malId)
    || !Number.isSafeInteger(requestedPage) || requestedPage < 1 || requestedPage > 20_000) return null;

  const key = malId + ":" + requestedPage;
  const cached = cache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  if (cached) cache.delete(key);

  const inFlight = pending.get(key);
  if (inFlight) return inFlight;

  const request = (async (): Promise<TenraiEpisodePage | null> => {
    try {
      const url = new URL("anime/" + encodeURIComponent(malId) + "/episodes", API_BASE);
      url.searchParams.set("page", String(requestedPage));
      const response = await fetch(url, {
        method: "GET",
        headers: { Accept: "application/json", "User-Agent": USER_AGENT },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) {
        cache.set(key, { value: null, expiresAt: Date.now() + FAILURE_TTL_MS });
        return null;
      }
      const payload: unknown = await response.json().catch(() => null);
      const value = parsePage(payload, malId, requestedPage);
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
  try {
    return await request;
  } finally {
    pending.delete(key);
  }
}
