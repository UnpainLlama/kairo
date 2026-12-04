import { afterEach, describe, expect, it, vi } from "vitest";
import app from "./index";

const executionContext = {
  waitUntil: () => undefined,
  passThroughOnException: () => undefined,
} as unknown as ExecutionContext;

const bindings = {
  IPTV_PLAYBACK_SECRET: "test-only-ipv-playback-secret-with-sufficient-length",
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("secure IPTV playback", () => {
  it("creates an encrypted HLS session and rewrites manifest segment and key URLs", async () => {
    const manifest = [
      "#EXTM3U",
      "#EXT-X-VERSION:3",
      '#EXT-X-KEY:METHOD=AES-128,URI="live-key.bin"',
      "#EXTINF:6.0,",
      "segment-001.ts",
      "#EXT-X-ENDLIST",
    ].join("\n");

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const target = String(input);
      if (target.includes(".m3u8")) {
        return new Response(manifest, {
          status: 200,
          headers: { "Content-Type": "application/vnd.apple.mpegurl" },
        });
      }
      return new Response("binary-segment-or-key", {
        status: 200,
        headers: { "Content-Type": "video/mp2t" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const sessionResponse = await app.fetch(new Request("https://kairo.test/api/v1/iptv/playback/session", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://kairo.test" },
      body: JSON.stringify({ url: "https://origin.example/live/master.m3u8" }),
    }), bindings as never, executionContext);

    expect(sessionResponse.status).toBe(200);
    const session = await sessionResponse.json() as {
      success: boolean;
      data?: { url: string; format: string; expiresAt: number };
    };
    expect(session.success).toBe(true);
    expect(session.data?.format).toBe("hls");
    expect(session.data?.url).toMatch(/^\/api\/v1\/iptv\/playback\/resource\//);
    expect(session.data?.expiresAt).toBeGreaterThan(Date.now());

    const manifestResponse = await app.fetch(new Request("https://kairo.test" + session.data!.url), bindings as never, executionContext);
    expect(manifestResponse.status).toBe(200);
    expect(manifestResponse.headers.get("content-type")).toContain("application/vnd.apple.mpegurl");
    const rewritten = await manifestResponse.text();
    expect(rewritten).toContain("#EXTM3U");
    expect(rewritten).toContain("/api/v1/iptv/playback/resource/");
    expect(rewritten).not.toContain("segment-001.ts");
    expect(rewritten).not.toContain("live-key.bin");

    const nestedResource = rewritten.match(/\/api\/v1\/iptv\/playback\/resource\/([A-Za-z0-9_.-]+)/)?.[0];
    expect(nestedResource).toBeTruthy();
    const segmentResponse = await app.fetch(new Request("https://kairo.test" + nestedResource), bindings as never, executionContext);
    expect(segmentResponse.status).toBe(200);
    expect(await segmentResponse.text()).toBe("binary-segment-or-key");
  });

  it("accepts public HTTPS streams from hosts that are not preconfigured", async () => {
    const fetchMock = vi.fn(async () => new Response("#EXTM3U\n#EXTINF:6,\nsegment.ts", {
      status: 200,
      headers: { "Content-Type": "application/vnd.apple.mpegurl" },
    }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await app.fetch(new Request("https://kairo.test/api/v1/iptv/playback/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://new-provider.example/live/master.m3u8" }),
    }), bindings as never, executionContext);

    expect(response.status).toBe(200);
    const payload = await response.json() as { success?: boolean; data?: { format?: string } };
    expect(payload.success).toBe(true);
    expect(payload.data?.format).toBe("hls");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it("accepts HTTP streams on provider-specific ports", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL) => new Response("#EXTM3U\n#EXTINF:6,\nsegment.ts", {
      status: 200,
      headers: { "Content-Type": "application/vnd.apple.mpegurl" },
    }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await app.fetch(new Request("https://kairo.test/api/v1/iptv/playback/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "http://iptv-provider.example:8080/live/master.m3u8" }),
    }), bindings as never, executionContext);

    expect(response.status).toBe(200);
    const payload = await response.json() as { success?: boolean; data?: { format?: string } };
    expect(payload.success).toBe(true);
    expect(payload.data?.format).toBe("hls");
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("http://iptv-provider.example:8080/live/master.m3u8");
  });

  it("accepts public IPv4 stream endpoints", async () => {
    const fetchMock = vi.fn(async () => new Response("video-data", {
      status: 200,
      headers: { "Content-Type": "video/mp4" },
    }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await app.fetch(new Request("https://kairo.test/api/v1/iptv/playback/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "http://8.8.8.8:8080/live/channel.mp4" }),
    }), bindings as never, executionContext);

    expect(response.status).toBe(200);
    const payload = await response.json() as { success?: boolean; data?: { format?: string } };
    expect(payload.success).toBe(true);
    expect(payload.data?.format).toBe("mp4");
  });

  it("continues to reject private IPv4 targets", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await app.fetch(new Request("https://kairo.test/api/v1/iptv/playback/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "http://192.168.1.10:8080/live/master.m3u8" }),
    }), bindings as never, executionContext);

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("follows redirects to other public HTTPS stream hosts", async () => {
    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes("origin.example")) {
        return new Response(null, {
          status: 302,
          headers: { Location: "https://redirected-provider.example/master.m3u8" },
        });
      }
      return new Response("#EXTM3U\n#EXTINF:6,\nsegment.ts", {
        status: 200,
        headers: { "Content-Type": "application/vnd.apple.mpegurl" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    const response = await app.fetch(new Request("https://kairo.test/api/v1/iptv/playback/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://origin.example/master.m3u8" }),
    }), bindings as never, executionContext);

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });


  it("retries a ranged 403 probe with a normal GET", async () => {
    const fetchMock = vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      const requestHeaders = new Headers(init?.headers);
      if (requestHeaders.has("Range")) {
        return new Response("range requests blocked", { status: 403 });
      }
      return new Response("#EXTM3U\n#EXTINF:6,\nsegment.ts", {
        status: 200,
        headers: { "Content-Type": "application/vnd.apple.mpegurl" },
      });
    });
    vi.stubGlobal("fetch", fetchMock);

    const response = await app.fetch(new Request("https://kairo.test/api/v1/iptv/playback/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://origin.example/live/master.m3u8" }),
    }), bindings as never, executionContext);

    expect(response.status).toBe(200);
    const payload = await response.json() as { success?: boolean; data?: { format?: string } };
    expect(payload.success).toBe(true);
    expect(payload.data?.format).toBe("hls");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(new Headers(fetchMock.mock.calls[0]?.[1]?.headers).get("Range")).toBe("bytes=0-4095");
    expect(new Headers(fetchMock.mock.calls[1]?.[1]?.headers).has("Range")).toBe(false);
  });

  it("returns useful upstream diagnostics when both ranged and normal GET requests get 403", async () => {
    const fetchMock = vi.fn(async () => new Response("forbidden", {
      status: 403,
      headers: {
        "Content-Type": "text/html",
        "Server": "cloudflare",
        "CF-Ray": "test-ray-123",
        "X-Request-ID": "provider-request-456",
      },
    }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await app.fetch(new Request("https://kairo.test/api/v1/iptv/playback/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://origin.example/live/master.m3u8" }),
    }), bindings as never, executionContext);

    expect(response.status).toBe(403);
    const payload = await response.json() as {
      error?: { code?: string; message?: string; details?: Record<string, string> };
    };
    expect(payload.error?.code).toBe("IPTV_PROVIDER_RESTRICTED");
    expect(payload.error?.message).toContain("both the ranged probe and a normal GET");
    expect(payload.error?.details).toMatchObject({
      upstreamStatus: "403",
      upstreamHost: "origin.example",
      attempt: "normal_get_after_range_403",
      upstreamContentType: "text/html",
      upstreamServer: "cloudflare",
      upstreamCfRay: "test-ray-123",
      upstreamRequestId: "provider-request-456",
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("requires a configured encrypted ticket secret", async () => {
    const response = await app.fetch(new Request("https://kairo.test/api/v1/iptv/playback/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://origin.example/live/master.m3u8" }),
    }), {} as never, executionContext);

    expect(response.status).toBe(503);
    const payload = await response.json() as { error?: { code?: string } };
    expect(payload.error?.code).toBe("IPTV_PLAYBACK_NOT_CONFIGURED");
  });

  it("does not follow provider responses that deny playback", async () => {
    const fetchMock = vi.fn(async () => new Response("restricted", { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await app.fetch(new Request("https://kairo.test/api/v1/iptv/playback/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://origin.example/live/master.m3u8" }),
    }), bindings as never, executionContext);

    expect(response.status).toBe(403);
    const payload = await response.json() as { error?: { code?: string } };
    expect(payload.error?.code).toBe("IPTV_PROVIDER_RESTRICTED");
  });
});
