import { afterEach, describe, expect, it, vi } from "vitest";
import { getTenraiEpisodes } from "./tenrai";

afterEach(() => vi.unstubAllGlobals());

describe("Tenrai episode metadata adapter", () => {
  it("normalizes episode titles, synopsis, covers, dates and pagination", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.hostname).toBe("api.tenrai.org");
      expect(url.pathname).toBe("/v1/anime/5114/episodes");
      expect(url.searchParams.get("page")).toBe("1");
      return Response.json({
        data: [{
          mal_id: 1,
          title: "Fullmetal Alchemist",
          title_japanese: "鋼の錬金術師",
          title_romanji: "Hagane no Renkinjutsushi",
          aired: { from: "2003-10-04T00:00:00+00:00" },
          score: 8.1,
          duration: 1440,
          filler: false,
          recap: false,
          synopsis: "Two brothers begin their journey.",
          images: { webp: { image_url: "https://cdn.myanimelist.net/episode/1.webp" } },
        }],
        pagination: {
          current_page: 1,
          last_visible_page: 2,
          has_next_page: true,
          items: { per_page: 100, total: 102, count: 100 },
        },
      });
    });
    vi.stubGlobal("fetch", mockFetch);

    const result = await getTenraiEpisodes("5114", 1);
    expect(result).toMatchObject({
      malId: "5114",
      page: 1,
      perPage: 100,
      total: 102,
      hasNextPage: true,
      episodes: [{
        id: "1",
        number: 1,
        title: "Fullmetal Alchemist",
        titleJapanese: "鋼の錬金術師",
        titleRomanji: "Hagane no Renkinjutsushi",
        synopsis: "Two brothers begin their journey.",
        imageUrl: "https://cdn.myanimelist.net/episode/1.webp",
        score: 8.1,
        durationSeconds: 1440,
        filler: false,
        recap: false,
      }],
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("rejects invalid MAL IDs and reports missing pages without throwing", async () => {
    const mockFetch = vi.fn(async () => new Response("missing", { status: 404 }));
    vi.stubGlobal("fetch", mockFetch);
    expect(await getTenraiEpisodes("../5114")).toBeNull();
    expect(mockFetch).not.toHaveBeenCalled();
    expect(await getTenraiEpisodes("9999999999")).toBeNull();
  });
});
