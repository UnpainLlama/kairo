import { afterEach, describe, expect, it, vi } from "vitest";
import { handleMiruroRequest } from "./miruro";

afterEach(() => vi.unstubAllGlobals());

describe("Miruro Worker adapter", () => {
  it("proxies search through the configured self-hosted Miruro API and unwraps results", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.origin).toBe("https://miruro-api.example.test");
      expect(url.pathname).toBe("/api/search");
      expect(url.searchParams.get("query")).toBe("naruto");
      expect(url.searchParams.get("page")).toBe("1");
      expect(url.searchParams.get("per_page")).toBe("24");
      return new Response(JSON.stringify({
        success: true,
        results: { page: 1, perPage: 24, total: 3, hasNextPage: false, results: [{ id: 20, title: { english: "Naruto" } }] },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    });
    vi.stubGlobal("fetch", mockFetch);

    const response = await handleMiruroRequest(
      new Request("https://anime.example/api/anime/search?query=naruto&page=1&per_page=24"),
      { MIRURO_API_BASE: "https://miruro-api.example.test/api" },
    );
    expect(response?.status).toBe(200);
    expect(await response?.json()).toMatchObject({
      success: true,
      data: { page: 1, perPage: 24, total: 3, results: [{ id: 20 }] },
    });
    expect(mockFetch).toHaveBeenCalledTimes(1);
  });

  it("rejects malformed IDs before making an upstream request", async () => {
    const mockFetch = vi.fn();
    vi.stubGlobal("fetch", mockFetch);
    const response = await handleMiruroRequest(
      new Request("https://anime.example/api/anime/detail/not-a-number"),
      { MIRURO_API_BASE: "https://miruro-api.example.test/api" },
    );
    expect(response?.status).toBe(404);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("rejects invalid filter values", async () => {
    const mockFetch = vi.fn();
    vi.stubGlobal("fetch", mockFetch);
    const response = await handleMiruroRequest(
      new Request("https://anime.example/api/anime/browse?season=MONSOON"),
      { MIRURO_API_BASE: "https://miruro-api.example.test/api" },
    );
    expect(response?.status).toBe(400);
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("returns a sanitized upstream HTTP status for diagnostics", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("upstream unavailable", {
      status: 503,
      headers: { "Content-Type": "text/plain" },
    })));
    const response = await handleMiruroRequest(
      new Request("https://anime.example/api/anime/search?query=naruto"),
      { MIRURO_API_BASE: "https://miruro-api.example.test/api" },
    );
    expect(response?.status).toBe(502);
    expect(await response?.json()).toMatchObject({
      success: false,
      error: {
        code: "MIRURO_UPSTREAM_ERROR",
        upstreamStatus: 503,
        upstreamContentType: "text/plain",
      },
    });
  });

  it("requires an operator-configured HTTPS self-hosted API origin", async () => {
    const missing = await handleMiruroRequest(
      new Request("https://anime.example/api/anime/genres"),
      {},
    );
    expect(missing?.status).toBe(503);
    expect(await missing?.json()).toMatchObject({
      success: false,
      error: { code: "MIRURO_CONFIG_MISSING" },
    });

    const insecure = await handleMiruroRequest(
      new Request("https://anime.example/api/anime/genres"),
      { MIRURO_API_BASE: "http://miruro-api.example.test/api" },
    );
    expect(insecure?.status).toBe(503);
    expect(await insecure?.json()).toMatchObject({
      success: false,
      error: { code: "MIRURO_CONFIG_INVALID" },
    });
  });

  it("routes the documented embed endpoint through the Worker adapter", async () => {
    const mockFetch = vi.fn(async (input: RequestInfo | URL) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/embed/20/1/kiwi");
      return new Response(JSON.stringify({ success: true, results: { embed: "https://player.example/embed/abc" } }), { status: 200 });
    });
    vi.stubGlobal("fetch", mockFetch);
    const response = await handleMiruroRequest(
      new Request("https://anime.example/api/anime/embed/20/1/kiwi"),
      { MIRURO_API_BASE: "https://miruro-api.example.test/api" },
    );
    expect(response?.status).toBe(200);
    expect(await response?.json()).toMatchObject({ success: true, data: { embed: "https://player.example/embed/abc" } });
  });

  it("blocks M3U8 stream resolution on Cloudflare Workers", async () => {
    const mockFetch = vi.fn();
    vi.stubGlobal("fetch", mockFetch);
    const response = await handleMiruroRequest(
      new Request("https://anime.example/api/anime/stream?provider=kiwi&anilistId=20&category=sub&slug=example-1"),
      { MIRURO_API_BASE: "https://miruro-api.example.test/api" },
    );
    expect(response?.status).toBe(501);
    expect(await response?.json()).toMatchObject({ error: { code: "STREAM_RESOLUTION_NOT_AVAILABLE_ON_WORKERS" } });
    expect(mockFetch).not.toHaveBeenCalled();
  });

  it("returns a consistent 404 for unknown Anime API routes", async () => {
    const response = await handleMiruroRequest(
      new Request("https://anime.example/api/anime/not-a-route"),
      { MIRURO_API_BASE: "https://miruro-api.example.test/api" },
    );
    expect(response?.status).toBe(404);
  });
});
