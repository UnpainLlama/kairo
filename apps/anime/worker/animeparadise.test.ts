import { afterEach, describe, expect, it, vi } from "vitest";
import { handleAnimeParadiseRequest } from "./animeparadise";

afterEach(() => {
  vi.unstubAllGlobals();
});

function kitsuDetailResponse() {
  return Response.json({
    data: {
      id: "11",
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
          { type: "mappings", id: "mapping-anilist" },
          { type: "mappings", id: "mapping-mal" },
          { type: "mappings", id: "mapping-anidb" },
        ] },
        categories: { data: [] },
      },
    },
    included: [
      { id: "mapping-anilist", type: "mappings", attributes: { externalSite: "anilist/anime", externalId: "20" } },
      { id: "mapping-mal", type: "mappings", attributes: { externalSite: "myanimelist/anime", externalId: "20" } },
      { id: "mapping-anidb", type: "mappings", attributes: { externalSite: "anidb/anime", externalId: "21" } },
    ],
  }, { headers: { "Content-Type": "application/vnd.api+json" } });
}

function kitsuDetailWithoutMappingsResponse() {
  return Response.json({
    data: {
      id: "13",
      type: "anime",
      attributes: {
        canonicalTitle: "Naruto",
        titles: { en: "Naruto", en_jp: "NARUTO", ja_jp: "ナルト" },
        startDate: "2002-10-03",
        episodeCount: 220,
        episodeLength: 23,
        subtype: "TV",
      },
      relationships: { mappings: { data: [] }, categories: { data: [] } },
    },
    included: [],
  }, { headers: { "Content-Type": "application/vnd.api+json" } });
}

