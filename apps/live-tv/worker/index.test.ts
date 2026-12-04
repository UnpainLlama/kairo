import { describe, expect, it } from "vitest";
import worker from "./index";
import { channels, regions } from "./catalogue";
import { listSupportedResolvers, resolveChannel } from "./adapters";

describe("Live TV route inventory", () => {
  it("maps all 31 region groups and the full 492-entry catalogue", () => {
    expect(regions).toHaveLength(31);
    expect(channels).toHaveLength(492);
    expect(channels.filter((channel) => channel.enabled)).toHaveLength(448);
    expect(channels.filter((channel) => !channel.enabled)).toHaveLength(44);
    expect(channels.filter((channel) => channel.enabled && channel.resolver)).toHaveLength(442);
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
      total: 492,
      enabled: 448,
      disabled: 44,
      directResolvers: 441,
      menuRoutes: 6,
      regions: 31,
    });
  });

  it("redirects visitor requests to the Kairo Live TV page", async () => {
    const response = await worker.fetch(
      new Request("https://live-tv.test/"),
      { APP_BASE_URL: "https://kairo.unpainllama.workers.dev" },
    );
    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("https://kairo.unpainllama.workers.dev/tv");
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

describe("Nickelodeon France", () => {
  it("registers the French Kids channel and resolves its IPTV playlist stream", async () => {
    const channel = channels.find((entry) => entry.regionCode === "fr" && entry.id === "nickelodeon");
    expect(channel).toMatchObject({
      name: "Nickelodeon (France)",
      enabled: true,
      group: "Kids",
      xmltvId: "Nickelodeon.fr@SD",
      resolver: "/resources/lib/channels/fr/nickelodeon:get_live_url",
    });
    await expect(resolveChannel(channel!)).resolves.toMatchObject({
      provider: "Nickelodeon France",
      url: "https://r.eu.cdn-redge.media/livehls/oeu/mt/live/nickelodeon/live.livx/playlist.m3u8",
    });
  });

  it("classifies the Nickelodeon France source as an HLS video manifest in diagnostics", async () => {
    const enabled = channels.filter((channel) => channel.enabled);
    const cursor = enabled.findIndex((channel) => channel.regionCode === "fr" && channel.id === "nickelodeon");
    expect(cursor).toBeGreaterThanOrEqual(0);
    const fetchMock: typeof fetch = async () => new Response("#EXTM3U\\n#EXT-X-VERSION:3\\n", {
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
    expect(payload.data.items[0].streamHost).toBe("r.eu.cdn-redge.media");
  });
});

describe("Resolver adapter contracts", () => {
  it("resolves Télé Maroc through its official Restream live player", async () => {
    const channel = channels.find((entry) => entry.regionCode === "ma" && entry.id === "télémaroc");
    expect(channel).toBeDefined();
    const requested: string[] = [];
    const fetchMock: typeof fetch = async (input) => {
      const url = new URL(String(input));
      requested.push(url.hostname);
      if (url.hostname === "www.telemaroc.tv") {
        return new Response('<iframe src="https://player.restream.io/?token=telemaroc-fixture-123"></iframe>', { status: 200 });
      }
      expect(url.hostname).toBe("player-backend.restream.io");
      expect(url.pathname).toBe("/public/videos/telemaroc-fixture-123");
      return new Response(JSON.stringify({ videoUrl: "https://cdn.example.net/telemaroc/live/master.m3u8" }), { status: 200 });
    };
    await expect(resolveChannel(channel!, fetchMock)).resolves.toMatchObject({
      provider: "Télé Maroc", url: "https://cdn.example.net/telemaroc/live/master.m3u8",
    });
    expect(requested).toEqual(["www.telemaroc.tv", "player-backend.restream.io"]);
  });


  it("resolves notélé from its official live page video source", async () => {
    const channel = channels.find((entry) => entry.regionCode === "be" && entry.id === "notele");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      expect(String(input)).toContain("notele.be/it105-md5-direct.html");
      return new Response('<video id="live"><source src="https://cdn.example.net/notele/live.m3u8"></video>', { status: 200 });
    };
    await expect(resolveChannel(channel!, fetchMock)).resolves.toMatchObject({
      provider: "notélé", url: "https://cdn.example.net/notele/live.m3u8",
    });
  });

  it("resolves TV Com and Boukè through the public Freecaster live player", async () => {
    const cases = [
      { region: "be", id: "tvcom", name: "TV Com", token: "tvcom-fixture" },
      { region: "be", id: "bouke", name: "Boukè", token: "bouke-fixture" },
    ];
    for (const item of cases) {
      const channel = channels.find((entry) => entry.regionCode === item.region && entry.id === item.id);
      expect(channel).toBeDefined();
      const fetchMock: typeof fetch = async (input) => {
        const url = new URL(String(input));
        if (url.hostname === "tvcom.be" || url.hostname === "www.tvcom.be") {
          return new Response('"live_token":"' + item.token + '"', { status: 200 });
        }
        if (url.hostname === "www.bouke.media" || url.hostname === "bouke.media") {
          return new Response('"live_token":"' + item.token + '"', { status: 200 });
        }
        expect(url.hostname).toBe("tvlocales-player.freecaster.com");
        expect(url.pathname).toBe("/embed/" + item.token + ".json");
        return new Response(JSON.stringify({ video: { src: [{ src: "https://cdn.example.net/" + item.id + "/live.m3u8" }] } }), { status: 200 });
      };
      await expect(resolveChannel(channel!, fetchMock)).resolves.toMatchObject({
        provider: item.name, url: "https://cdn.example.net/" + item.id + "/live.m3u8",
      });
    }
  });

  it("resolves ATB and Red Uno from their official Dailymotion live embeds", async () => {
    const cases = [
      { id: "atb", provider: "ATB Bolivia", host: "www.atb.com.bo", video: "x84eirw" },
      { id: "reduno", provider: "Red Uno", host: "www.reduno.com.bo", video: "x8vufvw" },
    ];
    for (const item of cases) {
      const channel = channels.find((entry) => entry.regionCode === "bo" && entry.id === item.id);
      expect(channel).toBeDefined();
      const fetchMock: typeof fetch = async (input) => {
        const url = new URL(String(input));
        if (url.hostname === item.host) {
          return new Response('<iframe src="https://www.dailymotion.com/embed/video/' + item.video + '"></iframe>', { status: 200 });
        }
        expect(url.hostname).toBe("www.dailymotion.com");
        return new Response(JSON.stringify({ qualities: { auto: [{ url: "https://cdn.example.net/" + item.id + "/master.m3u8" }] } }), { status: 200 });
      };
      await expect(resolveChannel(channel!, fetchMock)).resolves.toMatchObject({
        provider: item.provider, url: "https://cdn.example.net/" + item.id + "/master.m3u8",
      });
    }
  });

  it("resolves Real Madrid TV, Trece and Banat TV from official public player feeds", async () => {
    const cases = [
      {
        region: "es", id: "realmadridtv", provider: "Real Madrid TV",
        host: "www.realmadrid.com",
        body: JSON.stringify({ vurl: { en: "https://cdn.example.net/rmtv/live.m3u8", es: "https://cdn.example.net/rmtv/es.m3u8" } }),
      },
      {
        region: "es", id: "trece", provider: "Trece",
        host: "www.cope.es",
        body: JSON.stringify({ medias: [{ url: "https://cdn.example.net/trece/live.m3u8" }] }),
      },
      {
        region: "ro", id: "banat-tv", provider: "Banat TV",
        host: "www.btv.ro",
        body: '<script>player={source:"https://cdn.example.net/banat/live.m3u8"}</script>',
      },
    ];
    for (const item of cases) {
      const channel = channels.find((entry) => entry.regionCode === item.region && entry.id === item.id);
      expect(channel).toBeDefined();
      const fetchMock: typeof fetch = async (input) => {
        expect(new URL(String(input)).hostname).toBe(item.host);
        return new Response(item.body, { status: 200 });
      };
      await expect(resolveChannel(channel!, fetchMock)).resolves.toMatchObject({
        provider: item.provider,
        url: item.id === "realmadridtv" ? "https://cdn.example.net/rmtv/live.m3u8"
          : item.id === "trece" ? "https://cdn.example.net/trece/live.m3u8"
          : "https://www.btv.ro/hls/banat-tv.m3u8",
      });
    }
  });

  it("resolves Alpen-Welle and Die Neue Zeit from their public HLS endpoints", async () => {
    const cases = [
      { region: "ch", id: "alpenwelle", provider: "Alpen-Welle", url: "https://alpen-wellelivestream.vedge.infomaniak.com/livecast/ik:alpen-wellelivestream/manifest.m3u8" },
      { region: "ch", id: "dieneuezeit", provider: "Die Neue Zeit TV", url: "https://bild-und-ton.stream/die-neue-zeit-tv-live/smil:dnz-de.smil/playlist.m3u8" },
    ];
    for (const item of cases) {
      const channel = channels.find((entry) => entry.regionCode === item.region && entry.id === item.id);
      expect(channel).toBeDefined();
      await expect(resolveChannel(channel!)).resolves.toMatchObject({ provider: item.provider, url: item.url });
    }
  });

  it("resolves Panamericana TV from its official Dailymotion player embed", async () => {
    const channel = channels.find((entry) => entry.regionCode === "pe" && entry.id === "panamericana");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      const url = new URL(String(input));
      if (url.hostname === "panamericana.pe" || url.hostname === "www.panamericana.pe") {
        return new Response('<iframe allowfullscreen src="https://geo.dailymotion.com/player/x5poh.html?video=x774s7s"></iframe>', { status: 200 });
      }
      expect(url.hostname).toBe("www.dailymotion.com");
      expect(url.pathname).toBe("/player/metadata/video/x774s7s");
      return new Response(JSON.stringify({ qualities: { auto: [{ url: "https://cdn.example.net/panamericana/master.m3u8" }] } }), { status: 200 });
    };
    await expect(resolveChannel(channel!, fetchMock)).resolves.toMatchObject({
      provider: "Panamericana TV", url: "https://cdn.example.net/panamericana/master.m3u8",
    });
  });

  it("resolves Enlace through its official public live player frame", async () => {
    const channel = channels.find((entry) => entry.regionCode === "pe" && entry.id === "enlace");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      const url = new URL(String(input));
      if (url.hostname === "www.enlace.org") {
        return new Response('<iframe class="livevideo" src="https://componentes.enlace.org/live"></iframe>', { status: 200 });
      }
      expect(url.hostname).toBe("componentes.enlace.org");
      return new Response('link = [{"title":"Enlace en vivo","file":"https:\\\\/\\\\/cdn.example.net\\\\/enlace\\\\/live.m3u8"}]', { status: 200 });
    };
    await expect(resolveChannel(channel!, fetchMock)).resolves.toMatchObject({
      provider: "Enlace", url: "https://cdn.example.net/enlace/live.m3u8",
    });
  });

  it("uses the public official Banat TV HLS endpoint", async () => {
    const channel = channels.find((entry) => entry.regionCode === "ro" && entry.id === "banat-tv");
    expect(channel).toBeDefined();
    await expect(resolveChannel(channel!)).resolves.toMatchObject({
      provider: "Banat TV", url: "https://www.btv.ro/hls/banat-tv.m3u8",
    });
  });

  it("uses the public DieuTV HLS endpoint", async () => {
    const channel = channels.find((entry) => entry.regionCode === "ch" && entry.id === "dieutv");
    expect(channel).toBeDefined();
    await expect(resolveChannel(channel!)).resolves.toMatchObject({
      provider: "DieuTV", url: "https://cdn.katapy.io/cache/stream/katapytv/dieu/playlist.m3u8",
    });
  });


  it("resolves Turkuvaz A Spor through its official player and secure stream endpoint", async () => {
    const channel = channels.find((entry) => entry.regionCode === "tr" && entry.id === "asporhd");
    expect(channel).toBeDefined();
    const requests: string[] = [];
    const fetchMock: typeof fetch = async (input) => {
      const url = new URL(String(input));
      requests.push(url.hostname);
      if (url.hostname === "www.aspor.com.tr") {
        return new Response(
          '<div data-videoid="00000000-0000-0000-0000-000000000000" data-websiteid="9BBE055A-4CF6-4BC3-A675-D40E89B55B91"></div>',
          { status: 200 },
        );
      }
      if (url.hostname === "videojs.tmgrup.com.tr") {
        return new Response(JSON.stringify({
          success: true,
          video: { VideoId: "00000000-0000-0000-0000-000000000000", Title: "A Spor", VideoSmilUrl: "https://cdn.example.net/aspor/unused.m3u8" },
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      expect(url.hostname).toBe("securevideotoken.tmgrup.com.tr");
      expect(url.searchParams.get("url")).toContain("trkvz.daioncdn.net/aspor/");
      return new Response(JSON.stringify({
        Success: true, Url: "https://cdn.example.net/aspor/live/master.m3u8?token=fixture",
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    await expect(resolveChannel(channel!, fetchMock)).resolves.toMatchObject({
      provider: "Turkuvaz Media Group",
      url: "https://cdn.example.net/aspor/live/master.m3u8?token=fixture",
    });
    expect(requests).toEqual(["www.aspor.com.tr", "videojs.tmgrup.com.tr", "securevideotoken.tmgrup.com.tr"]);
  });

  it("resolves KTO from the official public live-player source", async () => {
    const channel = channels.find((entry) => entry.regionCode === "fr" && entry.id === "kto");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      expect(new URL(String(input)).hostname).toBe("www.ktotv.com");
      return new Response(
        "window.direct_video.src = 'https://cdn.example.net/kto/live/master.m3u8';",
        { status: 200, headers: { "Content-Type": "text/html" } },
      );
    };
    await expect(resolveChannel(channel!, fetchMock)).resolves.toMatchObject({
      provider: "KTO", url: "https://cdn.example.net/kto/live/master.m3u8",
    });
  });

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
    expect(listSupportedResolvers()).toHaveLength(103);
    const response = await worker.fetch(new Request("https://live-tv.test/api/health"), {});
    const payload = await response.json() as { data: Record<string, unknown> };
    expect(payload.data).toMatchObject({ portedResolverCallbacks: 103, enabledChannelsWithPortedAdapters: 231 });
  });

  it("resolves static public HLS adapters without provider requests", async () => {
    const cases: Array<[string, string, string]> = [
      ["lemanbleu", "Léman Bleu", "https://livevideo.vedge.infomaniak.com/livecast/naxoo/master.m3u8"],
      ["figarotv", "Figaro TV", "https://static.lefigaro.fr/secom/tnt.m3u8"],
      ["tvmonaco", "TVMonaco", "https://production-fast-mcrtv.content.okast.tv/channels/2116dc08-1959-465d-857f-3619daefb66b/b702b2b9-aebd-436c-be69-2118f56f3d86/master.m3u8"],
      ["rtc", "Qu4tre", "https://tvlocales-live.freecaster.com/rtc/95d2f6ec-22f7-4027-b23d-d5372116b2ad/95d2f6ec-22f7-4027-b23d-d5372116b2ad.isml/master.m3u8"],
      ["afriquemedia", "Afrique Media", "https://cloud.odysee.live/content/fe06b3cdc9412e359368b2455b6ea5e93856e382/master.m3u8"],
      ["canal9", "CANAL9", "https://livehd.vedge.infomaniak.com/livecast/ik:livehd/manifest.m3u8"],
      ["canalalpha", "CANALALPHA", "https://canalalpha.vedge.infomaniak.com/livecast/ik:canalalpha/playlist.m3u8"],
      ["latele", "LATELE", "https://latele2.vedge.infomaniak.com/livecast/ik:latele2/manifest.m3u8"],
      ["bruzz", "BRUZZ", "https://hls-origin01-bruzz.cdn02.rambla.be/main/adliveorigin-bruzz/_definst_/V3n5YY.smil/playlist.m3u8"],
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
      expect(stream).toMatchObject({ provider, url });
    }
  });

  it("resolves Freecaster-backed Belgian live channels", async () => {
    const cases: Array<[string, string, string]> = [
      ["telemb", "Télé MB", '"live_token":"telemb-token-123"'],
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

  it("uses ARTE's current language-specific public player API", async () => {
    const channel = channels.find((entry) => entry.id === "arte");
    expect(channel?.options?.[0]).toBe("FR");
    const fetchMock: typeof fetch = async (input, init) => {
      expect(String(input)).toBe("https://api.arte.tv/api/player/v2/config/fr/LIVE");
      expect(new Headers(init?.headers).get("authorization")).toContain("Bearer ");
      return new Response(JSON.stringify({
        data: { attributes: { streams: [{ url: "https://cdn.example.net/arte/fr/live.m3u8" }] } },
      }), { status: 200, headers: { "Content-Type": "application/vnd.api+json" } });
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "ARTE",
      url: "https://cdn.example.net/arte/fr/live.m3u8",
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

  it("uses the current TVMonaco Okast public feed", async () => {
    const channel = channels.find((entry) => entry.id === "tvmonaco");
    expect(channel).toBeDefined();
    expect(await resolveChannel(channel!)).toEqual({
      provider: "TVMonaco",
      url: "https://production-fast-mcrtv.content.okast.tv/channels/2116dc08-1959-465d-857f-3619daefb66b/b702b2b9-aebd-436c-be69-2118f56f3d86/master.m3u8",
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
      url: "https://abcnews-streams.akamaized.net/hls/live/2023560/abcnewshudson1/master.m3u8",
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


  it("resolves the RT Arabic official live page on its current domain", async () => {
    const channel = channels.find((entry) => entry.id === "rt");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      expect(String(input)).toBe("https://rtarabic.org/live/");
      return new Response(
        '<div class="live-player__main-video main-video" data-src="https://cdn.example.net/rt/live.m3u8"></div>',
        { status: 200, headers: { "Content-Type": "text/html" } },
      );
    };
    expect(await resolveChannel(channel!, fetchMock)).toMatchObject({
      provider: "RT", url: "https://cdn.example.net/rt/live.m3u8",
    });
  });

  it("resolves the Dailymotion public HLS metadata for France Inter", async () => {
    const channel = channels.find((entry) => entry.id === "franceinter");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      expect(url.pathname).toContain("/player/metadata/video/x17qw0a");
      expect(url.searchParams.get("embedder")).toContain("radiofrance.fr");
      expect(new Headers(init?.headers).get("referer")).toBe("https://www.dailymotion.com/");
      return new Response(JSON.stringify({
        qualities: { auto: [{ url: "https://cdn.example.net/france-inter/live.m3u8" }] },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    const stream = await resolveChannel(channel!, fetchMock);
    expect(stream).toMatchObject({
      provider: "France Inter",
      url: "https://cdn.example.net/france-inter/live.m3u8",
    });
  });

  it("resolves Public Sénat from its public Dailymotion embed", async () => {
    const channel = channels.find((entry) => entry.id === "publicsenat");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      const url = String(input);
      if (url === "https://www.publicsenat.fr/direct") {
        return new Response("<main>Le direct</main>", {
          status: 200, headers: { "Content-Type": "text/html" },
        });
      }
      if (url === "https://www.dailymotion.com/user/publicsenat/live") {
        return new Response('<a href="/video/xkxbzc">Public Sénat en direct</a>', {
          status: 200, headers: { "Content-Type": "text/html" },
        });
      }
      expect(url).toContain("/player/metadata/video/xkxbzc");
      return new Response(JSON.stringify({
        qualities: { auto: [{ url: "https://cdn.example.net/public-senat/live.m3u8" }] },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    expect(await resolveChannel(channel!, fetchMock)).toMatchObject({
      provider: "Public Sénat",
      url: "https://cdn.example.net/public-senat/live.m3u8",
    });
  });

  it("resolves Sport en France through its current public video and Dailymotion feeds", async () => {
    const channel = channels.find((entry) => entry.id === "sportenfrance");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("apisef.mytvchain.com")) {
        return new Response(JSON.stringify({ videos: [{ daily_id: "x9abc12" }] }), {
          status: 200, headers: { "Content-Type": "application/json" },
        });
      }
      expect(url).toContain("/player/metadata/video/x9abc12");
      return new Response(JSON.stringify({
        qualities: { auto: [{ url: "https://cdn.example.net/sport-france/live.m3u8" }] },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    expect(await resolveChannel(channel!, fetchMock)).toMatchObject({
      provider: "Sport en France",
      url: "https://cdn.example.net/sport-france/live.m3u8",
    });
  });

  it("uses a public non-DRM Brightcove source for Al Jazeera English", async () => {
    const channel = channels.find((entry) => entry.id === "aljazeera");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.includes("players.brightcove.net")) {
        return new Response('var player={policyKey:"public-policy-key"};', {
          status: 200, headers: { "Content-Type": "application/javascript" },
        });
      }
      expect(url).toContain("/playback/v1/accounts/665003303001/videos/6368602483112");
      expect(new Headers(init?.headers).get("accept")).toBe("application/json;pk=public-policy-key");
      return new Response(JSON.stringify({
        sources: [
          { src: "https://cdn.example.net/aljazeera/live.m3u8", type: "application/x-mpegURL" },
          { src: "https://cdn.example.net/aljazeera/drm.mpd", key_systems: { "com.widevine.alpha": {} } },
        ],
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    expect(await resolveChannel(channel!, fetchMock)).toMatchObject({
      provider: "Al Jazeera English",
      url: "https://cdn.example.net/aljazeera/live.m3u8",
    });
  });

  it("resolves Channel NewsAsia's public Brightcove player without using DRM sources", async () => {
    const channel = channels.find((entry) => entry.id === "channelnewsasia");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("channelnewsasia.com/watch")) {
        return new Response('<video-js data-account="123456789" data-player="abc123" data-video-id="cna456"></video-js>', {
          status: 200, headers: { "Content-Type": "text/html" },
        });
      }
      if (url.includes("players.brightcove.net")) {
        return new Response('var player={policyKey:"cna-policy-key"};', {
          status: 200, headers: { "Content-Type": "application/javascript" },
        });
      }
      return new Response(JSON.stringify({
        sources: [{ src: "https://cdn.example.net/cna/live.m3u8" }],
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    expect(await resolveChannel(channel!, fetchMock)).toMatchObject({
      provider: "Channel NewsAsia",
      url: "https://cdn.example.net/cna/live.m3u8",
    });
  });


  it("resolves CARAC1, CARAC2 and CARAC3 from the catalogue-specific public feeds", async () => {
    const expected: Record<string, string> = {
      CARAC1: "https://event.vedge.infomaniak.com/livecast/ik:event/manifest.m3u8",
      CARAC2: "https://onefmmd.vedge.infomaniak.com/livecast/ik:onefmmd/manifest.m3u8",
      CARAC3: "https://lfmmd.vedge.infomaniak.com/livecast/ik:lfmmd/manifest.m3u8",
      CARAC4: "https://edge17.vedge.infomaniak.com/livecast/ik:compack_media_1/playlist.m3u8",
    };
    for (const [id, url] of Object.entries(expected)) {
      const channel = channels.find((entry) => entry.id === id);
      expect(channel, id).toBeDefined();
      expect(await resolveChannel(channel!)).toEqual({ provider: id, url });
    }
  });

  it("extracts Tele M1's escaped contentUrl HLS source", async () => {
    const channel = channels.find((entry) => entry.id === "telem1");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async () => new Response(
      String.raw`{"contentUrl":"https:\/\/cdn.example.net\/telem1\/live.m3u8"}`,
      { status: 200, headers: { "Content-Type": "text/html" } },
    );
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "Tele M1",
      url: "https://cdn.example.net/telem1/live.m3u8",
    });
  });

  it("extracts Teleticino's public HLS file URL", async () => {
    const channel = channels.find((entry) => entry.id === "teleticino");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async () => new Response(
      '<script>{"file":"https://cdn.example.net/teleticino/live.m3u8"}</script>',
      { status: 200, headers: { "Content-Type": "text/html" } },
    );
    expect(await resolveChannel(channel!, fetchMock)).toMatchObject({
      provider: "Teleticino",
      url: "https://cdn.example.net/teleticino/live.m3u8",
    });
  });

  it("resolves TV7 Colmar's public DASH manifest from its player API", async () => {
    const channel = channels.find((entry) => entry.id === "tv7colmar");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.includes("/live/player?id=42")) {
        expect(url).toContain("mode=html");
        expect(new Headers(init?.headers).get("referer")).toBe("https://www.tv7.fr/");
        return new Response(JSON.stringify({
          files: { auto: "https://cdn.example.net/tv7colmar/live/manifest.mpd" },
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      expect(url).toBe("https://www.tv7.fr/");
      return new Response('<div class="HDR_VISIO" data-url="/live/player?id=42"></div>', {
        status: 200, headers: { "Content-Type": "text/html" },
      });
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "TV7 Colmar",
      url: "https://cdn.example.net/tv7colmar/live/manifest.mpd",
      headers: { Referer: "https://www.tv7.fr/" },
    });
  });

  it("resolves TL7 through its official Dailymotion live embed", async () => {
    const channel = channels.find((entry) => entry.id === "tl7");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("tl7.fr/direct.html")) {
        return new Response('<iframe src="https://www.dailymotion.com/embed/video/x8tl712"></iframe>', {
          status: 200, headers: { "Content-Type": "text/html" },
        });
      }
      expect(url).toContain("/player/metadata/video/x8tl712");
      return new Response(JSON.stringify({
        qualities: { auto: [{ url: "https://cdn.example.net/tl7/live.m3u8" }] },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    expect(await resolveChannel(channel!, fetchMock)).toMatchObject({
      provider: "TL7",
      url: "https://cdn.example.net/tl7/live.m3u8",
    });
  });

  it("resolves Sud Radio through its public Dailymotion iframe or documented fallback", async () => {
    const channel = channels.find((entry) => entry.id === "sudradio");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("dailymotion.com")) {
        expect(url).toContain("/player/metadata/video/x8jqxru");
        return new Response(JSON.stringify({
          qualities: { auto: [{ url: "https://cdn.example.net/sudradio/live.m3u8" }] },
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      expect(url).toContain("sudradio.fr");
      return new Response('<iframe data-src="https://www.dailymotion.com/video/x8jqxru"></iframe>', {
        status: 200, headers: { "Content-Type": "text/html" },
      });
      return new Response(JSON.stringify({
        qualities: { auto: [{ url: "https://cdn.example.net/sudradio/live.m3u8" }] },
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    expect(await resolveChannel(channel!, fetchMock)).toMatchObject({
      provider: "Sud Radio",
      url: "https://cdn.example.net/sudradio/live.m3u8",
    });
  });


  it("resolves TéléPaese from its current official live widget", async () => {
    const channel = channels.find((entry) => entry.id === "telepaese");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input, init) => {
      expect(String(input)).toBe("https://srv.webtvmanager.fr/live-stream-video-widget/viatelepaese");
      expect(new Headers(init?.headers).get("referer")).toBe("https://tv.telepaese.media/live5/");
      return new Response('<video><source src="https://cdn.example.net/telepaese/live.m3u8"></video>', {
        status: 200, headers: { "Content-Type": "text/html" },
      });
    };
    expect(await resolveChannel(channel!, fetchMock)).toMatchObject({
      provider: "TéléPaese",
      url: "https://cdn.example.net/telepaese/live.m3u8",
    });
  });

  it("resolves LN24 from its current official player page", async () => {
    const channel = channels.find((entry) => entry.id === "ln24");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      const url = String(input);
      if (url === "https://www.ln24.be/en-direct/") {
        return new Response('<a href="/rise-api/videoplayers/live.php?autoplay=on">LN24 en direct</a>', {
          status: 200, headers: { "Content-Type": "text/html" },
        });
      }
      return new Response('<video><source src="https://cdn.example.net/ln24/live.m3u8"></video>', {
        status: 200, headers: { "Content-Type": "text/html" },
      });
    };
    expect(await resolveChannel(channel!, fetchMock)).toMatchObject({
      provider: "LN24",
      url: "https://cdn.example.net/ln24/live.m3u8",
    });
  });

  it("extracts TVA's current public direct HLS URL from its channel page", async () => {
    const channel = channels.find((entry) => entry.id === "tva");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      expect(String(input)).toBe("https://www.qub.ca/tvaplus/tva/en-direct");
      return new Response(
        String.raw`<script>window.data={"videoSourceUrl":"https:\/\/cdn.example.net\/tva\/live.m3u8"}</script>`,
        { status: 200, headers: { "Content-Type": "text/html" } },
      );
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "TVA",
      url: "https://cdn.example.net/tva/live.m3u8",
    });
  });

  it("resolves Télé-Québec through its public EPG and non-DRM Brightcove source", async () => {
    const channel = channels.find((entry) => entry.id === "telequebec");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.includes("/api/epg?")) {
        expect(url).toContain("device_type=web");
        return new Response(JSON.stringify({
          data: { blocks: [{ widgets: [{ playlist: { contents: [{
            id: "tq-content-1", streams: [{ id: "tq-stream-1" }],
          }] } }] }] },
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (url.includes("/assets/tq-content-1/streams/tq-stream-1")) {
        expect(init?.method).toBe("POST");
        expect(String(init?.body)).toContain("device_type=web");
        return new Response(JSON.stringify({
          data: { stream: { video_provider_details: { account_id: "6101674910001" }, url: "tq-video-123" } },
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (url.includes("players.brightcove.net")) {
        return new Response('var player={policyKey:"tq-public-policy"};', {
          status: 200, headers: { "Content-Type": "application/javascript" },
        });
      }
      expect(url).toContain("/playback/v1/accounts/6101674910001/videos/tq-video-123");
      return new Response(JSON.stringify({
        sources: [
          { src: "https://cdn.example.net/telequebec/live.m3u8", type: "application/x-mpegURL" },
          { src: "https://cdn.example.net/telequebec/drm.mpd", key_systems: { "com.widevine.alpha": {} } },
        ],
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    expect(await resolveChannel(channel!, fetchMock)).toMatchObject({
      provider: "Télé-Québec",
      url: "https://cdn.example.net/telequebec/live.m3u8",
    });
  });


  it("resolves MATELE from its public static HLS endpoint", async () => {
    const channel = channels.find((entry) => entry.id === "matele");
    expect(channel).toBeDefined();
    expect(await resolveChannel(channel!)).toEqual({
      provider: "MATELE",
      url: "https://live.matele.be/hls/live.m3u8",
    });
  });

  it("resolves Canal Zoom from its public Freecaster live token", async () => {
    const channel = channels.find((entry) => entry.id === "canalzoom");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      expect(String(input)).toBe("https://www.canalzoom.be/direct");
      return new Response(
        '<script>window.player={"live_token":"95d2e3af-5ab8-45a9-9dc9-f544d006b5d5"}</script>',
        { status: 200, headers: { "Content-Type": "text/html" } },
      );
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "Canal Zoom",
      url: "https://tvlocales-live.freecaster.com/95d2e3af-5ab8-45a9-9dc9-f544d006b5d5/95d2e3af-5ab8-45a9-9dc9-f544d006b5d5.isml/master.m3u8",
    });
  });

  it("extracts 20 Minutes live HLS from the player JSON argument", async () => {
    const channel = channels.find((entry) => entry.id === "20minutes");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url === "https://www.20minutes.fr/tv/direct") {
        return new Response('<iframe allowfullscreen="true" src="https://www.ultimedia.com/deliver/generic/iframe/mdtk/01521514/zone/1/showtitle/1/src/qvrlxxf/visible/no"></iframe>', {
          status: 200, headers: { "Content-Type": "text/html" },
        });
      }
      expect(url).toBe("https://www.ultimedia.com/deliver/generic/iframe/mdtk/01521514/zone/1/showtitle/1/src/qvrlxxf/visible/no");
      expect(new Headers(init?.headers).get("referer")).toBe("https://www.20minutes.fr/tv/direct");
      return new Response(
        'DtkPlayer.init({"video":{"media_sources":{"live":{"src":"https://cdn.example.net/20minutes/live.m3u8"}}}}, {"topic":"live"})',
        { status: 200, headers: { "Content-Type": "text/javascript" } },
      );
    };
    expect(await resolveChannel(channel!, fetchMock)).toMatchObject({
      provider: "20 Minutes",
      url: "https://cdn.example.net/20minutes/live.m3u8",
    });
  });

  it("extracts a public HLS URL when the 20 Minutes embed no longer uses DtkPlayer.init", async () => {
    const channel = channels.find((entry) => entry.id === "20minutes");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      const url = String(input);
      if (url === "https://www.20minutes.fr/tv/direct") {
        return new Response('<iframe data-src="https://www.ultimedia.com/deliver/generic/iframe/mdtk/01521514/zone/1/showtitle/1/src/qvrlxxf/visible/no"></iframe>', {
          status: 200, headers: { "Content-Type": "text/html" },
        });
      }
      return new Response('window.liveSource = "https://cdn.example.net/20minutes/direct/live.m3u8";', {
        status: 200, headers: { "Content-Type": "text/javascript" },
      });
    };
    expect(await resolveChannel(channel!, fetchMock)).toMatchObject({
      provider: "20 Minutes",
      url: "https://cdn.example.net/20minutes/direct/live.m3u8",
    });
  });

  it("resolves TG4 only through its public non-DRM Brightcove HLS source", async () => {
    const channel = channels.find((entry) => entry.id === "tg4");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      const url = String(input);
      if (url === "https://www.tg4.ie/en/player/watch-live/home/") {
        return new Response(
          "VideoID = 6381234567891; initialize('data-account', 1234567890123); initialize('data-player', 'tg4-public');",
          { status: 200, headers: { "Content-Type": "text/html" } },
        );
      }
      if (url.includes("players.brightcove.net")) {
        return new Response('var player={policyKey:"tg4-public-policy"};', {
          status: 200, headers: { "Content-Type": "application/javascript" },
        });
      }
      expect(url).toContain("/playback/v1/accounts/1234567890123/videos/6381234567891");
      return new Response(JSON.stringify({
        sources: [
          { src: "https://cdn.example.net/tg4/live.m3u8", type: "application/x-mpegURL" },
          { src: "https://cdn.example.net/tg4/drm.mpd", key_systems: { "com.widevine.alpha": {} } },
        ],
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    expect(await resolveChannel(channel!, fetchMock)).toMatchObject({
      provider: "TG4",
      url: "https://cdn.example.net/tg4/live.m3u8",
    });
  });

  it("classifies HTTP 403 separately from other stream errors", async () => {
    const enabled = channels.filter((channel) => channel.enabled);
    const cursor = enabled.findIndex((channel) => channel.id === "arirang");
    const fetchMock: typeof fetch = async () => new Response("Forbidden", {
      status: 403, headers: { "Content-Type": "text/html" },
    });
    const response = await worker.fetch(
      new Request(`https://live-tv.test/api/live-tv/check?cursor=${cursor}&limit=1`, {
        headers: { Authorization: "Bearer test-token" },
      }),
      { LIVE_TV_DIAGNOSTICS_TOKEN: "test-token", FETCH: fetchMock },
    );
    const payload = await response.json() as { data: { items: Array<{ status: string; httpStatus: number }> } };
    expect(payload.data.items[0]).toMatchObject({ status: "http_403", httpStatus: 403 });
  });


  it("ports the MPT adapter for the public channel menu and playlist data", async () => {
    const channel = channels.find((entry) => entry.id === "MPT 1");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      const url = String(input);
      if (url === "https://play.mrt.com.mk/live") {
        return new Response('<ul><li><a href="/live/mrt1">МРТ 1</a></li></ul>', {
          status: 200, headers: { "Content-Type": "text/html" },
        });
      }
      return new Response('gxArCurrPlaylist = [[{"src":"https://cdn.example.net/mpt/mpt1/live.m3u8"}]];', {
        status: 200, headers: { "Content-Type": "text/html" },
      });
    };
    expect(await resolveChannel(channel!, fetchMock)).toMatchObject({
      provider: "MPT", url: "https://cdn.example.net/mpt/mpt1/live.m3u8",
    });
  });

  it("ports the SNRT public channel feed resolver", async () => {
    const channel = channels.find((entry) => entry.id === "57");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      const url = new URL(String(input));
      expect(url.origin + url.pathname).toBe("https://snrtlive.atlashoster.net/api/feeds-by-category");
      expect(url.searchParams.get("category")).toBe("3");
      return new Response(JSON.stringify([
        { id: 57, url: "https://cdn.example.net/snrt/alaoula/live.m3u8" },
      ]), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "SNRT", url: "https://cdn.example.net/snrt/alaoula/live.m3u8",
    });
  });

  it("ports ERT's public live API and prefers HLS over DASH", async () => {
    const channel = channels.find((entry) => entry.id === "ept1");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      expect(new URL(String(input)).searchParams.get("codename")).toBe("ept1-live");
      return new Response(JSON.stringify({
        MediaFiles: [{ Formats: [
          { Url: "https://cdn.example.net/ert/live/manifest.mpd" },
          { Url: "https://cdn.example.net/ert/live/index.m3u8" },
        ] }],
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "ERT", url: "https://cdn.example.net/ert/live/index.m3u8",
    });
  });

  it("ports TVP's public non-DRM VOD live products", async () => {
    const channel = channels.find((entry) => entry.id === "tvpabc");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      const url = new URL(String(input));
      expect(url.pathname).toBe("/api/products/399704/videos/playlist");
      expect(url.searchParams.get("videoType")).toBe("LIVE");
      return new Response(JSON.stringify({
        sources: { HLS: [{ src: "https://cdn.example.net/tvp/tvpabc/live.m3u8" }] },
        drm: {},
      }), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "TVP", url: "https://cdn.example.net/tvp/tvpabc/live.m3u8",
    });
  });

  it("does not extract a TVP stream that requires Widevine DRM", async () => {
    const channel = channels.find((entry) => entry.id === "tvpabc");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async () => new Response(JSON.stringify({
      sources: { DASH: [{ src: "https://cdn.example.net/tvp/protected.mpd" }] },
      drm: { WIDEVINE: { src: "https://license.example.net/widevine" } },
    }), { status: 200, headers: { "Content-Type": "application/json" } });
    await expect(resolveChannel(channel!, fetchMock)).rejects.toThrow(/Widevine DRM/);
  });

  it("ports Mediaset public geoIT HLS feeds", async () => {
    const channel = channels.find((entry) => entry.id === "C5");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async () => new Response(JSON.stringify({
      entries: [{
        callSign: "C5",
        tuningInstruction: {
          "urn:theplatform:tv:location:any": [{
            format: "application/x-mpegURL",
            assetTypes: ["geoIT"],
            publicUrls: ["https://cdn.example.net/mediaset/canale5/live.m3u8"],
          }],
        },
      }],
    }), { status: 200, headers: { "Content-Type": "application/json" } });
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "Mediaset", url: "https://cdn.example.net/mediaset/canale5/live.m3u8",
    });
  });

  it("ports RaiPlay live JSON and its public HLS redirect document", async () => {
    const channel = channels.find((entry) => entry.id === "rainews24");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("/dirette/rainews24.json")) {
        return new Response(JSON.stringify({
          video: { content_url: "https://mediapolis.rai.it/relinker/relinkerServlet.htm?cont=rai-live" },
        }), { status: 200, headers: { "Content-Type": "application/json" } });
      }
      expect(new URL(url).searchParams.get("output")).toBe("64");
      return new Response("<video><![CDATA[https://cdn.example.net/rai/rainews24/live.m3u8]]></video>", {
        status: 200, headers: { "Content-Type": "application/xml" },
      });
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "RaiPlay", url: "https://cdn.example.net/rai/rainews24/live.m3u8",
    });
  });

  it("classifies a resolver-stage HTTP 403 as provider-restricted access, not extraction failure", async () => {
    const enabled = channels.filter((channel) => channel.enabled);
    const cursor = enabled.findIndex((channel) => channel.id === "bx1");
    expect(cursor).toBeGreaterThanOrEqual(0);
    const fetchMock: typeof fetch = async () => new Response("Forbidden", {
      status: 403, headers: { "Content-Type": "text/plain" },
    });
    const response = await worker.fetch(
      new Request("https://live-tv.test/api/live-tv/check?cursor=" + cursor + "&limit=1", {
        headers: { Authorization: "Bearer test-token" },
      }),
      { LIVE_TV_DIAGNOSTICS_TOKEN: "test-token", FETCH: fetchMock },
    );
    const payload = await response.json() as { data: { items: Array<{ status: string; httpStatus?: number }> } };
    expect(payload.data.items[0]).toMatchObject({ status: "provider_restricted", httpStatus: 403 });
  });

  it("classifies an authentication redirect as auth_required", async () => {
    const enabled = channels.filter((channel) => channel.enabled);
    const cursor = enabled.findIndex((channel) => channel.id === "tva");
    expect(cursor).toBeGreaterThanOrEqual(0);
    const fetchMock: typeof fetch = async () => {
      throw new Error("Too many redirects: https://www.qub.ca/api/silent-auth, https://connect.qub.ca/authorize");
    };
    const response = await worker.fetch(
      new Request("https://live-tv.test/api/live-tv/check?cursor=" + cursor + "&limit=1", {
        headers: { Authorization: "Bearer test-token" },
      }),
      { LIVE_TV_DIAGNOSTICS_TOKEN: "test-token", FETCH: fetchMock },
    );
    const payload = await response.json() as { data: { items: Array<{ status: string }> } };
    expect(payload.data.items[0].status).toBe("auth_required");
  });

  it("ports RTV Slovenija's six-channel public live API resolver", async () => {
    const channel = channels.find((entry) => entry.regionCode === "si" && entry.id === "slo1");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      const url = String(input);
      if (url.includes("/tv/vzivo/tvs1")) {
        return new Response('<script>var client_id="slovenia-client"&lang=en;</script>', { status: 200 });
      }
      expect(url).toContain("/ava/getLiveStream/tv.slo1");
      expect(new URL(url).searchParams.get("client_id")).toBe("slovenia-client");
      return new Response('ava_({"response":{"mediaFiles":[{"streamer":"https://cdn.rtvslo.si/live/","file":"slo1.m3u8"}]}})', { status: 200 });
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "RTV Slovenija", url: "https://cdn.rtvslo.si/live/slo1.m3u8",
    });
  });

  it("ports ATV Peru's official page streamUrl for ATV and ATV+", async () => {
    const channel = channels.find((entry) => entry.regionCode === "pe" && entry.id === "atv");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async () => new Response(
      '<script>var player={"streamUrl":"https://cdn.atv.pe/live/atv.m3u8"};</script>',
      { status: 200 },
    );
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "ATV Peru", url: "https://cdn.atv.pe/live/atv.m3u8",
    });
  });

  it("resolves Bolivia TV using its official Dailymotion live embed", async () => {
    const channel = channels.find((entry) => entry.regionCode === "bo" && entry.id === "bolivia_tv");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      const url = String(input);
      if (new URL(url).hostname === "www.boliviatv.bo") {
        return new Response('<iframe src="https://www.dailymotion.com/embed/video/x9bolivia"></iframe>', { status: 200 });
      }
      expect(new URL(url).hostname).toBe("www.dailymotion.com");
      expect(new URL(url).searchParams.get("embedder")).toBe("www.boliviatv.bo");
      return new Response(JSON.stringify({ qualities: { auto: [{ url: "https://cdn.example.net/bolivia/live.m3u8" }] } }), { status: 200 });
    };
    expect(await resolveChannel(channel!, fetchMock)).toMatchObject({
      provider: "Bolivia TV", url: "https://cdn.example.net/bolivia/live.m3u8",
    });
  });

  it("resolves Nessma TV using its official Dailymotion live embed", async () => {
    const channel = channels.find((entry) => entry.regionCode === "tn" && entry.id === "nessma");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      const url = String(input);
      if (new URL(url).hostname === "www.nessma.tv") {
        return new Response('<iframe src="https://www.dailymotion.com/embed/video/x9nessma"></iframe>', { status: 200 });
      }
      expect(new URL(url).searchParams.get("embedder")).toBe("www.nessma.tv");
      return new Response(JSON.stringify({ qualities: { auto: [{ url: "https://cdn.example.net/nessma/live.m3u8" }] } }), { status: 200 });
    };
    expect(await resolveChannel(channel!, fetchMock)).toMatchObject({
      provider: "Nessma TV", url: "https://cdn.example.net/nessma/live.m3u8",
    });
  });

  it("ports Atomic TV and Atomic Academy from their official channel websites", async () => {
    const channel = channels.find((entry) => entry.regionCode === "ro" && entry.id === "atomictv");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      expect(String(input)).toBe("https://www.atomictv.ro/");
      return new Response('<video><source src="https://atomic.streamnet.ro/atomictv.m3u8"></video>', { status: 200 });
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "Atomic TV", url: "https://atomic.streamnet.ro/atomictv.m3u8",
    });
  });

  it("resolves SRG SSR through its official non-DRM HLS resource and token API", async () => {
    const channel = channels.find((entry) => entry.regionCode === "ch" && entry.id === "rtsun");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      const url = new URL(String(input));
      if (url.hostname === "www.rts.ch") {
        return new Response(JSON.stringify({ data: [{ title: "RTS 1", id: "live-rts1" }] }), { status: 200 });
      }
      if (url.hostname === "il.srgssr.ch") {
        expect(url.pathname).toContain("/urn:rts:video:live-rts1.json");
        expect(url.searchParams.get("onlyChapters")).toBe("false");
        return new Response(JSON.stringify({
          chapterList: [{
            urn: "live-rts1",
            resourceList: [
              { protocol: "DASH", quality: "HD", drmList: [{ system: "widevine" }], url: "https://drm.example.net/manifest.mpd" },
              { protocol: "HLS", quality: "HD", drmList: [], url: "https://cdn.example.net/rts/live/index.m3u8" },
            ],
          }],
        }), { status: 200 });
      }
      expect(url.hostname).toBe("tp.srgssr.ch");
      expect(url.searchParams.get("acl")).toBe("/rts/live/*");
      return new Response(JSON.stringify({ token: { authparams: "hdnea=token123&expires=9999999999" } }), { status: 200 });
    };
    const stream = await resolveChannel(channel!, fetchMock);
    expect(stream?.provider).toBe("SRG SSR");
    const resolved = new URL(stream!.url);
    expect(resolved.hostname).toBe("cdn.example.net");
    expect(resolved.searchParams.get("hdnea")).toBe("token123");
  });

  it("refuses SRG SSR resources when only DRM-protected media is available", async () => {
    const channel = channels.find((entry) => entry.regionCode === "ch" && entry.id === "rtsun");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      const url = new URL(String(input));
      if (url.hostname === "www.rts.ch") {
        return new Response(JSON.stringify({ data: [{ title: "RTS 1", id: "live-rts1" }] }), { status: 200 });
      }
      if (url.hostname === "il.srgssr.ch") {
        return new Response(JSON.stringify({
          chapterList: [{
            urn: "live-rts1",
            resourceList: [
              { protocol: "DASH", quality: "HD", drmList: [{ system: "widevine" }], url: "https://drm.example.net/manifest.mpd" },
            ],
          }],
        }), { status: 200 });
      }
      throw new Error("A DRM-only response must not call the token endpoint");
    };
    await expect(resolveChannel(channel!, fetchMock)).rejects.toThrow(/provider-restricted/i);
  });

  it("excludes RTS Couleur 3 as audio and never exposes it in TV discovery", async () => {
    const response = await worker.fetch(
      new Request("https://live-tv.test/api/live-tv/channels?region=ch&enabled=true&limit=100"), {},
    );
    const payload = await response.json() as { data: Array<{ id: string }> };
    expect(payload.data.map((channel) => channel.id)).not.toContain("rtscouleur3");
    const enabled = channels.filter((channel) => channel.enabled);
    const cursor = enabled.findIndex((channel) => channel.regionCode === "ch" && channel.id === "rtscouleur3");
    expect(cursor).toBeGreaterThanOrEqual(0);
    const checked = await worker.fetch(
      new Request("https://live-tv.test/api/live-tv/check?cursor=" + cursor + "&limit=1", {
        headers: { Authorization: "Bearer test-token" },
      }),
      { LIVE_TV_DIAGNOSTICS_TOKEN: "test-token" },
    );
    const data = await checked.json() as { data: { items: Array<{ status: string; mediaKind?: string }> } };
    expect(data.data.items[0]).toMatchObject({ status: "not_ported", mediaKind: "audio" });
  });

  it("resolves DMAX through the official Doğuş live HLS page", async () => {
    const channel = channels.find((entry) => entry.regionCode === "tr" && entry.id === "dmax");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async () => new Response("daionUrl : 'https://dogus.ercdn.net/dmax/index.m3u8?token=fixture'", { status: 200 });
    const stream = await resolveChannel(channel!, fetchMock);
    expect(stream?.provider).toBe("Doğuş TV");
    expect(new URL(stream!.url).hostname).toBe("dogus-live.ercdn.net");
  });
  it("resolves Bloomberg HT through the official Ciner live page", async () => {
    const channel = channels.find((entry) => entry.regionCode === "tr" && entry.id === "bloomberght");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async () => new Response('var videoUrl = "https://cdn.example.net/bloomberght/live.m3u8";', { status: 200 });
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "Ciner Group", url: "https://cdn.example.net/bloomberght/live.m3u8",
    });
  });
  it("resolves Kanal 7 Avrupa through its official live source list", async () => {
    const channel = channels.find((entry) => entry.regionCode === "tr" && entry.id === "kanal7avrupa");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async () => new Response(
      "'video-source','https://cdn.example.net/kanal7/main.m3u8','video-source','https://cdn.example.net/kanal7/europe.m3u8'",
      { status: 200 },
    );
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "Kanal 7", url: "https://cdn.example.net/kanal7/europe.m3u8",
    });
  });

  it("resolves CCTV-13 through the official CCTV live API", async () => {
    const channel = channels.find((entry) => entry.regionCode === "cn" && entry.id === "cctv13");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      const url = new URL(String(input));
      expect(url.origin + url.pathname).toBe("https://vdn.live.cntv.cn/api2/liveHtml5.do");
      expect(url.searchParams.get("channel")).toBe("pa://cctv_p2p_hdcctv13");
      expect(url.searchParams.get("client")).toBe("html5");
      return new Response('var html5VideoData = {"hls_url":{"hls2":"https://cdn.example.net/cctv13/live.m3u8"}};', { status: 200 });
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "CCTV", url: "https://cdn.example.net/cctv13/live.m3u8",
    });
  });

  it("resolves US QVC from its current official live TV page", async () => {
    const channel = channels.find((entry) => entry.regionCode === "wo" && entry.id === "qvc");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      expect(String(input)).toBe("https://www.qvc.com/content/shop-live-tv.html");
      return new Response(
        'oLiveStreams={"QVC":{"url":"https://cdn.example.net/qvc/live.m3u8"}},liveDefaultChannel',
        { status: 200 },
      );
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "QVC", url: "https://cdn.example.net/qvc/live.m3u8",
    });
  });

  it("resolves QVC Japan from its official live stream configuration", async () => {
    const channel = channels.find((entry) => entry.regionCode === "jp" && entry.id === "qvc");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async () => new Response(
      'oLiveStreams={"QVC":{"url":"https://cdn.example.net/qvcjp/live.m3u8"}},liveDefaultChannel',
      { status: 200 },
    );
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "QVC Japan", url: "https://cdn.example.net/qvcjp/live.m3u8",
    });
  });

  it("resolves Beyaz TV from its official live page videoUrl", async () => {
    const channel = channels.find((entry) => entry.regionCode === "tr" && entry.id === "beyaz");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async () => new Response(
      'var videoUrl = "https://cdn.example.net/beyaz/live.m3u8";', { status: 200 },
    );
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "Beyaz TV", url: "https://cdn.example.net/beyaz/live.m3u8",
    });
  });

  it("resolves TVNET from its official live page source element", async () => {
    const channel = channels.find((entry) => entry.regionCode === "tr" && entry.id === "tvnet");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async () => new Response(
      '<video><source src="https://cdn.example.net/tvnet/live.m3u8"></video>', { status: 200 },
    );
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "TVNET", url: "https://cdn.example.net/tvnet/live.m3u8",
    });
  });

  it("resolves CNN Türk from its official live page contentUrl", async () => {
    const channel = channels.find((entry) => entry.regionCode === "tr" && entry.id === "cnnturk");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      expect(String(input)).toBe("https://www.cnnturk.com/canli-yayin");
      return new Response(
        '{"contentUrl":"https://cdn.dogannet.tv/cnnturk/live.m3u8"}',
        { status: 200 },
      );
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "CNN Türk", url: "https://live.duhnet.tv/cnnturk/live.m3u8",
    });
  });

  it("resolves Teve2 from its official live page contentUrl", async () => {
    const channel = channels.find((entry) => entry.regionCode === "tr" && entry.id === "teve2");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      expect(String(input)).toBe("https://www.teve2.com.tr/canli-yayin");
      return new Response(
        '{"contentUrl":"https://cdn.example.net/teve2/live.m3u8"}',
        { status: 200 },
      );
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "Teve2", url: "https://cdn.example.net/teve2/live.m3u8",
    });
  });

  it("resolves Haber Global through its official Dailymotion live embed", async () => {
    const channel = channels.find((entry) => entry.regionCode === "tr" && entry.id === "haberglobal");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      const url = new URL(String(input));
      if (url.origin === "https://haberglobal.com") {
        expect(url.pathname).toBe("/canli-yayin");
        return new Response('<div data-video="x9haber01"></div>', { status: 200 });
      }
      expect(url.origin).toBe("https://www.dailymotion.com");
      expect(url.pathname).toBe("/player/metadata/video/x9haber01");
      expect(url.searchParams.get("embedder")).toBe("haberglobal.com");
      return Response.json({
        qualities: { auto: [{ url: "https://cdn.example.net/haberglobal/live.m3u8" }] },
      }, { status: 200 });
    };
    expect(await resolveChannel(channel!, fetchMock)).toMatchObject({
      provider: "Haber Global", url: "https://cdn.example.net/haberglobal/live.m3u8",
    });
  });

  it("resolves the three BFM television services from their official live pages", async () => {
    const expected = new Map([
      ["BFM TV", "https://www.bfmtv.com/en-direct/"],
      ["BFM Business", "https://www.bfmtv.com/economie/en-direct/"],
      ["BFM2", "https://www.bfmtv.com/en-direct/bfm2"],
    ]);
    for (const [channelId, pageUrl] of expected) {
      const channel = channels.find((entry) => entry.regionCode === "fr" && entry.id === channelId);
      expect(channel).toBeDefined();
      const streamUrl = "https://cdn.example.net/bfm/" + encodeURIComponent(channelId) + "/live.m3u8";
      const fetchMock: typeof fetch = async (input) => {
        expect(String(input)).toBe(pageUrl);
        return new Response(
          '<div class="bitmovin-player-container" data-video-url="' + streamUrl + '"></div>',
          { status: 200 },
        );
      };
      expect(await resolveChannel(channel!, fetchMock)).toEqual({
        provider: channelId, url: streamUrl, headers: { Referer: pageUrl },
      });
    }
  });

  it("resolves Sky News using its official public Brightcove live player", async () => {
    const channel = channels.find((entry) => entry.regionCode === "uk" && entry.id === "skynews");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      if (url.href === "https://news.sky.com/watch-live") {
        return new Response(
          '<div class="ui-video-player" data-account-id="1234567890001" data-player-id="default" data-video-id="9876543210001"></div>',
          { status: 200 },
        );
      }
      if (url.hostname === "players.brightcove.net") {
        expect(url.pathname).toBe("/1234567890001/default_default/index.min.js");
        expect(new Headers(init?.headers).get("referer")).toBe("https://news.sky.com/watch-live");
        return new Response('window.videojs={policyKey:"test-public-policy-key"};', { status: 200 });
      }
      expect(url.hostname).toBe("edge.api.brightcove.com");
      expect(url.pathname).toBe("/playback/v1/accounts/1234567890001/videos/ref%3A9876543210001");
      expect(new Headers(init?.headers).get("accept")).toBe("application/json;pk=test-public-policy-key");
      return Response.json({
        sources: [{ src: "https://cdn.example.net/sky-news/live.m3u8" }],
      }, { status: 200 });
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "Sky News",
      url: "https://cdn.example.net/sky-news/live.m3u8",
      headers: { Referer: "https://news.sky.com/watch-live" },
    });
  });

  it("resolves 24 TV from its official live HLS player", async () => {
    const channel = channels.find((entry) => entry.regionCode === "tr" && entry.id === "24tv");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      expect(String(input)).toBe("https://www.yirmidort.tv/canli-yayin/");
      return new Response('<video><source src="https://cdn.example.net/24tv/live.m3u8"></video>', { status: 200 });
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "24 TV", url: "https://cdn.example.net/24tv/live.m3u8",
    });
  });

  it("resolves 360 TV from its official live HLS player", async () => {
    const channel = channels.find((entry) => entry.regionCode === "tr" && entry.id === "360tv");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      expect(String(input)).toBe("https://www.tv360.com.tr/canli-yayin");
      return new Response('<video><source src="https://cdn.example.net/360tv/live.m3u8"></video>', { status: 200 });
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "360 TV", url: "https://cdn.example.net/360tv/live.m3u8",
    });
  });

  it("resolves TV8 from its official live HLS player and rejects the unverified international variant", async () => {
    const channel = channels.find((entry) => entry.regionCode === "tr" && entry.id === "tv8");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      expect(String(input)).toBe("https://www.tv8.com.tr/canli-yayin");
      return new Response('var videoUrl = "https://tv8-live.daioncdn.net/tv8/tv8.m3u8?app=tv8_web";', { status: 200 });
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "TV8", url: "https://tv8-live.daioncdn.net/tv8/tv8.m3u8?app=tv8_web",
    });
    const international = channels.find((entry) => entry.regionCode === "tr" && entry.id === "tv8int");
    await expect(resolveChannel(international!, fetchMock)).rejects.toThrow(/separately verified public player source/i);
  });

  it("resolves LRT's official live API for the three Lithuanian TV services", async () => {
    const channel = channels.find((entry) => entry.regionCode === "lt" && entry.id === "LTV1");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      expect(new URL(String(input)).hostname).toBe("www.lrt.lt");
      return new Response(JSON.stringify({ response: { data: { content: "https://cdn.example.net/lrt/live.m3u8" } } }), { status: 200 });
    };
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "Lithuanian LRT", url: "https://cdn.example.net/lrt/live.m3u8",
    });
  });

  it("resolves Medi1 public EasyBroadcast events and token authentication", async () => {
    const channel = channels.find((entry) => entry.regionCode === "ma" && entry.id === "MEDI1TV Maghreb");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async (input) => {
      const url = new URL(String(input));
      if (url.hostname === "idara.medi1tv.ma") {
        return new Response(JSON.stringify([{ titre: "Medi1 Maghreb", link: "https://player.easybroadcast.io/events/medi1-live" }]), { status: 200 });
      }
      if (url.hostname === "player.easybroadcast.io") {
        return new Response(JSON.stringify({ stream: "https://cdn.example.net/medi1/master.m3u8", token_authentication: true }), { status: 200 });
      }
      expect(url.hostname).toBe("token.easybroadcast.io");
      return new Response("hdnea=medi1token&expires=9999999999", { status: 200 });
    };
    const stream = await resolveChannel(channel!, fetchMock);
    expect(stream?.provider).toBe("Medi1");
    const parsed = new URL(stream!.url);
    expect(parsed.hostname).toBe("cdn.example.net");
    expect(parsed.searchParams.get("hdnea")).toBe("medi1token");
  });

  it("resolves Kanal D and Euro D from their official public live page", async () => {
    const channel = channels.find((entry) => entry.regionCode === "tr" && entry.id === "kanald");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async () => new Response(
      '{"contentUrl":"https:\\/\\/media.duhnet.tv\\/kanalddainp\\/master.m3u8"}',
      { status: 200 },
    );
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "Doğan TV", url: "https://media.duhnet.tv/kanalddainp/master.m3u8",
    });
  });

  it("resolves QVC Japan from its official live configuration", async () => {
    const channel = channels.find((entry) => entry.regionCode === "jp" && entry.id === "qvc");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async () => new Response(
      'oLiveStreams={"QVC":{"url":"https://cdn.example.net/qvcjp/live.m3u8"}},liveDefaultChannel',
      { status: 200 },
    );
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "QVC Japan", url: "https://cdn.example.net/qvcjp/live.m3u8",
    });
  });

  it("resolves Beyaz TV from its official live page", async () => {
    const channel = channels.find((entry) => entry.regionCode === "tr" && entry.id === "beyaz");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async () => new Response('var videoUrl = "https://cdn.example.net/beyaz/live.m3u8";', { status: 200 });
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "Beyaz TV", url: "https://cdn.example.net/beyaz/live.m3u8",
    });
  });

  it("resolves TVNET from its official live source element", async () => {
    const channel = channels.find((entry) => entry.regionCode === "tr" && entry.id === "tvnet");
    expect(channel).toBeDefined();
    const fetchMock: typeof fetch = async () => new Response('<video><source src="https://cdn.example.net/tvnet/live.m3u8"></video>', { status: 200 });
    expect(await resolveChannel(channel!, fetchMock)).toEqual({
      provider: "TVNET", url: "https://cdn.example.net/tvnet/live.m3u8",
    });
  });

  it("ports TRT's HLS URL family for catalogue TV IDs", async () => {
    const channel = channels.find((entry) => entry.regionCode === "tr" && entry.id === "trt1");
    expect(channel).toBeDefined();
    expect(await resolveChannel(channel!)).toEqual({ provider: "TRT", url: "https://tv-trt1.medya.trt.com.tr/master.m3u8" });
  });
  it("ports RTVE's HLS URL family for catalogue TV IDs", async () => {
    const channel = channels.find((entry) => entry.regionCode === "es" && entry.id === "tdp");
    expect(channel).toBeDefined();
    expect(await resolveChannel(channel!)).toEqual({ provider: "RTVE", url: "https://rtvelivestream-lvlt.rtve.es/tdp/tdp_main.m3u8" });
  });
  it("excludes radio-only catalogue entries from television discovery", async () => {
    const response = await worker.fetch(new Request("https://live-tv.test/api/live-tv/channels?region=mk&enabled=true&limit=100"), {});
    const payload = await response.json() as { data: Array<{ id: string; name: string }> };
    expect(payload.data.some((channel) => /радио/i.test(channel.name))).toBe(false);
    expect(payload.data.map((channel) => channel.id)).toContain("МРТ 1 САТ");
  });
  it("labels radio catalogue entries as audio and never counts them as TV", async () => {
    const enabled = channels.filter((channel) => channel.enabled);
    const cursor = enabled.findIndex((channel) => channel.regionCode === "be" && channel.id === "mnm");
    expect(cursor).toBeGreaterThanOrEqual(0);
    const response = await worker.fetch(
      new Request("https://live-tv.test/api/live-tv/check?cursor=" + cursor + "&limit=1", {
        headers: { Authorization: "Bearer test-token" },
      }),
      { LIVE_TV_DIAGNOSTICS_TOKEN: "test-token" },
    );
    const payload = await response.json() as { data: { items: Array<{ status: string; mediaKind?: string }> } };
    expect(payload.data.items[0]).toMatchObject({ status: "not_ported", mediaKind: "audio" });
  });
  it("rejects an unapproved provider redirect before contacting the destination", async () => {
    const channel = channels.find((entry) => entry.regionCode === "wo" && entry.id === "france24");
    expect(channel).toBeDefined();
    const requested: string[] = [];
    const fetchMock: typeof fetch = async (input) => {
      requested.push(String(input));
      return new Response(null, { status: 302, headers: { Location: "https://unapproved.example/stream.json" } });
    };
    await expect(resolveChannel(channel!, fetchMock)).rejects.toThrow(/unapproved host/i);
    expect(requested).toHaveLength(1);
    expect(requested[0]).toContain("apis.france24.com");
  });
  it("returns null for callbacks that have not been ported", async () => {
    const channel = channels.find((entry) => entry.enabled && entry.resolver && entry.resolver.includes("/resources/lib/channels/be/") && entry.id !== "citymusic");
    expect(channel).toBeDefined();
    expect(await resolveChannel(channel!)).toBeNull();
  });

