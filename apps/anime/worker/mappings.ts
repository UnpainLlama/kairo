type JsonRecord = Record<string, unknown>;

export type KitsuExternalIds = {
  anilistId?: string;
  malId?: string;
  anidbId?: string;
};

export type ResolvedExternalIds = KitsuExternalIds & {
  mappingSource: "kitsu" | "arm" | "kitsu+arm" | "unmapped";
};

type ArmIds = {
  anilistId?: string;
  malId?: string;
  anidbId?: string;
};

type MemoryEntry = {
  ids: ArmIds;
  expiresAt: number;
};

const ARM_BASE_URL = "https://arm.haglund.dev/api/v2/ids";
const CACHE_TTL_SECONDS = 86_400;
const NEGATIVE_CACHE_TTL_SECONDS = 21_600;
const REQUEST_TIMEOUT_MS = 5_000;
const memoryCache = new Map<string, MemoryEntry>();
const pendingLookups = new Map<string, Promise<ArmIds | null>>();

function asRecord(value: unknown): JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as JsonRecord
    : {};
}

function positiveId(value: unknown): string | undefined {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0) return String(value);
  if (typeof value === "string" && /^\d+$/.test(value) && Number(value) > 0) return value;
  return undefined;
}

function cacheKey(kitsuId: string, cacheOrigin: string): Request {
  const url = new URL("/__kairo_cache/arm/v2/ids", cacheOrigin);
  url.searchParams.set("source", "kitsu");
  url.searchParams.set("id", kitsuId);
  return new Request(url);
}

function edgeCache(): Cache | undefined {
  const workerCaches = (globalThis as typeof globalThis & {
    caches?: CacheStorage & { default?: Cache };
  }).caches;
  return workerCaches?.default;
}

function parseArmIds(value: unknown): ArmIds {
  const body = asRecord(value);
  return {
    anilistId: positiveId(body.anilist),
    malId: positiveId(body.myanimelist) ?? positiveId(body.mal),
    anidbId: positiveId(body.anidb),
  };
}

function hasAnyId(ids: ArmIds): boolean {
  return Boolean(ids.anilistId || ids.malId || ids.anidbId);
}

async function lookupArm(kitsuId: string, cacheOrigin: string): Promise<ArmIds | null> {
  const cachedInMemory = memoryCache.get(kitsuId);
  if (cachedInMemory && cachedInMemory.expiresAt > Date.now()) return cachedInMemory.ids;
  if (cachedInMemory) memoryCache.delete(kitsuId);

  const cache = edgeCache();
  const key = cacheKey(kitsuId, cacheOrigin);
  if (cache) {
    try {
      const cached = await cache.match(key);
      if (cached) {
        const ids = parseArmIds(await cached.json());
        memoryCache.set(kitsuId, {
          ids,
          expiresAt: Date.now() + (hasAnyId(ids) ? CACHE_TTL_SECONDS : NEGATIVE_CACHE_TTL_SECONDS) * 1000,
        });
        return ids;
      }
    } catch {
      // A cache miss or cache API failure must not prevent the live lookup.
    }
  }

  const existing = pendingLookups.get(kitsuId);
  if (existing) return existing;

  const lookup = (async (): Promise<ArmIds | null> => {
    const url = new URL(ARM_BASE_URL);
    url.searchParams.set("source", "kitsu");
    url.searchParams.set("id", kitsuId);
    url.searchParams.set("include", "anilist,myanimelist,anidb");

    try {
      const response = await fetch(url, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "User-Agent": "KairoAnime/0.1 (+https://github.com/UnpainLlama/kairo)",
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (!response.ok) return null;

      const ids = parseArmIds(await response.json() as unknown);
      const ttl = hasAnyId(ids) ? CACHE_TTL_SECONDS : NEGATIVE_CACHE_TTL_SECONDS;
      memoryCache.set(kitsuId, { ids, expiresAt: Date.now() + ttl * 1000 });

      if (cache) {
        try {
          await cache.put(key, new Response(JSON.stringify({
            anilist: ids.anilistId ?? null,
            myanimelist: ids.malId ?? null,
            anidb: ids.anidbId ?? null,
          }), {
            headers: {
              "Content-Type": "application/json",
              "Cache-Control": `public, max-age=${ttl}`,
            },
          }));
        } catch {
          // Edge caching is best-effort; the in-memory cache still applies.
        }
      }
      return ids;
    } catch {
      return null;
    }
  })();

  pendingLookups.set(kitsuId, lookup);
  try {
    return await lookup;
  } finally {
    pendingLookups.delete(kitsuId);
  }
}

/**
 * Merge Kitsu's own external mappings with ARM's cross-database catalogue.
 * Kitsu is authoritative when it supplies an ID; ARM only fills gaps.
 * ARM is a mapping dataset/service, not an AniList API client.
 */
export async function resolveKitsuExternalIds(
  kitsuId: string,
  kitsuIds: KitsuExternalIds,
  cacheOrigin = "https://anime.unpainllama.workers.dev",
): Promise<ResolvedExternalIds> {
  if (!/^\d+$/.test(kitsuId)) {
    return { ...kitsuIds, mappingSource: hasAnyId(kitsuIds) ? "kitsu" : "unmapped" };
  }

  const needsFallback = !kitsuIds.anilistId || !kitsuIds.malId || !kitsuIds.anidbId;
  const armIds = needsFallback ? await lookupArm(kitsuId, cacheOrigin) : null;

  const resolved: KitsuExternalIds = {
    anilistId: kitsuIds.anilistId ?? armIds?.anilistId,
    malId: kitsuIds.malId ?? armIds?.malId,
    anidbId: kitsuIds.anidbId ?? armIds?.anidbId,
  };

  const usedArm = Boolean(
    (!kitsuIds.anilistId && armIds?.anilistId)
    || (!kitsuIds.malId && armIds?.malId)
    || (!kitsuIds.anidbId && armIds?.anidbId),
  );
  const hasKitsu = hasAnyId(kitsuIds);
  return {
    ...resolved,
    mappingSource: usedArm ? (hasKitsu ? "kitsu+arm" : "arm") : hasKitsu ? "kitsu" : "unmapped",
  };
}
