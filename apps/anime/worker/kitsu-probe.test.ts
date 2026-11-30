import { afterEach, describe, expect, it, vi } from "vitest";
import { runKitsuProbe } from "./kitsu-probe";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("live Kitsu probe response shaping", () => {
  it("searches three titles and connects included AniList mappings to Kitsu records", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.origin).toBe("https://kitsu.io");
      expect(url.pathname).toBe("/api/edge/anime");
      expect(url.searchParams.get("include")).toBe("mappings");
      expect(url.searchParams.get("page[limit]")).toBe("5");

      const query = url.searchParams.get("filter[text]");
      return new Response(JSON.stringify({
        data: [{
          id: query === "Naruto" ? "12" : query === "Frieren" ? "13" : "14",
          type: "anime",
          attributes: { canonicalTitle: query },
          relationships: { mappings: { data: [{ type: "mappings", id: "m1" }] } },
        }],
        included: [{
          id: "m1",
          type: "mappings",
          attributes: { externalSite: "anilist/anime", externalId: "20" },
        }],
      }), { status: 200, headers: { "Content-Type": "application/vnd.api+json" } });
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await runKitsuProbe();
    const body = await response.json() as {
      success: boolean;
      data: {
        runtime: string;
        summary: { searchesSucceeded: number; resultsWithAniListMapping: number };
        tests: Array<{ query: string; results: Array<{ kitsuId: string; anilistIds: string[] }> }>;
      };
    };

    expect(response.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.data.runtime).toBe("Cloudflare Worker");
    expect(body.data.summary.searchesSucceeded).toBe(3);
    expect(body.data.summary.resultsWithAniListMapping).toBe(3);
    expect(body.data.tests[0]).toMatchObject({
      query: "Naruto",
      results: [{ kitsuId: "12", anilistIds: ["20"] }],
    });
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });

  it("reports provider access failures without throwing", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(
      JSON.stringify({ errors: [{ title: "Forbidden", detail: "blocked" }] }),
      { status: 403 },
    )));
    const response = await runKitsuProbe();
    const body = await response.json() as {
      success: boolean;
      data: { summary: { searchesSucceeded: number; mappingUsable: boolean } };
    };

    expect(response.status).toBe(502);
    expect(body.success).toBe(false);
    expect(body.data.summary.searchesSucceeded).toBe(0);
    expect(body.data.summary.mappingUsable).toBe(false);
  });
});