describe("Live TV public playback sessions", () => {
  it("requires the encrypted playback secret before preparing streams", async () => {
    const response = await worker.fetch(new Request("https://live-tv.test/api/live-tv/playback/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ regionCode: "wo", channelId: "arirang" }),
    }), {});
    expect(response.status).toBe(503);
    const payload = await response.json() as { error?: { code?: string } };
    expect(payload.error?.code).toBe("PLAYBACK_NOT_CONFIGURED");
  });

  it("creates an encrypted HLS session and rewrites segment and key references", async () => {
    const manifest = [
      "#EXTM3U",
      "#EXT-X-VERSION:3",
      '#EXT-X-KEY:METHOD=AES-128,URI="live-key.bin"',
      "#EXTINF:6.0,",
      "segment-001.ts",
      "#EXT-X-ENDLIST",
    ].join("\n");
    const fetchMock: typeof fetch = async () => new Response(manifest, {
      status: 200,
      headers: { "Content-Type": "application/vnd.apple.mpegurl" },
    });
    const env = { LIVE_TV_PLAYBACK_SECRET: "test-playback-secret", FETCH: fetchMock };
    const sessionResponse = await worker.fetch(new Request("https://live-tv.test/api/live-tv/playback/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ regionCode: "wo", channelId: "arirang" }),
    }), env);
    expect(sessionResponse.status).toBe(200);
    const payload = await sessionResponse.json() as {
      success: boolean;
      data?: { url: string; format: string; expiresAt: number };
    };
    expect(payload.success).toBe(true);
    expect(payload.data?.format).toBe("hls");
    expect(payload.data?.url.startsWith("/api/live-tv/playback/resource/")).toBe(true);
    expect(JSON.stringify(payload.data)).not.toContain("akamaized");

    const resourceUrl = new URL(payload.data!.url, "https://live-tv.test");
    const resourceResponse = await worker.fetch(new Request(resourceUrl), env);
    expect(resourceResponse.status).toBe(200);
    expect(resourceResponse.headers.get("content-type")).toContain("application/vnd.apple.mpegurl");
    const rewritten = await resourceResponse.text();
    expect(rewritten).toContain("#EXTM3U");
    expect(rewritten).toContain("/api/live-tv/playback/resource/");
    expect(rewritten).not.toContain("segment-001.ts");
    expect(rewritten).not.toContain("live-key.bin");
    expect(rewritten).not.toContain("akamaized");
  });

  it("keeps provider-restricted streams blocked instead of bypassing the response", async () => {
    const fetchMock: typeof fetch = async () => new Response("restricted", { status: 403 });
    const response = await worker.fetch(new Request("https://live-tv.test/api/live-tv/playback/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ regionCode: "wo", channelId: "arirang" }),
    }), { LIVE_TV_PLAYBACK_SECRET: "test-playback-secret", FETCH: fetchMock });
    expect(response.status).toBe(403);
    const payload = await response.json() as { error?: { code?: string } };
    expect(payload.error?.code).toBe("PLAYBACK_PROVIDER_RESTRICTED");
  });

  it("does not create playback sessions for radio entries", async () => {
    const response = await worker.fetch(new Request("https://live-tv.test/api/live-tv/playback/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ regionCode: "be", channelId: "mnm" }),
    }), { LIVE_TV_PLAYBACK_SECRET: "test-playback-secret" });
    expect(response.status).toBe(404);
  });
  it("rejects audio-only HLS playlists as television playback", async () => {
    const fetchMock: typeof fetch = async () => new Response("#EXTM3U\n#EXTINF:5,\naudio.aac\n", {
      status: 200,
      headers: { "Content-Type": "audio/x-mpegurl" },
    });
    const response = await worker.fetch(new Request("https://live-tv.test/api/live-tv/playback/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ regionCode: "fr", channelId: "figarotv" }),
    }), { LIVE_TV_PLAYBACK_SECRET: "test-playback-secret", FETCH: fetchMock });
    expect(response.status).toBe(415);
    const payload = await response.json() as { error?: { code?: string } };
    expect(payload.error?.code).toBe("PLAYBACK_AUDIO_NOT_SUPPORTED");
  });

});

});
