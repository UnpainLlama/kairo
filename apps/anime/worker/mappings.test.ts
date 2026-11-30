import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveKitsuExternalIds } from "./mappings";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Kitsu external ID resolver", () => {
  it("fills missing AniList, MAL and AniDB IDs from ARM without replacing the Kitsu ID", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.origin).toBe("https://arm.haglund.dev");
      expect(url.pathname).toBe("/api/v2/ids");
      expect(url.searchParams.get("source")).toBe("kitsu");
      expect(url.searchParams.get("id")).toBe("46474");
      expect(url.searchParams.get("include")).toBe("anilist,myanimelist,anidb");
      return Response.json({ anilist: 154587, myanimelist: 52991, anidb: 17431 });
    });
    vi.stubGlobal("fetch", mockFetch);

    const result = await resolveKitsuExternalIds("46474", {});
    expect(result).toEqual({
      anilistId: "154587",
      malId: "52991",
      anidbId: "17431",
      mappingSource: "arm",
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("keeps Kitsu mappings authoritative and uses ARM only to fill missing IDs", async () => {
    const mockFetch = vi.fn(async () => Response.json({
      anilist: 999,
      myanimelist: 888,
      anidb: 777,
    }));
    vi.stubGlobal("fetch", mockFetch);

    const result = await resolveKitsuExternalIds("46475", {
      anilistId: "154588",
    });
    expect(result).toEqual({
      anilistId: "154588",
      malId: "888",
      anidbId: "777",
      mappingSource: "kitsu+arm",
    });
  });

  it("does not call ARM when Kitsu already supplies every supported ID", async () => {
    const mockFetch = vi.fn();
    vi.stubGlobal("fetch", mockFetch);

    const result = await resolveKitsuExternalIds("46476", {
      anilistId: "154589",
      malId: "52992",
      anidbId: "17432",
    });
    expect(result).toEqual({
      anilistId: "154589",
      malId: "52992",
      anidbId: "17432",
      mappingSource: "kitsu",
    });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("keeps Kitsu mappings when ARM is unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("network unavailable");
    }));

    const result = await resolveKitsuExternalIds("46477", { anilistId: "154590" });
    expect(result).toEqual({
      anilistId: "154590",
      mappingSource: "kitsu",
    });
  });

  it("returns unmapped when neither source has a usable numeric ID", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({
      anilist: null,
      myanimelist: null,
      anidb: null,
    })));

    const result = await resolveKitsuExternalIds("46478", {});
    expect(result).toEqual({ mappingSource: "unmapped" });
  });

  it("rejects invalid Kitsu IDs without making a network request", async () => {
    const mockFetch = vi.fn();
    vi.stubGlobal("fetch", mockFetch);

    const result = await resolveKitsuExternalIds("../20", { anilistId: "20" });
    expect(result).toEqual({ anilistId: "20", mappingSource: "kitsu" });
    expect(mockFetch).not.toHaveBeenCalled();
  });
});
