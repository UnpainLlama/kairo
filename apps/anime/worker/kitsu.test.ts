import { afterEach, describe, expect, it, vi } from "vitest";
import { handleKitsuRequest } from "./kitsu";

afterEach(() => {
  vi.unstubAllGlobals();
});

function kitsuResponse(data: unknown, included: unknown[] = [], meta: Record<string, unknown> = {}) {
  return new Response(JSON.stringify({
    data,
    included,
    meta: { count: 87, ...meta },
    links: { next: "https://kitsu.io/api/edge/anime?page%5Boffset%5D=20" },
  }), {
    status: 200,
    headers: { "Content-Type": "application/vnd.api+json" },
  });
}

function sampleAnime(id = "11") {
  return {
    id,
    type: "anime",
    attributes: {
      canonicalTitle: "Naruto",
      titles: { en: "Naruto", en_jp: "NARUTO", ja_jp: "ナルト" },
      synopsis: "A young ninja seeks recognition.",
      posterImage: { large: "https://media.kitsu.io/naruto.jpg" },
      coverImage: { large: "https://media.kitsu.io/naruto-cover.jpg" },
      averageRating: "80.12",
      userCount: 900000,
      startDate: "2002-10-03",
      status: "finished",
      episodeCount: 220,
      episodeLength: 23,
      subtype: "TV",
    },
    relationships: {
      mappings: { data: [
        { type: "mappings", id: "mapping-1" },
        { type: "mappings", id: "mapping-mal" },
        { type: "mappings", id: "mapping-anidb" },
      ] },
      categories: { data: [{ type: "categories", id: "category-1" }] },
    },
  };
}

function includedRecords() {
  return [
    {
      id: "mapping-1",
      type: "mappings",
      attributes: { externalSite: "anilist/anime", externalId: "20" },
    },
    {
      id: "mapping-mal",
      type: "mappings",
      attributes: { externalSite: "myanimelist/anime", externalId: "20" },
    },
    {
      id: "mapping-anidb",
      type: "mappings",
      attributes: { externalSite: "anidb", externalId: "1" },
    },
    {
      id: "category-1",
      type: "categories",
      attributes: { title: "Action", slug: "action" },
    },
  ];
}

