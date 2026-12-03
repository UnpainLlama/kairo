import { describe, expect, it } from "vitest";
import worker from "./index";
import { channels, regions } from "./catalogue";
import { listSupportedResolvers, resolveChannel } from "./adapters";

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

  it("registers the expanded resolver set and reports its inventory coverage", async () => {
    expect(listSupportedResolvers()).toHaveLength(28);
    const response = await worker.fetch(new Request("https://live-tv.test/api/health"), {});
    const payload = await response.json() as { data: Record<string, unknown> };
    expect(payload.data).toMatchObject({ portedResolverCallbacks: 28, enabledChannelsWithPortedAdapters: 30 });
  });

  it("resolves static public HLS adapters without provider requests", async () => {
    const cases: Array<[string, string, string]> = [
      ["lemanbleu", "Léman Bleu", "https://livevideo.infomaniak.com/streaming/livecast/naxoo/playlist.m3u8"],
      ["figarotv", "Figaro TV", "https://static.lefigaro.fr/secom/tnt.m3u8"],
      ["focuswtv", "Focus WTV", "https://hls-origin01-focus-wtv.cdn01.rambla.be/main/adliveorigin-focus-wtv/_definst_/WqY7Y3.smil/playlist.m3u8"],
      ["atv", "ATV", "https://live.zendzend.com/cmaf/29375_107244/master.m3u8?HLS_version=ts"],
      ["robtv", "ROB TV", "https://live.zendzend.com/cmaf/29375_395477/master.m3u8?HLS_version=ts"],
      ["tvl", "TVL", "https://live.zendzend.com/cmaf/29375_395474/master.m3u8?HLS_version=ts"],
      ["tvoost", "TV Oost", "https://live.zendzend.com/cmaf/29375_399410/master.m3u8?HLS_version=ts"],
    ];
    for (const [id, provider, url] of cases) {
      const channel = channels.find((entry) => entry.id === id);
      expect(channel, id).toBeDefined();
      const stream = await resolveChannel(channel!);
      expect(stream).toEqual({ provider, url });
    }
  });

  it("resolves Freecaster-backed Belgian live channels", async () => {
    const cases: Array<[string, string, string]> = [
      ["telemb", "Télé MB", '"live_token":"telemb-token-123"'],
      ["rtc", "RTC Télé Liège", '<div class="freecaster-player" data-video-id="rtc-video-1234"></div>'],
      ["actv", "Antenne Centre TV", '"live_token":"actv-token-123"'],
      ["telesambre", "Télésambre", '"live_token":"telesambre-token-123"'],
      ["tvlux", "TV Lux", '<div class="freecaster-player" data-fc-token="tvlux-token-123"></div>'],
    ];
    for (const [id, provider, pageBody] of cases) {
      const fetchMock: typeof fetch = async (input) => {
        const url = String(input);
        if (url.includes("tvlocales-player.freecaster.com/embed/")) {
          return new Response(JSON.stringify({ video: { src: [{ src: `https://cdn.example.net/${id}/live.m3u8` }] } }), {
            status: 200, headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(pageBody, { status: 200, headers: { "Content-Type": "text/html" } });
      };
      const channel = channels.find((entry) => entry.id === id);
      expect(channel, id).toBeDefined();
      const stream = await resolveChannel(channel!, fetchMock);
      expect(stream).toMatchObject({ provider, url: `https://cdn.example.net/${id}/live.m3u8` });
      expect(stream?.headers?.Referer).toContain("https://");
    }
  });

  it("resolves BX1's public live player page", async () => {
    const channel = channels.find((entry) => entry.id === "bx1");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async () => new Response(
      '{"file": "https://cdn.example.net/bx1/live.m3u8"}',
      { status: 200, headers: { "Content-Type": "text/html" } },
    );
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "BX1", url: "https://cdn.example.net/bx1/live.m3u8",
    });
  });

  it("resolves ARTE live configuration using the catalogue language option", async () => {
    const channel = channels.find((entry) => entry.id === "arte");
    expect(channel?.options?.[0]).toBe("FR");
    const fetchMock: typeof fetch = async (input, init) => {
      expect(String(input)).toContain("/config/fr/LIVE");
      const headers = new Headers(init?.headers);
      expect(headers.get("accept")).toBe("application/vnd.api+json");
      expect(headers.get("authorization")).toMatch(/^Bearer /);
      return new Response(JSON.stringify({
        data: { attributes: { streams: [{ url: "https://cdn.example.net/arte/live.m3u8" }] } },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "ARTE", url: "https://cdn.example.net/arte/live.m3u8",
    });
  });

  it("resolves EPT World from its public player API", async () => {
    const channel = channels.find((entry) => entry.id === "eptw");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      expect(String(input)).toContain("codename=ept-world-live");
      return new Response(JSON.stringify({
        MediaFiles: [{ Formats: [{ Url: "https://cdn.example.net/ept-world/live.m3u8" }] }],
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "EPT World", url: "https://cdn.example.net/ept-world/live.m3u8",
    });
  });

  it("resolves TVMonaco's public external stream field", async () => {
    const channel = channels.find((entry) => entry.id === "tvmonaco");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (_input, init) => {
      expect(new Headers(init?.headers).get("referer")).toBe("https://videos.tvmonaco.com/content/le-direct");
      return new Response(JSON.stringify({
        external_stream: { url: "https://cdn.example.net/tvmonaco/live.m3u8" },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "TVMonaco", url: "https://cdn.example.net/tvmonaco/live.m3u8",
    });
  });

  it("maps TV5Monde Info and FBS to their public regional HLS feeds", async () => {
    const expected: Record<string, string> = {
      tv5mondeinfo: "https://ott.tv5monde.com/Content/HLS/Live/channel(info)/variant.m3u8",
      tv5mondefbs: "https://ott.tv5monde.com/Content/HLS/Live/channel(fbs)/variant.m3u8",
    };
    for (const [id, url] of Object.entries(expected)) {
      const channel = channels.find((entry) => entry.id === id);
      expect(channel, id).toBeDefined();
      expect(await resolveChannel(channel!)).toEqual({ provider: "TV5Monde", url });
    }
  });


  it("uses the current PBS Kids public eastern HLS feed", async () => {
    const channel = channels.find((entry) => entry.id === "pbskids");
    expect(channel).toBeDefined();
    expect(await resolveChannel(channel!)).toEqual({
      provider: "PBS Kids",
      url: "https://livestream.pbskids.org/out/v1/14507d931bbe48a69287e4850e53443c/est.m3u8",
    });
  });

  it("falls back from the retired ABC Uplynk feed to its public Akamai HLS origin", async () => {
    const channel = channels.find((entry) => entry.id === "abcnews");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async () => new Response(JSON.stringify({
      channel: { item: { "media-group": { "media-content": [{
        "@attributes": { type: "application/x-mpegURL", url: "https://content.uplynk.com/retired.m3u8" },
      }] } } },
    }), { status: 200, headers: { "Content-Type": "application/json" } });
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "ABC News",
      url: "https://abclive2-lh.akamaihd.net/i/abc_live11@423404/master.m3u8",
    });
  });

  it("requests NTV News24's public playback token with the source referrer", async () => {
    const channel = channels.find((entry) => entry.id === "ntvnews24");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input, init) => {
      expect(String(input)).toContain("/api/generate-pta");
      expect(new Headers(init?.headers).get("referer")).toBe("https://news.ntv.co.jp/live");
      return new Response(JSON.stringify({ pta: "public-playback-token" }), {
        status: 200, headers: { "Content-Type": "application/json" },
      });
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "日テレ News24",
      url: "https://n24-cdn-live-x.ntv.co.jp/ch01/index.m3u8?pta=public-playback-token",
    });
  });

  it("returns null for callbacks that have not been ported", async () => {
    const channel = channels.find((entry) => entry.enabled && entry.resolver && entry.resolver.includes("/resources/lib/channels/be/"));
    expect(channel).toBeDefined();
    expect(await resolveChannel(channel!)).toBeNull();
  });
});
