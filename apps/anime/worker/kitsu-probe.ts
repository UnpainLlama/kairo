type JsonObject = Record<string, unknown>;

const KITSU_PROBE_QUERIES = ["Naruto", "Frieren", "One Piece"] as const;
const KITSU_API = "https://kitsu.io/api/edge/anime";

function asObject(value: unknown): JsonObject {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as JsonObject
    : {};
}

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function cleanMessage(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const cleaned = value
    .replace(/https?:\/\/\S+/gi, "[url]")
    .replace(/(?:token|secret|api[_ -]?key)\s*[=:]\s*\S+/gi, "[redacted]")
    .replace(/[\r\n\t]+/g, " ")
    .trim()
    .slice(0, 160);
  return cleaned || undefined;
}

type QueryResult = {
  query: string;
  httpStatus: number;
  searchOk: boolean;
  resultCount: number;
  mappedResultCount: number;
  results: Array<{
    kitsuId: string;
    title: string;
    anilistIds: string[];
  }>;
  error?: string;
};

async function searchKitsu(query: string): Promise<QueryResult> {
  const url = new URL(KITSU_API);
  url.searchParams.set("filter[text]", query);
  url.searchParams.set("page[limit]", "5");
  url.searchParams.set("include", "mappings");

  try {
    const response = await fetch(url, {
      method: "GET",
      headers: {
        Accept: "application/vnd.api+json",
        "User-Agent": "KairoAnime/0.1 (+https://github.com/UnpainLlama/kairo)",
      },
      signal: AbortSignal.timeout(12_000),
    });
    const raw = await response.text();
    if (!response.ok) {
      let detail: unknown;
      try {
        detail = JSON.parse(raw);
      } catch {
        detail = raw;
      }
      const errors = asArray(asObject(detail).errors);
      const firstError = asObject(errors[0]);
      const message = cleanMessage(firstError.detail ?? firstError.title ?? raw);
      return {
        query,
        httpStatus: response.status,
        searchOk: false,
        resultCount: 0,
        mappedResultCount: 0,
        results: [],
        ...(message ? { error: message } : {}),
      };
    }

    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      return {
        query,
        httpStatus: response.status,
        searchOk: false,
        resultCount: 0,
        mappedResultCount: 0,
        results: [],
        error: "Kitsu returned a non-JSON response.",
      };
    }

    const root = asObject(payload);
    const animeRecords = asArray(root.data);
    const included = asArray(root.included);
    const includedMappings = included.filter((item) => asObject(item).type === "mappings");

    const results = animeRecords.slice(0, 5).map((item) => {
      const anime = asObject(item);
      const attributes = asObject(anime.attributes);
      const relationships = asObject(anime.relationships);
      const mappingRelationship = asObject(relationships.mappings);
      const mappingRefs = asArray(mappingRelationship.data)
        .map((entry) => asObject(entry))
        .filter((entry) => entry.type === "mappings")
        .map((entry) => String(entry.id ?? ""));
      const relatedMappings = includedMappings.filter((entry) => {
        const mapping = asObject(entry);
        const mappingId = String(mapping.id ?? "");
        const mappingAnimeRelationship = asObject(asObject(mapping.relationships).item);
        const relatedAnime = asObject(mappingAnimeRelationship.data);
        return mappingRefs.includes(mappingId) || String(relatedAnime.id ?? "") === String(anime.id ?? "");
      });

      const anilistIds = [...new Set(relatedMappings
        .map((entry) => asObject(asObject(entry).attributes))
        .filter((mapping) => String(mapping.externalSite ?? "").toLowerCase().includes("anilist"))
        .map((mapping) => String(mapping.externalId ?? "").trim())
        .filter((id) => /^\d+$/.test(id)))];

      const titles = asObject(attributes.titles);
      const title = String(
        attributes.canonicalTitle ??
        titles.en ??
        titles.en_jp ??
        titles.ja_jp ??
        anime.id ??
        "Untitled",
      );

      return {
        kitsuId: String(anime.id ?? ""),
        title,
        anilistIds,
      };
    });

    return {
      query,
      httpStatus: response.status,
      searchOk: true,
      resultCount: animeRecords.length,
      mappedResultCount: results.filter((item) => item.anilistIds.length > 0).length,
      results,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Kitsu request failed.";
    return {
      query,
      httpStatus: 0,
      searchOk: false,
      resultCount: 0,
      mappedResultCount: 0,
      results: [],
      error: cleanMessage(message) ?? "Kitsu request failed.",
    };
  }
}

export async function runKitsuProbe(): Promise<Response> {
  const tests = await Promise.all(KITSU_PROBE_QUERIES.map((query) => searchKitsu(query)));
  const searchesSucceeded = tests.filter((test) => test.searchOk).length;
  const resultsWithAniListMapping = tests.reduce((total, test) => total + test.mappedResultCount, 0);
  const success = searchesSucceeded === KITSU_PROBE_QUERIES.length && resultsWithAniListMapping > 0;

  return new Response(JSON.stringify({
    success,
    data: {
      provider: "Kitsu",
      runtime: "Cloudflare Worker",
      endpoint: KITSU_API,
      include: "mappings",
      summary: {
        searchesAttempted: KITSU_PROBE_QUERIES.length,
        searchesSucceeded,
        resultsWithAniListMapping,
        mappingUsable: resultsWithAniListMapping > 0,
      },
      tests,
    },
  }), {
    status: success ? 200 : 502,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
