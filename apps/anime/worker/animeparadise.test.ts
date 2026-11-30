import { afterEach, describe, expect, it, vi } from "vitest";
import { handleAnimeParadiseRequest } from "./animeparadise";

afterEach(() => {
  vi.unstubAllGlobals();
});

function kitsuDetail(id = "11") {
  return Response.json({
    data: {
      id,
      type: "anime",
      attributes: {
        canonicalTitle: "Naruto",
        titles: { en: "Naruto", en_jp: "NARUTO", ja_jp: "ナルト" },
        startDate: "2002-10-03",
      },
    },
  });
}

function paradiseSearch(data: unknown[]) {
  return Response.json({ data });
}

describe("AnimeParadise independent playback adapter", () => {
  it("uses the Kitsu catalogue title to find a separate provider and returns sub episodes", async () => {
    const calls: string[] = [];
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      calls.push(url.toString());
      if (url.hostname === "kitsu.io") return kitsuDetail();
      if (url.pathname === "/search") {
        expect(url.searchParams.get("q")).toBe("Naruto");
        return paradiseSearch([{
          _id: "paradise-naruto",
          title: "Naruto",
          year: 2002,
        }]);
      }
      if (url.pathname === "/anime/paradise-naruto/episode") {
        return Response.json({ data: [
          { uid: "episode-1", number: "1", title: "Enter: Naruto Uzumaki!" },
          { uid: "episode-2", number: "2" },
        ] });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleAnimeParadiseRequest(
      new Request("https://anime.example/api/anime/episodes/11?catalogue=kitsu"),
    );
    const body = await response?.json() as { data: Record<string, unknown> };

    expect(response?.status).toBe(200);
    expect(body.data).toMatchObject({
      catalogue: { provider: "kitsu", id: "11", title: "Naruto" },
      playback: { provider: "animeparadise", matchedTitle: "Naruto", matchedYear: 2002 },
      providers: {
        AnimeParadise: {
          id: "animeparadise",
          episodes: {
            sub: [
              { id: "episode-1", number: 1, title: "Enter: Naruto Uzumaki!" },
              { id: "episode-2", number: 2, title: "Episode 2" },
            ],
          },
        },
      },
    });
    expect(calls).toHaveLength(3);
  });

  it("refuses ambiguous or unrelated title matches and falls through to the next provider", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.hostname === "kitsu.io") return kitsuDetail();
      if (url.pathname === "/search") return paradiseSearch([
        { _id: "other-title", title: "Naruto Shippuden", year: 2007 },
      ]);
      throw new Error(`Episodes should not be requested for a weak title match: ${url}`);
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleAnimeParadiseRequest(
      new Request("https://anime.example/api/anime/episodes/11?catalogue=kitsu"),
    );
    expect(response).toBeNull();
    expect(mockFetch).toHaveBeenCalledTimes(4);
  });

  it("falls through cleanly when the provider API is unavailable", async () => {
    const mockFetch = vi.fn(async () => new Response("unavailable", { status: 503 }));
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleAnimeParadiseRequest(
      new Request("https://anime.example/api/anime/episodes/11?catalogue=kitsu"),
    );
    expect(response).toBeNull();
  });

  it("resolves AnimeParadise HLS using provider-native episode IDs and keeps subtitles", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      if (url.hostname === "kitsu.io") return kitsuDetail();
      if (url.pathname === "/search") {
        return paradiseSearch([{ _id: "paradise-naruto", title: "Naruto", year: 2002 }]);
      }
      if (url.pathname === "/ep/episode-uid") {
        expect(url.searchParams.get("origin")).toBe("paradise-naruto");
        return Response.json({
          data: {
            episode: {
              streamLink: "https://api.animeparadise.moe/signed/opaque-token",
              subData: [{ url: "https://subtitles.example/naruto-1.vtt", label: "English", language: "en" }],
            },
          },
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleAnimeParadiseRequest(
      new Request("https://anime.example/api/anime/stream?provider=animeparadise&kitsuId=11&slug=episode-uid"),
    );
    const body = await response?.json() as { data: Record<string, unknown> };
    const playbackUrl = new URL(String(body.data.url));

    expect(response?.status).toBe(200);
    expect(body.data).toMatchObject({
      provider: "animeparadise",
      type: "hls",
      headers: { Referer: "https://animeparadise.moe/" },
      subtitles: [{
        url: "https://subtitles.example/naruto-1.vtt",
        label: "English",
        language: "en",
      }],
    });
    expect(playbackUrl.origin).toBe("https://stream.animeparadise.moe");
    expect(playbackUrl.pathname).toBe("/m3u8");
    expect(playbackUrl.searchParams.get("url")).toBe("https://api.animeparadise.moe/signed/opaque-token");
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });

  it("does not handle unrelated routes", async () => {
    const mockFetch = vi.fn();
    vi.stubGlobal("fetch", mockFetch);
    const response = await handleAnimeParadiseRequest(
      new Request("https://anime.example/api/anime/detail/11"),
    );
    expect(response).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