describe("Kitsu catalogue adapter", () => {
  it("searches Kitsu and returns Kitsu IDs with separate AniList playback mappings", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.origin).toBe("https://kitsu.io");
      expect(url.pathname).toBe("/api/edge/anime");
      expect(url.searchParams.get("filter[text]")).toBe("naruto");
      expect(url.searchParams.get("page[limit]")).toBe("20");
      expect(url.searchParams.get("include")).toBe("mappings,categories");
      return kitsuResponse([sampleAnime()], includedRecords());
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleKitsuRequest(
      new Request("https://anime.example/api/anime/search?query=naruto&page=1&per_page=24"),
    );
    const body = await response?.json() as {
      success: boolean;
      data: {
        page: number;
        perPage: number;
        hasNextPage: boolean;
        results: Array<{
          id: string;
          anilistId: string;
          title: { english: string; romaji: string; native: string };
          score: number;
          genres: string[];
        }>;
      };
    };

    expect(response?.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data).toMatchObject({
      page: 1,
      perPage: 20,
      hasNextPage: true,
      results: [{
        id: "11",
        anilistId: "20",
        title: { english: "Naruto", romaji: "NARUTO", native: "ナルト" },
        score: 80.12,
        genres: ["Action"],
        format: "TV",
        status: "FINISHED",
        episodes: 220,
        season: "FALL",
        seasonYear: 2002,
      }],
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("applies the same validated catalogue filters to search requests", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.searchParams.get("filter[text]")).toBe("frieren");
      expect(url.searchParams.get("filter[categories]")).toBe("sci-fi");
      expect(url.searchParams.get("filter[seasonYear]")).toBe("2026");
      expect(url.searchParams.get("filter[season]")).toBe("spring");
      expect(url.searchParams.get("filter[subtype]")).toBe("movie");
      expect(url.searchParams.get("filter[status]")).toBe("current");
      expect(url.searchParams.get("sort")).toBe("ratingRank");
      return kitsuResponse([]);
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleKitsuRequest(new Request(
      "https://anime.example/api/anime/search?query=frieren&genre=Sci-Fi&year=2026&season=SPRING&format=MOVIE&status=RELEASING&sort=SCORE_DESC",
    ));
    expect(response?.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("uses the exact AniList mapping only when it is connected to the anime record", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => kitsuResponse([sampleAnime()], [
      {
        id: "unrelated-mapping",
        type: "mappings",
        attributes: { externalSite: "anilist/anime", externalId: "999" },
      },
    ])));
    const response = await handleKitsuRequest(
      new Request("https://anime.example/api/anime/search?query=naruto"),
    );
    const body = await response?.json() as { data: { results: Array<Record<string, unknown>> } };
    expect(response?.status).toBe(200);
    expect(body.data.results[0]).not.toHaveProperty("anilistId");
  });

  it("loads a Kitsu detail record with its mapping", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/edge/anime/11");
      expect(url.searchParams.get("include")).toBe("mappings,categories");
      return kitsuResponse(sampleAnime(), includedRecords());
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleKitsuRequest(new Request("https://anime.example/api/anime/detail/11"));
    const body = await response?.json() as { data: Record<string, unknown> };
    expect(response?.status).toBe(200);
    expect(body.data).toMatchObject({ id: "11", anilistId: "20", malId: "20", anidbId: "1", mappingSource: "kitsu" });
  });


  it("fills missing external IDs through ARM on Kitsu detail requests", async () => {
    const mockFetch = vi.fn()
      .mockImplementationOnce(async () => kitsuResponse(sampleAnime("46474"), []))
      .mockImplementationOnce(async (input: RequestInfo | URL) => {
        const url = new URL(String(input));
        expect(url.origin).toBe("https://arm.haglund.dev");
        expect(url.searchParams.get("source")).toBe("kitsu");
        expect(url.searchParams.get("id")).toBe("46474");
        return Response.json({ anilist: 154587, myanimelist: 52991, anidb: 17431 });
      });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleKitsuRequest(new Request("https://anime.example/api/anime/detail/46474"));
    const body = await response?.json() as { data: Record<string, unknown> };
    expect(response?.status).toBe(200);
    expect(body.data).toMatchObject({
      id: "46474",
      anilistId: "154587",
      malId: "52991",
      anidbId: "17431",
      mappingSource: "arm",
    });
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("translates catalogue filters and sorts to Kitsu JSON:API query parameters", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.searchParams.get("filter[categories]")).toBe("sci-fi");
      expect(url.searchParams.get("filter[seasonYear]")).toBe("2026");
      expect(url.searchParams.get("filter[season]")).toBe("spring");
      expect(url.searchParams.get("filter[subtype]")).toBe("movie");
      expect(url.searchParams.get("filter[status]")).toBe("current");
      expect(url.searchParams.get("sort")).toBe("ratingRank");
      return kitsuResponse([]);
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleKitsuRequest(new Request(
      "https://anime.example/api/anime/browse?genre=Sci-Fi&year=2026&season=SPRING&format=MOVIE&status=RELEASING&sort=SCORE_DESC",
    ));
    expect(response?.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("uses Kitsu status and ranking filters for browse collections", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.searchParams.get("filter[status]")).toBe("upcoming");
      expect(url.searchParams.get("sort")).toBe("startDate");
      return kitsuResponse([]);
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleKitsuRequest(new Request("https://anime.example/api/anime/browse/upcoming"));
    expect(response?.status).toBe(200);
  });

  it("maps second-page requests to Kitsu offset pagination", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.searchParams.get("page[limit]")).toBe("20");
      expect(url.searchParams.get("page[offset]")).toBe("20");
      return kitsuResponse([]);
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleKitsuRequest(new Request(
      "https://anime.example/api/anime/search?query=naruto&page=2&per_page=24",
    ));
    expect(response?.status).toBe(200);
  });

  it("validates search, pagination and filters before contacting Kitsu", async () => {
    const mockFetch = vi.fn(async () => kitsuResponse([]));
    vi.stubGlobal("fetch", mockFetch);

    const invalidQuery = await handleKitsuRequest(new Request("https://anime.example/api/anime/search?query=a"));
    const invalidPage = await handleKitsuRequest(new Request("https://anime.example/api/anime/search?query=naruto&page=0"));
    const invalidSeason = await handleKitsuRequest(new Request("https://anime.example/api/anime/seasonal?season=MONSOON"));
    expect(invalidQuery?.status).toBe(400);
    expect(invalidPage?.status).toBe(400);
    expect(invalidSeason?.status).toBe(400);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("returns a clear rate-limit response and preserves Retry-After", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(
      JSON.stringify({ errors: [{ title: "Too Many Requests" }] }),
      { status: 429, headers: { "Retry-After": "30" } },
    )));
    const response = await handleKitsuRequest(new Request("https://anime.example/api/anime/search?query=naruto"));
    const body = await response?.json() as { error: { code: string } };
    expect(response?.status).toBe(429);
    expect(response?.headers.get("Retry-After")).toBe("30");
    expect(body.error.code).toBe("KITSU_RATE_LIMITED");
  });

  it("returns null for episode and stream routes so the Miruro adapter can handle them", async () => {
    const request = new Request("https://anime.example/api/anime/episodes/20");
    expect(await handleKitsuRequest(request)).toBeNull();
  });
});
