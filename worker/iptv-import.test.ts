import { afterEach, describe, expect, it, vi } from "vitest";
import app from "./index";

const executionContext = {
  waitUntil: () => undefined,
  passThroughOnException: () => undefined,
} as unknown as ExecutionContext;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("IPTV playlist import endpoint", () => {
  it("fetches an M3U playlist from the supported IPTV sources", async () => {
    const playlist = "#EXTM3U\n#EXTINF:-1,Example Kids\nhttps://streams.example/kids.m3u8\n";
    const fetchMock = vi.fn(async () => new Response(playlist, {
      status: 200,
      headers: { "Content-Type": "audio/x-mpegurl" },
    }));
    vi.stubGlobal("fetch", fetchMock);

    const response = await app.fetch(new Request("https://kairo.test/api/v1/iptv/playlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://iptv-org.github.io/iptv/categories/kids.m3u" }),
    }), {} as never, executionContext);

    expect(response.status).toBe(200);
    const body = await response.json() as { success: boolean; data?: { playlist: string } };
    expect(body.success).toBe(true);
    expect(body.data?.playlist).toContain("Example Kids");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects unapproved hosts before making a network request", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await app.fetch(new Request("https://kairo.test/api/v1/iptv/playlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://example.com/playlist.m3u" }),
    }), {} as never, executionContext);

    expect(response.status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not follow redirects to other hosts", async () => {
    const fetchMock = vi.fn(async () => new Response(null, {
      status: 302,
      headers: { Location: "https://example.com/redirect.m3u" },
    }));
    vi.stubGlobal("fetch", fetchMock);
    const response = await app.fetch(new Request("https://kairo.test/api/v1/iptv/playlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://raw.githubusercontent.com/UnpainLlama/iptv/master/streams/fr.m3u" }),
    }), {} as never, executionContext);

    expect(response.status).toBe(502);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