describe("AnimeParadise independent playback adapter", () => {
  it("matches a Kitsu title and returns provider-native episode IDs", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.hostname === "kitsu.io") return kitsuDetailResponse();
      if (url.hostname === "api.tenrai.org" && url.pathname === "/v1/anime/20/episodes") {
        return Response.json({
          data: [{
            mal_id: 1,
            title: "Enter: Naruto Uzumaki!",
            synopsis: "Naruto introduces himself to the village.",
            images: { webp: { image_url: "https://cdn.myanimelist.net/episodes/naruto-1.webp" } },
          }],
          pagination: { current_page: 1, last_visible_page: 1, has_next_page: false, items: { per_page: 100, total: 220, count: 100 } },
        });
      }
      if (url.hostname === "api.animeparadise.moe" && url.pathname === "/search") {
        expect(url.searchParams.get("q")).toBe("Naruto");
        return Response.json({
          data: [{ _id: "ap-naruto", title: "Naruto", year: 2002 }],
        });
      }
      if (url.hostname === "api.animeparadise.moe" && url.pathname === "/anime/ap-naruto/episode") {
        return Response.json({
          data: [
            { uid: "naruto-ep-1", number: "1", title: "Enter: Naruto Uzumaki!" },
            { uid: "naruto-ep-2", number: "2", title: "My Name Is Konohamaru!" },
          ],
        });
      }
      throw new Error("Unexpected URL: " + url.toString());
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleAnimeParadiseRequest(
      new Request("https://anime.example/api/anime/episodes/11"),
    );
    const body = await response?.json() as {
      success: boolean;
      data: { provider: string; episodeProvider: string; mediaId: string; mappingSource: string; episodes: Array<{ id: string; number: number; synopsis?: string; imageUrl?: string; animeParadiseEpisodeId?: string }> };
    };

    expect(response?.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data).toMatchObject({
      provider: "zokoanime",
      episodeProvider: "tenrai",
      mediaId: "ap-naruto",
      mappingSource: "kitsu",
      episodes: [
        {
          id: "mal-episode-1",
          number: 1,
          synopsis: "Naruto introduces himself to the village.",
          imageUrl: "https://cdn.myanimelist.net/episodes/naruto-1.webp",
          animeParadiseEpisodeId: "naruto-ep-1",
        },
      ],
    });
    expect(mockFetch).toHaveBeenCalledTimes(5);
  });

  it("does not require an AniList cross-reference to find playback", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.hostname === "kitsu.io") return kitsuDetailWithoutMappingsResponse();
      if (url.hostname === "arm.haglund.dev") return new Response("ARM temporarily unavailable", { status: 503 });
      if (url.hostname === "api.animeparadise.moe" && url.pathname === "/search") {
        return Response.json({ data: [{ _id: "ap-naruto-no-anilist", title: "Naruto", year: 2002 }] });
      }
      if (url.hostname === "api.animeparadise.moe" && url.pathname === "/anime/ap-naruto-no-anilist/episode") {
        return Response.json({ data: [{ uid: "naruto-no-anilist-ep-1", number: "1", title: "Episode 1" }] });
      }
      throw new Error("Unexpected URL: " + url.toString());
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleAnimeParadiseRequest(
      new Request("https://anime.example/api/anime/episodes/13"),
    );
    const body = await response?.json() as {
      success: boolean;
      data: { provider: string; mappingSource: string; episodes: Array<{ id: string }> };
    };

    expect(response?.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.provider).toBe("animeparadise");
    expect(body.data.mappingSource).toBe("unmapped");
    expect(body.data.episodes[0]?.id).toBe("naruto-no-anilist-ep-1");
    expect(mockFetch.mock.calls.some(([input]) => String(input).includes("graphql.anilist.co"))).toBe(false);
  });

  it("resolves AnimeParadise episodes directly from an AnimeSchedule slug without requiring a Kitsu ID", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.hostname === "graphql.anilist.co") {
        return Response.json({ data: { byAniList: { media: [{ id: 21, countryOfOrigin: "JP" }] } } });
      }
      if (url.hostname === "animeschedule.net" && url.pathname === "/api/v3/anime/one-piece") {
        return Response.json({
          data: {
            id: "schedule-1",
            route: "one-piece",
            title: "ONE PIECE",
            year: 1999,
            episodes: 0,
            mediaTypes: [{ name: "TV", route: "tv" }],
            names: { english: "One Piece", romaji: "ONE PIECE", native: "ワンピース" },
            websites: { aniList: "https://anilist.co/anime/21" },
          },
        });
      }
      if (url.hostname === "api.animeparadise.moe" && url.pathname === "/search") {
        expect(url.searchParams.get("q")).toBe("One Piece");
        return Response.json({ data: [{ _id: "ap-one-piece", title: "One Piece", year: 1999 }] });
      }
      if (url.hostname === "api.animeparadise.moe" && url.pathname === "/anime/ap-one-piece/episode") {
        return Response.json({ data: [{ uid: "one-piece-ep-1", number: "1", title: "I'm Luffy!" }] });
      }
      throw new Error("Unexpected URL: " + url.toString());
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleAnimeParadiseRequest(
      new Request("https://anime.example/api/anime/episodes/animeschedule/one-piece"),
      { ANIMESCHEDULE_API_TOKEN: "test-token", ANIMESCHEDULE_CATALOGUE_ENABLED: "true" },
    );
    const body = await response?.json() as {
      success: boolean;
      data: { animeScheduleRoute: string; kitsuId?: string; mappingSource: string; episodes: Array<{ id: string }> };
    };

    expect(response?.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.animeScheduleRoute).toBe("one-piece");
    expect(body.data.kitsuId).toBeUndefined();
    expect(body.data.mappingSource).toBe("animeschedule");
    expect(body.data.episodes[0]?.id).toBe("one-piece-ep-1");
    expect(mockFetch).toHaveBeenCalledTimes(4);
  });

  it("resolves a provider-native episode ID into a proxied HLS URL", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      expect(url.hostname).toBe("api.animeparadise.moe");
      expect(url.pathname).toBe("/ep/naruto-ep-1");
      expect(new Headers(init?.headers).get("Referer")).toBe("https://animeparadise.moe/");
      expect(url.searchParams.get("origin")).toBe("ap-naruto");
      return Response.json({
        data: { episode: {
          streamLink: "signed-stream-token",
          subData: [
            { url: "https://cdn.animeparadise.moe/subs/episode-1.vtt", label: "English", language: "en", format: "vtt" },
            { url: "https://cdn.animeparadise.moe/subs/episode-1.vtt", label: "English duplicate", language: "en", format: "vtt" },
            { url: "http://cdn.animeparadise.moe/subs/insecure.vtt", label: "Insecure", language: "en", format: "vtt" },
            { url: "https://attacker.example/subs/tracker.vtt", label: "Untrusted host", language: "en", format: "vtt" },
            { url: "https://attacker.example/subs/tracker.vtt", label: "Untrusted host", language: "en", format: "vtt" },
            { url: "https://cdn.animeparadise.moe/subs/episode-1.ass", label: "ASS", language: "en", format: "ass" },
          ],
        } },
      });
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleAnimeParadiseRequest(new Request(
      "https://anime.example/api/anime/stream?provider=animeparadise&mediaId=ap-naruto&episodeId=naruto-ep-1",
    ));
    const body = await response?.json() as { success: boolean; data: { provider: string; type: string; url: string; subtitles: Array<{ src: string; label: string; language: string }> } };
    const proxyUrl = new URL(body.data.url);

    expect(response?.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.provider).toBe("animeparadise");
    expect(body.data.type).toBe("hls");
    expect(proxyUrl.pathname).toBe("/api/anime/stream-proxy");
    expect(proxyUrl.searchParams.get("url")).toBe("https://stream.animeparadise.moe/m3u8?url=signed-stream-token");
    expect(body.data.subtitles).toEqual([{
      src: expect.stringContaining("/api/anime/stream-proxy?url="),
      label: "English",
      language: "en",
    }]);
    const subtitleProxy = new URL(body.data.subtitles[0]!.src);
    expect(subtitleProxy.pathname).toBe("/api/anime/stream-proxy");
    expect(subtitleProxy.searchParams.get("url")).toBe("https://cdn.animeparadise.moe/subs/episode-1.vtt");
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("serves proxied AnimeParadise VTT subtitles with provider request headers", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = new URL(String(input));
      expect(url.toString()).toBe("https://cdn.animeparadise.moe/subs/episode-1.vtt");
      expect(new Headers(init?.headers).get("Referer")).toBe("https://animeparadise.moe/");
      return new Response("WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nHello\n", {
        status: 200,
        headers: { "Content-Type": "text/vtt; charset=utf-8" },
      });
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleAnimeParadiseRequest(new Request(
      "https://anime.example/api/anime/stream-proxy?url=" +
        encodeURIComponent("https://cdn.animeparadise.moe/subs/episode-1.vtt"),
    ));
    const body = await response?.text();

    expect(response?.status).toBe(200);
    expect(response?.headers.get("content-type")).toContain("text/vtt");
    expect(response?.headers.get("access-control-allow-origin")).toBe("https://anime.example");
    expect(body).toContain("WEBVTT");
    expect(body).toContain("Hello");
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("rewrites HLS segment URLs back through the same-origin proxy", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.hostname).toBe("stream.animeparadise.moe");
      expect(url.pathname).toBe("/m3u8");
      return new Response("#EXTM3U\n#EXTINF:4.0,\nsegment-001.ts?sig=abc\n", {
        status: 200,
        headers: { "Content-Type": "application/vnd.apple.mpegurl", "Content-Length": "999" },
      });
    });
    vi.stubGlobal("fetch", mockFetch);

    const sourceUrl = "https://stream.animeparadise.moe/m3u8?url=signed-token";
    const response = await handleAnimeParadiseRequest(new Request(
      "https://anime.example/api/anime/stream-proxy?url=" + encodeURIComponent(sourceUrl),
    ));
    const body = await response?.text();

    expect(response?.status).toBe(200);
    expect(response?.headers.get("content-length")).toBeNull();
    expect(body).toContain("#EXTM3U");
    expect(body).toContain("https://anime.example/api/anime/stream-proxy?url=");
    expect(body).toContain(encodeURIComponent("https://stream.animeparadise.moe/segment-001.ts?sig=abc"));
  });

  it("rejects stream proxy targets outside the AnimeParadise domain", async () => {
    const mockFetch = vi.fn();
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleAnimeParadiseRequest(new Request(
      "https://anime.example/api/anime/stream-proxy?url=" + encodeURIComponent("https://attacker.example/private"),
    ));
    expect(response?.status).toBe(400);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("uses Tenrai episode metadata and ZokoAnime playback even when AnimeParadise has no match", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.hostname === "animeschedule.net" && url.pathname === "/api/v3/anime/sample-anime") {
        return Response.json({
          data: {
            route: "sample-anime",
            title: "Sample Anime",
            names: { english: "Sample Anime", romaji: "Sample Anime" },
            episodes: 2,
            year: 2020,
            mediaTypes: [{ name: "TV" }],
            websites: { mal: "https://myanimelist.net/anime/123456789" },
          },
        });
      }
      if (url.hostname === "api.tenrai.org" && url.pathname === "/v1/anime/123456789/episodes") {
        return Response.json({
          data: [{
            mal_id: 1,
            title: "Episode with artwork",
            synopsis: "A per-episode synopsis.",
            images: { jpg: { image_url: "https://cdn.myanimelist.net/episodes/sample-1.jpg" } },
          }],
          pagination: { current_page: 1, last_visible_page: 1, has_next_page: false, items: { per_page: 100, total: 2, count: 2 } },
        });
      }
      if (url.hostname === "api.animeparadise.moe" && url.pathname === "/search") {
        return Response.json({ data: [{ _id: "ap-unrelated", title: "Completely Different Show", year: 2020 }] });
      }
      throw new Error("Unexpected URL: " + url.toString());
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleAnimeParadiseRequest(
      new Request("https://anime.example/api/anime/episodes/animeschedule/sample-anime"),
      { ANIMESCHEDULE_API_TOKEN: "test-token", ANIMESCHEDULE_CATALOGUE_ENABLED: "true" },
    );
    const body = await response?.json() as {
      success: boolean;
      data: { provider: string; episodeProvider: string; mediaId: string | null; malId: string; episodes: Array<{ synopsis: string; imageUrl: string }> };
    };
    expect(response?.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data).toMatchObject({
      provider: "zokoanime",
      episodeProvider: "tenrai",
      mediaId: null,
      malId: "123456789",
      episodes: [{ synopsis: "A per-episode synopsis.", imageUrl: "https://cdn.myanimelist.net/episodes/sample-1.jpg" }],
    });
  });
});
