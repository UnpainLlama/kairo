import { afterEach, describe, expect, it, vi } from "vitest";
import { handleAnimeScheduleRequest } from "./animeschedule";

afterEach(() => {
  vi.unstubAllGlobals();
});

const env = {
  ANIMESCHEDULE_API_TOKEN: "test-application-token",
  ANIMESCHEDULE_CATALOGUE_ENABLED: "true",
};

function sampleAnime(id = "21", route = "one-piece") {
  return {
    id: "as-" + id,
    route,
    title: route === "one-piece" ? "ONE PIECE" : route.toUpperCase(),
    year: 1999,
    season: { title: "Fall 1999", year: 1999, season: "Fall", route: "fall-1999" },
    status: "Ongoing",
    description: "<p>A pirate adventure.</p>",
    episodes: 0,
    lengthMin: 24,
    mediaTypes: [{ name: "TV", route: "tv" }],
    genres: [{ name: "Action", route: "action" }, { name: "Adventure", route: "adventure" }],
    studios: [{ name: "Toei Animation", route: "toei-animation" }],
    imageVersionRoute: "anime/" + route + "/poster.webp",
    stats: { averageScore: 86.4, trackedCount: 120000 },
    names: { english: route === "one-piece" ? "One Piece" : route, romaji: route === "one-piece" ? "ONE PIECE" : route.toUpperCase(), native: "ワンピース", synonyms: [] },
    websites: {
      aniList: "https://anilist.co/anime/" + id,
      mal: "https://myanimelist.net/anime/" + id + "/" + route,
      anidb: "https://anidb.net/anime/" + (Number(id) + 1),
      kitsu: "https://kitsu.io/anime/12",
    },
  };
}

