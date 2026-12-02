import { afterEach, describe, expect, it, vi } from "vitest";
import { getAniZipEpisodes } from "./anizip";

afterEach(() => vi.unstubAllGlobals());

describe("AniZip episode metadata adapter", () => {
  it("uses the AniList mapping first and normalizes English titles, descriptions and stills", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.hostname).toBe("api.ani.zip");
      expect(url.pathname).toBe("/mappings");
      expect(url.searchParams.get("anilist_id")).toBe("5114");
      expect(url.searchParams.has("mal_id")).toBe(false);
      return Response.json({
        episodeCount: 2,
        episodes: [
          { number: 2, titleEn: "The First Day", titles: { en: "The First Day", ja: "はじめの日" }, overviewEn: "A new beginning.", image: "https://artworks.example/episode-2.jpg", runtime: 24, aired: "2003-10-11" },
          { number: 1, title: "Those Who Challenge the Sun", titleEn: "Those Who Challenge the Sun", overview: "Two brothers.", image: "https://artworks.example/episode-1.jpg" },
        ],
      });
    });
    vi.stubGlobal("fetch", mockFetch);
    const result = await getAniZipEpisodes({ aniListId: "5114", malId: "5114" });
    expect(result).toMatchObject({
      lookupId: "5114",
      lookupType: "anilist",
      total: 2,
      episodes: [
        { number: 1, title: "Those Who Challenge the Sun", synopsis: "Two brothers.", imageUrl: "https://artworks.example/episode-1.jpg" },
        { number: 2, title: "The First Day", titleJapanese: "はじめの日", synopsis: "A new beginning.", imageUrl: "https://artworks.example/episode-2.jpg", durationSeconds: 1440, aired: "2003-10-11" },
      ],
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("falls back to MAL mappings and rejects invalid identifiers", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.searchParams.get("mal_id")).toBe("1");
      return Response.json({ episodes: [{ number: 1, title: "Asteroid Blues", image: "http://insecure.example/image.jpg" }] });
    });
    vi.stubGlobal("fetch", mockFetch);
    expect(await getAniZipEpisodes({ aniListId: "0", malId: "1" })).toMatchObject({
      lookupType: "mal",
      episodes: [{ number: 1, title: "Asteroid Blues" }],
    });
    expect(await getAniZipEpisodes({ malId: "../1" })).toBeNull();
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });
});
