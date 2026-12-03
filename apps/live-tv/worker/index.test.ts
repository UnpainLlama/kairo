import { describe, expect, it } from "vitest";
import worker from "./index";
import { channels, regions } from "./catalogue";
import { resolveChannel } from "./adapters";

describe("Live TV route inventory", () => {
  it("maps all 31 region groups and the full 491-entry catalogue", () => {
    expect(regions).toHaveLength(31);
    expect(channels).toHaveLength(491);
    expect(channels.filter((channel) => channel.enabled)).toHaveLength(447);
    expect(channels.filter((channel) => !channel.enabled)).toHaveLength(44);
    expect(channels.filter((channel) => channel.enabled && channel.resolver)).toHaveLength(441);
    expect(channels.filter((channel) => channel.enabled && channel.route && !channel.resolver)).toHaveLength(6);
    expect(new Set(channels.map((channel) => channel.regionCode)).size).toBe(31);
  });

  it("preserves a resolver callback for every enabled direct channel", () => {
    const missing = channels.filter((channel) => channel.enabled && !channel.resolver && !channel.route);
    expect(missing).toEqual([]);
  });
});

describe("Live TV Worker API", () => {
  it("reports health and inventory metrics", async () => {
    const response = await worker.fetch(new Request("https://live-tv.test/api/health"), {});
    expect(response.status).toBe(200);
    const payload = await response.json() as { data: Record<string, unknown> };
    expect(payload.data).toMatchObject({
      service: "kairo-live-tv",
      total: 491,
      enabled: 447,
      disabled: 44,
      directResolvers: 441,
      menuRoutes: 6,
      regions: 31,
    });
  });

  it("lists regions and filters channels by region and enabled state", async () => {
    const regionsResponse = await worker.fetch(new Request("https://live-tv.test/api/live-tv/regions"), {});
    const regionsPayload = await regionsResponse.json() as { data: unknown[] };
    expect(regionsPayload.data).toHaveLength(31);

    const channelsResponse = await worker.fetch(
      new Request("https://live-tv.test/api/live-tv/channels?region=fr&enabled=true&limit=100"),
      {},
    );
    const channelsPayload = await channelsResponse.json() as { data: Array<{ regionCode: string; enabled: boolean }> };
    expect(channelsPayload.data.length).toBeGreaterThan(0);
    expect(channelsPayload.data.every((channel) => channel.regionCode === "fr" && channel.enabled)).toBe(true);
  });

  it("requires a temporary diagnostics token before testing providers", async () => {
    const response = await worker.fetch(new Request("https://live-tv.test/api/live-tv/check?cursor=0&limit=1"), {});
    expect(response.status).toBe(401);
    const payload = await response.json() as { error?: { code?: string } };
    expect(payload.error?.code).toBe("DIAGNOSTICS_AUTH_REQUIRED");
  });

  it("checks an implemented public HLS resolver and validates the manifest", async () => {
    const enabled = channels.filter((channel) => channel.enabled);
    const cursor = enabled.findIndex((channel) => channel.regionCode === "wo" && channel.id.toLowerCase().includes("arirang"));
    expect(cursor).toBeGreaterThanOrEqual(0);
    const fetchMock: typeof fetch = async () => new Response("#EXTM3U\n#EXT-X-VERSION:3\n", {
      status: 200,
      headers: { "Content-Type": "application/vnd.apple.mpegurl" },
    });
    const response = await worker.fetch(
      new Request(`https://live-tv.test/api/live-tv/check?cursor=${cursor}&limit=1`, {
        headers: { Authorization: "Bearer test-token" },
      }),
      { LIVE_TV_DIAGNOSTICS_TOKEN: "test-token", FETCH: fetchMock },
    );
    expect(response.status).toBe(200);
    const payload = await response.json() as { data: { items: Array<{ status: string; manifestType?: string; streamHost?: string }> } };
    expect(payload.data.items[0]).toMatchObject({ status: "http_200_manifest", manifestType: "hls" });
    expect(payload.data.items[0].streamHost).toContain("akamaized.net");
  });

  it("keeps unported provider callbacks visible instead of claiming they passed", async () => {
    const enabled = channels.filter((channel) => channel.enabled);
    const firstUnported = enabled.findIndex((channel) => channel.resolver && channel.resolver !== "/resources/lib/channels/wo/arirang:get_live_url" && channel.regionCode === "be");
    expect(firstUnported).toBeGreaterThanOrEqual(0);
    const response = await worker.fetch(
      new Request(`https://live-tv.test/api/live-tv/check?cursor=${firstUnported}&limit=1`, {
        headers: { Authorization: "Bearer test-token" },
      }),
      { LIVE_TV_DIAGNOSTICS_TOKEN: "test-token", FETCH: fetch },
    );
    const payload = await response.json() as { data: { items: Array<{ status: string }> } };
    expect(payload.data.items[0].status).toBe("not_ported");
  });
});

describe("Resolver adapter contracts", () => {
  it("resolves NHK World from its public live configuration endpoint", async () => {
    const channel = channels.find((entry) => entry.regionCode === "wo" && entry.resolver === "/resources/lib/channels/wo/nhkworld:get_live_url");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async () => new Response(JSON.stringify({
      tv: { wstrm: "https://nhk-example.akamaized.net/live/index.m3u8" },
    }), { status: 200, headers: { "Content-Type": "application/json" } });
    const stream = await resolveChannel(channel!, fetchMock);
    expect(stream?.provider).toBe("NHK World");
    expect(stream?.url).toBe("https://nhk-example.akamaized.net/live/index.m3u8");
  });

  it("returns null for callbacks that have not been ported", async () => {
    const channel = channels.find((entry) => entry.enabled && entry.resolver && entry.resolver.includes("/resources/lib/channels/be/"));
    expect(channel).toBeDefined();
    expect(await resolveChannel(channel!)).toBeNull();
  });
});