describe("AnimeSchedule API adapter", () => {
  it("keeps the provider disabled until the explicit feature flag is enabled", async () => {
    const mockFetch = vi.fn();
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleAnimeScheduleRequest(
      new Request("https://anime.example/api/anime/animeschedule/catalogue"),
      { ...env, ANIMESCHEDULE_CATALOGUE_ENABLED: "false" },
    );
    const body = await response?.json() as { error: { code: string } };

    expect(response?.status).toBe(503);
    expect(body.error.code).toBe("ANIMESCHEDULE_DISABLED");
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("authenticates catalogue requests and normalizes AnimeSchedule IDs, artwork and metadata", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      if (url.hostname === "graphql.anilist.co") {
        return Response.json({ data: { byAniList: { media: [{ id: 21, idMal: 21, countryOfOrigin: "JP" }] } } });
      }
      expect(url.origin).toBe("https://animeschedule.net");
      expect(url.pathname).toBe("/api/v3/anime");
      expect(url.searchParams.get("q")).toBe("one piece");
      expect(url.searchParams.get("page")).toBe("2");
      expect(url.searchParams.get("genres")).toBe("action");
      expect(url.searchParams.get("years")).toBe("1999");
      expect(url.searchParams.get("seasons")).toBe("fall");
      expect(url.searchParams.get("airing-statuses")).toBe("ongoing");
      expect(url.searchParams.get("media-types")).toBe("tv");
      expect(url.searchParams.get("st")).toBe("score");
      const headers = new Headers(init?.headers);
      expect(headers.get("Authorization")).toBe("Bearer test-application-token");
      return Response.json({ data: { anime: [sampleAnime()], page: 2, total: 19 } });
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleAnimeScheduleRequest(
      new Request("https://anime.example/api/anime/animeschedule/catalogue?q=one%20piece&page=2&genre=Action&year=1999&season=FALL&status=RELEASING&format=TV&sort=SCORE_DESC"),
      env,
    );
    const body = await response?.json() as {
      success: boolean;
      data: {
        page: number;
        perPage: number;
        total?: number;
        hasNextPage: boolean;
        results: Array<Record<string, unknown>>;
      };
    };

    expect(response?.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data).toMatchObject({
      page: 2,
      perPage: 18,
      hasNextPage: false,
      results: [{
        id: "one-piece",
        anilistId: "21",
        malId: "21",
        anidbId: "22",
        kitsuId: "12",
        mappingSource: "animeschedule",
        title: { english: "One Piece", romaji: "ONE PIECE", native: "ワンピース", userPreferred: "ONE PIECE" },
        coverImage: "https://img.animeschedule.net/production/assets/public/img/anime/one-piece/poster.webp",
        format: "TV",
        status: "RELEASING",
        episodes: 0,
        duration: 24,
        averageScore: 86.4,
        popularity: 120000,
        genres: ["Action", "Adventure"],
        studios: ["Toei Animation"],
        season: "Fall",
        seasonYear: 1999,
        year: 1999,
        siteUrl: "https://animeschedule.net/anime/one-piece",
      }],
    });
    expect(mockFetch).toHaveBeenCalledTimes(2);
  });

  it("fills missing catalogue posters with confident TMDB artwork when configured", async () => {
    const anime = { ...sampleAnime("1234"), imageVersionRoute: undefined };
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      if (url.hostname === "animeschedule.net") {
        return Response.json({ data: { anime: [anime], page: 1, total: 1 } });
      }
      if (url.hostname === "graphql.anilist.co") {
        return Response.json({ data: { byAniList: { media: [{ id: 1234, idMal: 1234, countryOfOrigin: "JP" }] } } });
      }
      if (url.hostname === "api.themoviedb.org" && url.pathname === "/3/search/tv") {
        expect(url.searchParams.get("query")).toBe("One Piece");
        expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer tmdb-test-token");
        return Response.json({ results: [{
          id: 1234,
          name: "One Piece",
          original_name: "ワンピース",
          first_air_date: "1999-10-20",
          poster_path: "/one-piece-poster.jpg",
          backdrop_path: "/one-piece-backdrop.jpg",
          adult: false,
          vote_count: 100,
          vote_average: 8.5,
        }] });
      }
      if (url.hostname === "api.themoviedb.org" && url.pathname === "/3/tv/1234") {
        return Response.json({
          first_air_date: "1999-10-20",
          overview: "A pirate adventure.",
          vote_average: 8.5,
          genres: [{ name: "Action" }],
          number_of_episodes: 0,
        });
      }
      throw new Error("Unexpected URL: " + url.toString());
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleAnimeScheduleRequest(
      new Request("https://anime.example/api/anime/animeschedule/catalogue?q=one%20piece&page=1"),
      { ...env, TMDB_ACCESS_TOKEN: "tmdb-test-token" },
    );
    const body = await response?.json() as { data: { results: Array<Record<string, unknown>> } };

    expect(response?.status).toBe(200);
    expect(body.data.results[0]).toMatchObject({
      id: "one-piece",
      coverImage: "https://image.tmdb.org/t/p/w500/one-piece-poster.jpg",
      bannerImage: "https://image.tmdb.org/t/p/w1280/one-piece-backdrop.jpg",
    });
    expect(mockFetch).toHaveBeenCalledTimes(4);
  });

  it("uses reverse sorting for newest release-date collections", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.searchParams.get("st")).toBe("releaseDate");
      expect(url.searchParams.get("reverse")).toBe("1");
      return Response.json({ data: { anime: [], page: 1, amount: 0 } });
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleAnimeScheduleRequest(
      new Request("https://anime.example/api/anime/animeschedule/catalogue?sort=START_DATE_DESC&page=1"),
      env,
    );
    expect(response?.status).toBe(200);
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("loads a title by the AnimeSchedule route slug", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      if (url.hostname === "graphql.anilist.co") {
        return Response.json({ data: { byAniList: { media: [{ id: 2233, idMal: 2233, countryOfOrigin: "JP" }] } } });
      }
      expect(url.pathname).toBe("/api/v3/anime/one-piece");
      expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer test-application-token");
      return Response.json({ data: sampleAnime("2233") });
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleAnimeScheduleRequest(
      new Request("https://anime.example/api/anime/animeschedule/detail/one-piece"),
      env,
    );
    const body = await response?.json() as { data: Record<string, unknown> };

    expect(response?.status).toBe(200);
    expect(body.data).toMatchObject({ id: "one-piece", anilistId: "2233", kitsuId: "12", countryOfOrigin: "JP" });
  });

  it("requests the correct week and Johannesburg timezone for the timetable", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.hostname === "graphql.anilist.co") {
        return Response.json({ data: { byAniList: { media: [{ id: 3344, idMal: 3344, countryOfOrigin: "JP" }] } } });
      }
      if (url.pathname === "/api/v3/anime/one-piece") {
        return Response.json({ data: sampleAnime("3344") });
      }
      expect(url.pathname).toBe("/api/v3/timetables/sub");
      expect(url.searchParams.get("year")).toBe("2026");
      expect(url.searchParams.get("week")).toBe("49");
      expect(url.searchParams.get("tz")).toBe("Africa/Johannesburg");
      return Response.json({ data: [{
        title: "One Piece",
        route: "one-piece",
        episodeDate: "2026-12-01T19:00:00+02:00",
        episodeNumber: 1150,
        airType: "sub",
        airingStatus: "unaired",
        donghua: false,
        imageVersionRoute: "anime/one-piece/poster.webp",
      }] });
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleAnimeScheduleRequest(
      new Request("https://anime.example/api/anime/animeschedule/timetables/sub?year=2026&week=49&tz=Africa%2FJohannesburg"),
      env,
    );
    const body = await response?.json() as { data: { airType: string; timezone: string; events: Array<Record<string, unknown>> } };

    expect(response?.status).toBe(200);
    expect(body.data).toMatchObject({
      airType: "sub",
      timezone: "Africa/Johannesburg",
      events: [{
        id: "one-piece",
        title: "One Piece",
        episodeNumber: 1150,
        airingStatus: "unaired",
        coverImage: "https://img.animeschedule.net/production/assets/public/img/anime/one-piece/poster.webp",
      }],
    });
  });

  it("keeps only Japanese-origin anime and excludes Chinese donghua from catalogue results", async () => {
    const japanese = sampleAnime("8451", "japanese-series");
    const chinese = sampleAnime("8452", "chinese-series");
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.hostname === "graphql.anilist.co") {
        return Response.json({ data: { byAniList: { media: [
          { id: 8451, idMal: 8451, countryOfOrigin: "JP" },
          { id: 8452, idMal: 8452, countryOfOrigin: "CN" },
        ] } } });
      }
      return Response.json({ data: { anime: [japanese, chinese], page: 1, total: 2 } });
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleAnimeScheduleRequest(
      new Request("https://anime.example/api/anime/animeschedule/catalogue?page=1"),
      env,
    );
    const body = await response?.json() as { data: { results: Array<Record<string, unknown>>; total?: number } };

    expect(response?.status).toBe(200);
    expect(body.data.results).toHaveLength(1);
    expect(body.data.results[0]).toMatchObject({ id: "japanese-series", anilistId: "8451", countryOfOrigin: "JP" });
    expect(body.data.total).toBeUndefined();
  });

  it("keeps the catalogue available when AniList cannot verify missing country metadata", async () => {
    const unknownOrigin = sampleAnime("7301", "unknown-origin-series");
    const knownChinese = { ...sampleAnime("7302", "known-chinese-series"), countryOfOrigin: "CN" };
    const donghua = { ...sampleAnime("7303", "explicit-donghua"), donghua: true };
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.hostname === "graphql.anilist.co") {
        return Response.json({
          data: null,
          errors: [{ message: "AniList is temporarily unavailable.", status: 403 }],
        }, { status: 403 });
      }
      return Response.json({ data: { anime: [unknownOrigin, knownChinese, donghua], page: 1, total: 3 } });
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleAnimeScheduleRequest(
      new Request("https://anime.example/api/anime/animeschedule/catalogue?q=origin-outage-check&page=1"),
      env,
    );
    const body = await response?.json() as { data: { results: Array<Record<string, unknown>> } };

    expect(response?.status).toBe(200);
    expect(body.data.results).toHaveLength(1);
    expect(body.data.results[0]).toMatchObject({ id: "unknown-origin-series", donghua: false });
    expect(body.data.results[0]?.countryOfOrigin).toBeUndefined();
  });

  it("builds a newest-first Sub feed with metadata and page navigation", async () => {
    const newest = new Date(Date.now() - 30 * 60 * 1000).toISOString();
    const previous = new Date(Date.now() - 90 * 60 * 1000).toISOString();
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.hostname === "graphql.anilist.co") {
        return Response.json({ data: { byAniList: { media: [{ id: 95611, idMal: 95611, countryOfOrigin: "JP" }] } } });
      }
      if (url.pathname === "/api/v3/anime/one-piece") {
        return Response.json({ data: sampleAnime("95611") });
      }
      expect(url.pathname).toBe("/api/v3/timetables/sub");
      expect(url.searchParams.get("tz")).toBe("Africa/Johannesburg");
      return Response.json({ data: [
        {
          title: "One Piece", route: "one-piece", episodeDate: newest, episodeNumber: 1150,
          airType: "sub", airingStatus: "aired", donghua: false,
          imageVersionRoute: "anime/one-piece/poster.webp",
          mediaTypes: [{ name: "TV" }], year: 1999,
        },
        {
          title: "One Piece", route: "one-piece", episodeDate: previous, episodeNumber: 1149,
          airType: "sub", airingStatus: "aired", donghua: false,
          imageVersionRoute: "anime/one-piece/poster.webp",
          mediaTypes: [{ name: "TV" }], year: 1999,
        },
      ] });
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleAnimeScheduleRequest(
      new Request("https://anime.example/api/anime/animeschedule/latest-episodes?airType=sub&page=2&limit=1&tz=Africa%2FJohannesburg"),
      env,
    );
    const body = await response?.json() as { data: {
      airType: string; page: number; perPage: number; total: number; totalPages: number;
      hasNextPage: boolean; episodes: Array<Record<string, unknown>>;
    } };

    expect(response?.status).toBe(200);
    expect(body.data).toMatchObject({
      airType: "sub", page: 2, perPage: 1, total: 2, totalPages: 2, hasNextPage: false,
      episodes: [{
        id: "one-piece", route: "one-piece", title: "One Piece", episodeNumber: 1149,
        airType: "sub", airingStatus: "aired", format: "TV", year: 1999,
      }],
    });
  });

  it("loads Dub updates from the separate AnimeSchedule dub timetable", async () => {
    const airedDate = new Date(Date.now() - 25 * 60 * 1000).toISOString();
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.hostname === "graphql.anilist.co") {
        return Response.json({ data: { byAniList: { media: [{ id: 96611, idMal: 96611, countryOfOrigin: "JP" }] } } });
      }
      if (url.pathname === "/api/v3/anime/dub-series") {
        return Response.json({ data: sampleAnime("96611", "dub-series") });
      }
      expect(url.pathname).toBe("/api/v3/timetables/dub");
      expect(url.searchParams.get("tz")).toBe("Africa/Johannesburg");
      return Response.json({ data: [{
        title: "Dub Series", route: "dub-series", episodeDate: airedDate, episodeNumber: 8,
        airType: "dub", airingStatus: "aired", donghua: false,
        imageVersionRoute: "anime/dub-series/poster.webp",
      }] });
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleAnimeScheduleRequest(
      new Request("https://anime.example/api/anime/animeschedule/latest-episodes?airType=dub&page=1&limit=12&tz=Africa%2FJohannesburg"),
      env,
    );
    const body = await response?.json() as { data: { airType: string; episodes: Array<Record<string, unknown>> } };

    expect(response?.status).toBe(200);
    expect(body.data.airType).toBe("dub");
    expect(body.data.episodes).toHaveLength(1);
    expect(body.data.episodes[0]).toMatchObject({ route: "dub-series", episodeNumber: 8, airType: "dub" });
  });

  it("serves homepage hero artwork from TMDB instead of AnimeSchedule images", async () => {
    const heroAnime = {
      ...sampleAnime("97771", "tmdb-hero-series"),
      names: { english: "One Piece", romaji: "ONE PIECE", native: "ワンピース" },
      bannerImage: "anime/should-not-be-used.webp",
    };
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      if (url.hostname === "graphql.anilist.co") {
        return Response.json({ data: { byAniList: { media: [{ id: 97771, idMal: 97771, countryOfOrigin: "JP" }] } } });
      }
      if (url.hostname === "animeschedule.net") {
        expect(url.pathname).toBe("/api/v3/anime/tmdb-hero-series");
        return Response.json({ data: heroAnime });
      }
      if (url.hostname === "api.themoviedb.org" && url.pathname === "/3/search/tv") {
        expect(url.searchParams.get("query")).toBe("One Piece");
        expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer tmdb-test-token");
        return Response.json({ results: [{
          id: 97771,
          name: "One Piece",
          original_name: "ワンピース",
          first_air_date: "1999-10-20",
          poster_path: "/one-piece-poster.jpg",
          backdrop_path: "/tmdb-one-piece-backdrop.jpg",
          adult: false,
          vote_count: 100,
          vote_average: 8.5,
        }] });
      }
      if (url.hostname === "api.themoviedb.org" && url.pathname === "/3/tv/97771") {
        return Response.json({
          first_air_date: "1999-10-20",
          overview: "A pirate adventure.",
          vote_average: 8.5,
          genres: [{ name: "Action" }],
          number_of_episodes: 0,
        });
      }
      throw new Error("Unexpected URL: " + url.toString());
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleAnimeScheduleRequest(
      new Request("https://anime.example/api/anime/animeschedule/hero/tmdb-hero-series"),
      { ...env, TMDB_ACCESS_TOKEN: "tmdb-test-token" },
    );
    const body = await response?.json() as { data: Record<string, unknown> };

    expect(response?.status).toBe(200);
    expect(body.data).toMatchObject({
      id: "tmdb-hero-series",
      heroArtworkProvider: "tmdb",
      bannerImage: "https://image.tmdb.org/t/p/w1280/tmdb-one-piece-backdrop.jpg",
    });
    expect(body.data.bannerImage).not.toBe("https://img.animeschedule.net/production/assets/public/img/anime/should-not-be-used.webp");
  });

  it("validates filters before making an upstream request", async () => {
    const mockFetch = vi.fn();
    vi.stubGlobal("fetch", mockFetch);

    const invalidPage = await handleAnimeScheduleRequest(
      new Request("https://anime.example/api/anime/animeschedule/catalogue?page=0"),
      env,
    );
    const invalidSeason = await handleAnimeScheduleRequest(
      new Request("https://anime.example/api/anime/animeschedule/catalogue?season=monsoon"),
      env,
    );
    const invalidTimezone = await handleAnimeScheduleRequest(
      new Request("https://anime.example/api/anime/animeschedule/timetable?tz=Not%2FATimezone"),
      env,
    );

    expect(invalidPage?.status).toBe(400);
    expect(invalidSeason?.status).toBe(400);
    expect(invalidTimezone?.status).toBe(400);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("preserves AnimeSchedule rate-limit responses and retry hints", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", {
      status: 429,
      headers: { "Retry-After": "45" },
    })));

    const response = await handleAnimeScheduleRequest(
      new Request("https://anime.example/api/anime/animeschedule/catalogue?q=naruto"),
      env,
    );
    const body = await response?.json() as { error: { code: string } };

    expect(response?.status).toBe(429);
    expect(response?.headers.get("Retry-After")).toBe("45");
    expect(body.error.code).toBe("ANIMESCHEDULE_RATE_LIMITED");
  });

  it("provides a non-secret configuration status endpoint", async () => {
    const response = await handleAnimeScheduleRequest(
      new Request("https://anime.example/api/anime/animeschedule/status"),
      env,
    );
    const body = await response?.json() as { data: { enabled: boolean; configured: boolean; tmdbConfigured: boolean } };

    expect(response?.status).toBe(200);
    expect(body.data).toEqual({ enabled: true, configured: true, tmdbConfigured: false, countryOfOriginProvider: "animeschedule+anilist-optional", countryOfOriginPolicy: "exclude-known-non-jp-and-explicit-donghua", latestEpisodesProvider: "animeschedule-sub-dub-timetables", heroArtworkProvider: "tmdb" });
  });
});
