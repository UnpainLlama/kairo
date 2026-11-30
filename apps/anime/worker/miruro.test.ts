import { describe, expect, it, vi } from "vitest";
import { handleMiruroRequest, type MiruroEnv } from "./miruro";

function envFor(fetch: (request: Request) => Promise<Response>): MiruroEnv {
  return { MIRURO_API: { fetch } };
}

describe("Miruro Worker adapter", () => {
  it("proxies search over the Cloudflare service binding and unwraps results", async () => {
    const serviceFetch = vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      expect(url.origin).toBe("https://miruro-api.internal");
      expect(url.pathname).toBe("/api/search");
      expect(url.searchParams.get("query")).toBe("naruto");
      expect(url.searchParams.get("page")).toBe("1");
      expect(url.searchParams.get("per_page")).toBe("24");
      return new Response(JSON.stringify({
        success: true,
        results: { page: 1, perPage: 24, total: 3, hasNextPage: false, results: [{ id: 20, title: { english: "Naruto" } }] },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    });

    const response = await handleMiruroRequest(
      new Request("https://anime.example/api/anime/search?query=naruto&page=1&per_page=24"),
      envFor(serviceFetch),
    );
    expect(response?.status).toBe(200);
    expect(await response?.json()).toMatchObject({
      success: true,
      data: { page: 1, perPage: 24, total: 3, results: [{ id: 20 }] },
    });
    expect(serviceFetch).toHaveBeenCalledTimes(1);
  });

  it("rejects malformed IDs before invoking the service binding", async () => {
    const serviceFetch = vi.fn(async () => new Response("unexpected"));
    const response = await handleMiruroRequest(
      new Request("https://anime.example/api/anime/detail/not-a-number"),
      envFor(serviceFetch),
    );
    expect(response?.status).toBe(404);
    expect(serviceFetch).not.toHaveBeenCalled();
  });

  it("rejects invalid filter values before invoking the service binding", async () => {
    const serviceFetch = vi.fn(async () => new Response("unexpected"));
    const response = await handleMiruroRequest(
      new Request("https://anime.example/api/anime/browse?season=MONSOON"),
      envFor(serviceFetch),
    );
    expect(response?.status).toBe(400);
    expect(serviceFetch).not.toHaveBeenCalled();
  });

  it("returns sanitized downstream status details", async () => {
    const serviceFetch = vi.fn(async () => new Response("upstream unavailable", {
      status: 503,
      headers: { "Content-Type": "text/plain" },
    }));
    const response = await handleMiruroRequest(
      new Request("https://anime.example/api/anime/search?query=naruto"),
      envFor(serviceFetch),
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

  it("includes only a redacted upstream error message for diagnostics", async () => {
    const serviceFetch = vi.fn(async () => new Response(JSON.stringify({
      success: false,
      message: "AniList failed at https://example.test/?token=secret-value",
    }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    }));
    const response = await handleMiruroRequest(
      new Request("https://anime.example/api/anime/search?query=naruto"),
      envFor(serviceFetch),
    );
    expect(response?.status).toBe(502);
    const body = await response?.json();
    expect(body).toMatchObject({
      error: {
        upstreamStatus: 500,
        upstreamMessage: "AniList failed at [url]",
      },
    });
    expect(JSON.stringify(body)).not.toContain("secret-value");
  });

  it("fails clearly when the Miruro Worker service binding is missing", async () => {
    const response = await handleMiruroRequest(
      new Request("https://anime.example/api/anime/genres"),
      {},
    );
    expect(response?.status).toBe(503);
    expect(await response?.json()).toMatchObject({
      success: false,
      error: { code: "MIRURO_SERVICE_UNBOUND" },
    });
  });

  it("maps seasonal browsing to the supported filter endpoint", async () => {
    const serviceFetch = vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      expect(url.pathname).toBe("/api/season/2026/SPRING");
      return new Response(JSON.stringify({ success: true, results: { results: [] } }), { status: 200 });
    });
    const response = await handleMiruroRequest(
      new Request("https://anime.example/api/anime/seasonal?year=2026&season=SPRING"),
      envFor(serviceFetch),
    );
    expect(response?.status).toBe(200);
    expect(serviceFetch).toHaveBeenCalledTimes(1);
  });

  it("returns explicit not-implemented errors for unsupported upstream routes", async () => {
    const serviceFetch = vi.fn(async () => new Response("unexpected"));
    const response = await handleMiruroRequest(
      new Request("https://anime.example/api/anime/schedule"),
      envFor(serviceFetch),
    );
    expect(response?.status).toBe(501);
    expect(await response?.json()).toMatchObject({
      error: { code: "MIRURO_WORKER_ENDPOINT_UNAVAILABLE" },
    });
    expect(serviceFetch).not.toHaveBeenCalled();
  });

  it("uses only the resolved AniList compatibility ID for Kitsu-mode fallback", async () => {
    const serviceFetch = vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      expect(url.pathname).toBe("/api/episodes/1735");
      return Response.json({ success: true, results: { providers: {} } });
    });
    const response = await handleMiruroRequest(
      new Request("https://anime.example/api/anime/episodes/1555?catalogue=kitsu&anilistId=1735"),
      envFor(serviceFetch),
    );
    expect(response?.status).toBe(200);
    expect(serviceFetch).toHaveBeenCalledTimes(1);
  });

  it("does not pass a Kitsu ID to Miruro when the compatibility mapping is missing", async () => {
    const serviceFetch = vi.fn(async () => Response.json({ success: true, results: {} }));
    const response = await handleMiruroRequest(
      new Request("https://anime.example/api/anime/episodes/1555?catalogue=kitsu"),
      envFor(serviceFetch),
    );
    expect(response?.status).toBe(424);
    expect(await response?.json()).toMatchObject({
      error: { code: "PLAYBACK_PROVIDER_UNAVAILABLE" },
    });
    expect(serviceFetch).not.toHaveBeenCalled();
  });

  it("proxies stream resolution to the upstream Miruro Worker", async () => {
    const serviceFetch = vi.fn(async (request: Request) => {
      const url = new URL(request.url);
      expect(url.pathname).toBe("/api/stream");
      expect(url.searchParams.get("provider")).toBe("kiwi");
      expect(url.searchParams.get("anilistId")).toBe("20");
      return new Response(JSON.stringify({ success: true, results: { url: "https://cdn.example/video.m3u8" } }), { status: 200 });
    });
    const response = await handleMiruroRequest(
      new Request("https://anime.example/api/anime/stream?provider=kiwi&anilistId=20&category=sub&slug=example-1"),
      envFor(serviceFetch),
    );
    expect(response?.status).toBe(200);
    expect(await response?.json()).toMatchObject({ success: true, data: { url: "https://cdn.example/video.m3u8" } });
  });

  it("marks direct embed routes unavailable in the pinned Worker version", async () => {
    const serviceFetch = vi.fn(async () => new Response("unexpected"));
    const response = await handleMiruroRequest(
      new Request("https://anime.example/api/anime/embed/20/1/kiwi"),
      envFor(serviceFetch),
    );
    expect(response?.status).toBe(501);
    expect(await response?.json()).toMatchObject({
      error: { code: "MIRURO_WORKER_ENDPOINT_UNAVAILABLE" },
    });
    expect(serviceFetch).not.toHaveBeenCalled();
  });

  it("returns a consistent 404 for unknown Anime API routes", async () => {
    const response = await handleMiruroRequest(
      new Request("https://anime.example/api/anime/not-a-route"),
      envFor(async () => new Response("unexpected")),
    );
    expect(response?.status).toBe(404);
  });
});
