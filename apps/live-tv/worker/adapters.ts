import type { LiveChannel } from "./catalogue";

export interface ResolvedStream {
  provider: string;
  url: string;
  headers?: Record<string, string>;
}

export interface AdapterDefinition {
  provider: string;
  resolve(channel: LiveChannel, fetcher: typeof fetch): Promise<ResolvedStream>;
}

const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const FREECASTER_HOSTS = ["freecaster.com", "freecaster.net", "fcst.tv"];
const ARTE_API_TOKEN = "YTEwZWE3M2UxMTVmYmRjZmE0YTdmNjA4ZTI2NDczZDU3YjdjYmVmMmRmNGFjOTM3M2RhNTM5ZjIxYmI3NTc1Zg";
const FRANCE24_APP_TOKEN = "66b85dad-3ad5-40f3-ab32-2305fc2357ea";

function assertHttpsUrl(value: string, context: string): string {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${context} returned an invalid URL`);
  }
  if (parsed.protocol !== "https:") throw new Error(`${context} did not return HTTPS`);
  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) ||
    host.includes(":")
  ) {
    throw new Error(`${context} returned a non-public host`);
  }
  return parsed.toString();
}

function hostAllowed(value: string, allowed: string[]): boolean {
  const host = new URL(value).hostname.toLowerCase();
  return allowed.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}

async function providerResponse(
  url: string,
  allowedHosts: string[],
  fetcher: typeof fetch,
  requestHeaders: Record<string, string> = {},
): Promise<Response> {
  const safeUrl = assertHttpsUrl(url, "Provider");
  if (!hostAllowed(safeUrl, allowedHosts)) throw new Error("Provider URL host is not allowlisted");
  const response = await fetcher(safeUrl, {
    method: "GET",
    redirect: "follow",
    headers: {
      "User-Agent": USER_AGENT,
      Accept: "application/json,text/html,*/*",
      ...requestHeaders,
    },
    signal: AbortSignal.timeout(12_000),
  });
  if (response.url) {
    const finalUrl = assertHttpsUrl(response.url, "Provider redirect");
    if (!hostAllowed(finalUrl, allowedHosts)) {
      throw new Error(`Provider redirected to an unapproved host: ${new URL(finalUrl).hostname}`);
    }
  }
  if (!response.ok) throw new Error(`Provider returned HTTP ${response.status}`);
  return response;
}

async function providerText(
  url: string,
  hosts: string[],
  fetcher: typeof fetch,
  requestHeaders: Record<string, string> = {},
): Promise<string> {
  return (await providerResponse(url, hosts, fetcher, requestHeaders)).text();
}

async function providerJson<T>(
  url: string,
  hosts: string[],
  fetcher: typeof fetch,
  requestHeaders: Record<string, string> = {},
): Promise<T> {
  const response = await providerResponse(url, hosts, fetcher, requestHeaders);
  return response.json() as Promise<T>;
}

function requireStreamUrl(value: unknown, provider: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${provider} did not return a stream URL`);
  return assertHttpsUrl(value.trim(), provider);
}

const definitions: Record<string, AdapterDefinition> = {
  "/resources/lib/channels/wo/arirang:get_live_url": {
    provider: "Arirang",
    async resolve() {
      return {
        provider: "Arirang",
        url: "https://amdlive-ch01-g-ctnd-com.akamaized.net/arirang_1gch/smil:arirang_1gch.smil/playlist.m3u8",
      };
    },
  },
  "/resources/lib/channels/wo/dw:get_live_url": {
    provider: "DW",
    async resolve(_channel, fetcher) {
      const page = await providerText(
        "https://www.dw.com/en/live-tv/channel-english",
        ["dw.com"],
        fetcher,
      );
      const match = page.match(/<source[^>]+src=["']([^"']+\.m3u8[^"']*)["']/i);
      return { provider: "DW", url: requireStreamUrl(match?.[1], "DW") };
    },
  },
  "/resources/lib/channels/wo/euronews:get_live_url": {
    provider: "Euronews",
    async resolve(_channel, fetcher) {
      const data = await providerJson<{ primary?: unknown }>(
        "https://api.euronews.com/v2/apps/androidPhoneEuronews-6.3/languages/en/livestream/en",
        ["api.euronews.com"],
        fetcher,
      );
      return { provider: "Euronews", url: requireStreamUrl(data.primary, "Euronews") };
    },
  },
  "/resources/lib/channels/wo/nhkworld:get_live_url": {
    provider: "NHK World",
    async resolve(_channel, fetcher) {
      const data = await providerJson<{ tv?: { wstrm?: unknown } }>(
        "https://www3.nhk.or.jp/nhkworld/app/tv/hlslive_android_v2.json",
        ["nhk.or.jp"],
        fetcher,
      );
      return { provider: "NHK World", url: requireStreamUrl(data.tv?.wstrm, "NHK World") };
    },
  },
  "/resources/lib/channels/wo/france24:get_live_url": {
    provider: "France 24",
    async resolve(_channel, fetcher) {
      const url = new URL("https://apis.france24.com/products/get_product/app_f24_android_tv_2023");
      url.searchParams.set("token_application", FRANCE24_APP_TOKEN);
      const data = await providerJson<{
        result?: { languages?: Array<{ code?: string; menuHomeCategories?: { list?: Array<{ carrousel?: Array<{ product?: Array<{ videoPreview?: unknown }> }> }> } }> };
      }>(url.toString(), ["apis.france24.com"], fetcher);
      const languages = data.result?.languages ?? [];
      const english = languages.find((language) => language.code === "EN") ?? languages[0];
      const products = (english?.menuHomeCategories?.list ?? []).flatMap((menu) =>
        (menu.carrousel ?? []).flatMap((carousel) => carousel.product ?? []),
      );
      const preview = products.find((product) => typeof product.videoPreview === "string")?.videoPreview;
      return { provider: "France 24", url: requireStreamUrl(preview, "France 24") };
    },
  },
  "/resources/lib/channels/wo/cgtn:get_live_url": {
    provider: "CGTN",
    async resolve(channel, fetcher) {
      const isDocumentary = channel.id.toLowerCase().includes("documentary") || channel.id.toLowerCase().includes("doc");
      const feed = isDocumentary ? "doc" : "en";
      const data = await providerJson<{ data?: unknown[] }>(
        `https://news.cgtn.com/tv/channel-${feed}.json`,
        ["news.cgtn.com"],
        fetcher,
      );
      return { provider: "CGTN", url: requireStreamUrl(data.data?.[0], "CGTN") };
    },
  },
  "/resources/lib/channels/us/cbsnews:get_live_url": {
    provider: "CBS News",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://www.cbsnews.com/live", ["cbsnews.com"], fetcher);
      const line = page.split("\n").find((entry) => entry.includes("CBSNEWS.defaultPayload"));
      if (!line) throw new Error("CBS News did not expose its live payload");
      const raw = line.replace(/^.*?CBSNEWS\.defaultPayload\s*=\s*/, "").trim().replace(/;\s*$/, "");
      const data = JSON.parse(raw) as { items?: Array<{ video2?: unknown }> };
      return { provider: "CBS News", url: requireStreamUrl(data.items?.[0]?.video2, "CBS News") };
    },
  },
  "/resources/lib/channels/us/abcnews:get_live_url": {
    provider: "ABC News",
    async resolve(_channel, fetcher) {
      const data = await providerJson<{
        channel?: { item?: { "media-group"?: { "media-content"?: Array<{ "@attributes"?: { type?: string; url?: string } }> } } };
      }>(
        "https://abcnews.go.com/video/itemfeed?id=abc_live11&secure=true",
        ["abcnews.go.com"],
        fetcher,
      );
      const sources = data.channel?.item?.["media-group"]?.["media-content"] ?? [];
      const source = sources.find((item) => item["@attributes"]?.type?.includes("application/x-mpegURL") && !item["@attributes"]?.url?.includes("preview"));
      const feedUrl = source?.["@attributes"]?.url;
      // ABC's legacy itemfeed now issues retired Uplynk origins; use the public ABC News HLS origin.
      const url = typeof feedUrl === "string" && !new URL(feedUrl).hostname.endsWith("uplynk.com")
        ? feedUrl
        : "https://abclive2-lh.akamaihd.net/i/abc_live11@423404/master.m3u8";
      return { provider: "ABC News", url: requireStreamUrl(url, "ABC News") };
    },
  },
  "/resources/lib/channels/us/pbskids:get_live_url": {
    provider: "PBS Kids",
    async resolve(_channel, fetcher) {
      // PBS retired the old JSON livestream endpoint; this is its current public eastern-feed HLS asset.
      return {
        provider: "PBS Kids",
        url: "https://livestream.pbskids.org/out/v1/14507d931bbe48a69287e4850e53443c/est.m3u8",
      };
    },
  },
  "/resources/lib/channels/jp/ntvnews24:get_live_url": {
    provider: "日テレ News24",
    async resolve(_channel, fetcher) {
      const data = await providerJson<{ pta?: unknown }>(
        "https://news.ntv.co.jp/api/generate-pta",
        ["news.ntv.co.jp"],
        fetcher,
        { Referer: "https://news.ntv.co.jp/live" },
      );
      const pta = typeof data.pta === "string" ? data.pta : "";
      if (!pta || pta.length > 2048) throw new Error("NTV did not return a valid playback token");
      const url = new URL("https://n24-cdn-live-x.ntv.co.jp/ch01/index.m3u8");
      url.searchParams.set("pta", pta);
      return { provider: "日テレ News24", url: url.toString() };
    },
  },
  "/resources/lib/channels/wo/africa24:get_live_url": {
    provider: "Africa 24",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://africa24tv.com/africa-24-live", ["africa24tv.com"], fetcher);
      const iframe = page.match(/<iframe[^>]+src=["']([^"']+)["']/i)?.[1];
      if (!iframe) throw new Error("Africa 24 did not expose its player frame");
      const frameUrl = assertHttpsUrl(new URL(iframe, "https://africa24tv.com").toString(), "Africa 24 frame");
      if (!hostAllowed(frameUrl, ["africa24tv.com", "infomaniak.com"])) throw new Error("Africa 24 frame host is not allowlisted");
      const frame = new URL(frameUrl);
      const channel = frame.searchParams.get("channel");
      const player = frame.searchParams.get("player");
      if (!channel || !player) throw new Error("Africa 24 player parameters are missing");
      const config = await providerJson<{ data?: { integrations?: Array<{ type?: string; url?: unknown }> } }>(
        `https://player.infomaniak.com/playerConfig.php?channel=${encodeURIComponent(channel)}&player=${encodeURIComponent(player)}`,
        ["player.infomaniak.com"],
        fetcher,
      );
      const hls = config.data?.integrations?.find((entry) => entry.type === "hls");
      return { provider: "Africa 24", url: requireStreamUrl(hls?.url, "Africa 24") };
    },
  },

  "/resources/lib/channels/be/bx1:get_live_url": {
    provider: "BX1",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://bx1.be/lives/direct-tv/", ["bx1.be"], fetcher);
      const match = page.match(/"file"\s*:\s*"([^"]+\.m3u8[^"]*)"/i);
      if (!match?.[1]) throw new Error("BX1 did not expose its live HLS URL");
      return { provider: "BX1", url: requireStreamUrl(match[1].replaceAll("\\/", "/"), "BX1") };
    },
  },
  "/resources/lib/channels/be/telemb:get_live_url": {
    provider: "Télé MB",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://www.telemb.be/direct", ["telemb.be"], fetcher);
      const token = page.match(/"live_token"\s*:\s*"([a-z0-9-]{8,128})"/i)?.[1];
      if (!token) throw new Error("Télé MB did not expose its live player token");
      const data = await providerJson<{ video?: { src?: Array<{ src?: unknown }> } }>(
        `https://tvlocales-player.freecaster.com/embed/${token}.json`,
        ["freecaster.com"],
        fetcher,
      );
      return { provider: "Télé MB", url: requireStreamUrl(data.video?.src?.[0]?.src, "Télé MB") };
    },
  },
  "/resources/lib/channels/be/rtc:get_live_url": {
    provider: "RTC Télé Liège",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://www.rtc.be/live", ["rtc.be"], fetcher);
      const videoId = page.match(/data-video-id=["']([a-z0-9_-]{4,128})["']/i)?.[1]
        ?? page.match(/data-fc-token=["']([a-z0-9_-]{4,128})["']/i)?.[1];
      if (!videoId) throw new Error("RTC did not expose its Freecaster video ID");
      const data = await providerJson<{ video?: { src?: Array<{ src?: unknown }> } }>(
        `https://tvlocales-player.freecaster.com/embed/${videoId}.json`,
        ["freecaster.com"],
        fetcher,
      );
      return { provider: "RTC Télé Liège", url: requireStreamUrl(data.video?.src?.[0]?.src, "RTC") };
    },
  },
  "/resources/lib/channels/ch/lemanbleu:get_live_url": {
    provider: "Léman Bleu",
    async resolve() {
      return {
        provider: "Léman Bleu",
        url: "https://livevideo.infomaniak.com/streaming/livecast/naxoo/playlist.m3u8",
      };
    },
  },
  "/resources/lib/channels/fr/tvmonaco:get_live_url": {
    provider: "TVMonaco",
    async resolve(_channel, fetcher) {
      const data = await providerJson<{ external_stream?: { url?: unknown } }>(
        "https://videos.tvmonaco.com/api/media/v7/media/le-direct",
        ["videos.tvmonaco.com"],
        fetcher,
        { Referer: "https://videos.tvmonaco.com/content/le-direct" },
      );
      return { provider: "TVMonaco", url: requireStreamUrl(data.external_stream?.url, "TVMonaco") };
    },
  },
  "/resources/lib/channels/fr/figarotv:get_live_url": {
    provider: "Figaro TV",
    async resolve() {
      return { provider: "Figaro TV", url: "https://static.lefigaro.fr/secom/tnt.m3u8" };
    },
  },
  "/resources/lib/channels/wo/arte:get_live_url": {
    provider: "ARTE",
    async resolve(channel, fetcher) {
      const requested = channel.options?.[0] ?? "FR";
      const language = requested.toLowerCase();
      if (!["fr", "de"].includes(language)) throw new Error("ARTE language option is unsupported");
      const data = await providerJson<{
        data?: { attributes?: { streams?: Array<{ url?: unknown }> } };
      }>(
        `https://api.arte.tv/api/player/v2/config/${language}/LIVE`,
        ["api.arte.tv"],
        fetcher,
        {
          Accept: "application/vnd.api+json",
          Authorization: `Bearer ${ARTE_API_TOKEN}`,
        },
      );
      const streams = data.data?.attributes?.streams ?? [];
      const stream = streams.find((entry) => typeof entry.url === "string" && entry.url.length > 0);
      return { provider: "ARTE", url: requireStreamUrl(stream?.url, "ARTE") };
    },
  },
  "/resources/lib/channels/wo/eptworld:get_live_url": {
    provider: "EPT World",
    async resolve(_channel, fetcher) {
      const endpoint = new URL("https://api.app.ertflix.gr/v1/Player/AcquireContent");
      endpoint.searchParams.set("platformCodename", "www");
      endpoint.searchParams.set("codename", "ept-world-live");
      const data = await providerJson<{
        MediaFiles?: Array<{ Formats?: Array<{ Url?: unknown }> }>;
      }>(endpoint.toString(), ["api.app.ertflix.gr"], fetcher);
      const formats = data.MediaFiles?.[0]?.Formats ?? [];
      const hls = formats.find((format) => typeof format.Url === "string" && /\.m3u8(?:$|[?#])/i.test(format.Url));
      return { provider: "EPT World", url: requireStreamUrl(hls?.Url, "EPT World") };
    },
  },
  "/resources/lib/channels/wo/tv5monde:get_live_url": {
    provider: "TV5Monde",
    async resolve(channel, fetcher) {
      const liveId = channel.id === "tv5mondeinfo" ? "infoplus" : channel.id === "tv5mondefbs" ? "fbs" : "";
      if (!liveId) throw new Error("TV5Monde channel ID is not mapped");
      const page = await providerText(`https://live.tv5monde.com/${liveId}.html`, ["tv5monde.com"], fetcher);
      const raw = page.match(/data-broadcast='([^']+)'/i)?.[1] ?? page.match(/data-broadcast="([^"]+)"/i)?.[1];
      if (!raw) throw new Error("TV5Monde did not expose its live broadcast configuration");
      let config: Array<{ url?: unknown }>;
      try {
        config = JSON.parse(raw) as Array<{ url?: unknown }>;
      } catch {
        throw new Error("TV5Monde returned an invalid broadcast configuration");
      }
      return { provider: "TV5Monde", url: requireStreamUrl(config[0]?.url, "TV5Monde") };
    },
  },

  "/resources/lib/channels/be/actv:get_live_url": {
    provider: "Antenne Centre TV",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://www.antennecentre.tv/direct", ["antennecentre.tv"], fetcher);
      const token = page.match(/"live_token"\s*:\s*"([a-z0-9-]{8,128})"/i)?.[1];
      if (!token) throw new Error("Antenne Centre TV did not expose its live player token");
      const data = await providerJson<{ video?: { src?: Array<{ src?: unknown }> } }>(
        `https://tvlocales-player.freecaster.com/embed/${token}.json`,
        ["freecaster.com"],
        fetcher,
      );
      return { provider: "Antenne Centre TV", url: requireStreamUrl(data.video?.src?.[0]?.src, "Antenne Centre TV") };
    },
  },
  "/resources/lib/channels/be/telesambre:get_live_url": {
    provider: "Télésambre",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://www.telesambre.be/direct", ["telesambre.be"], fetcher);
      const token = page.match(/"live_token"\s*:\s*"([a-z0-9-]{8,128})"/i)?.[1];
      if (!token) throw new Error("Télésambre did not expose its live player token");
      const data = await providerJson<{ video?: { src?: Array<{ src?: unknown }> } }>(
        `https://tvlocales-player.freecaster.com/embed/${token}.json`,
        ["freecaster.com"],
        fetcher,
      );
      return { provider: "Télésambre", url: requireStreamUrl(data.video?.src?.[0]?.src, "Télésambre") };
    },
  },
  "/resources/lib/channels/be/tvlux:get_live_url": {
    provider: "TV Lux",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://www.tvlux.be/live", ["tvlux.be"], fetcher);
      const token = page.match(/data-fc-token=["']([a-z0-9_-]{4,128})["']/i)?.[1]
        ?? page.match(/data-video-id=["']([a-z0-9_-]{4,128})["']/i)?.[1];
      if (!token) throw new Error("TV Lux did not expose its Freecaster token");
      const data = await providerJson<{ video?: { src?: Array<{ src?: unknown }> } }>(
        `https://tvlocales-player.freecaster.com/embed/${token}.json`,
        ["freecaster.com"],
        fetcher,
      );
      return { provider: "TV Lux", url: requireStreamUrl(data.video?.src?.[0]?.src, "TV Lux") };
    },
  },
  "/resources/lib/channels/be/focuswtv:get_live_url": {
    provider: "Focus WTV",
    async resolve() {
      return {
        provider: "Focus WTV",
        url: "https://hls-origin01-focus-wtv.cdn01.rambla.be/main/adliveorigin-focus-wtv/_definst_/WqY7Y3.smil/playlist.m3u8",
      };
    },
  },
  "/resources/lib/channels/be/atv:get_live_url": {
    provider: "ATV",
    async resolve() {
      return { provider: "ATV", url: "https://live.zendzend.com/cmaf/29375_107244/master.m3u8?HLS_version=ts" };
    },
  },
  "/resources/lib/channels/be/robtv:get_live_url": {
    provider: "ROB TV",
    async resolve() {
      return { provider: "ROB TV", url: "https://live.zendzend.com/cmaf/29375_395477/master.m3u8?HLS_version=ts" };
    },
  },
  "/resources/lib/channels/be/tvl:get_live_url": {
    provider: "TVL",
    async resolve() {
      return { provider: "TVL", url: "https://live.zendzend.com/cmaf/29375_395474/master.m3u8?HLS_version=ts" };
    },
  },
  "/resources/lib/channels/be/tvoost:get_live_url": {
    provider: "TV Oost",
    async resolve() {
      return { provider: "TV Oost", url: "https://live.zendzend.com/cmaf/29375_399410/master.m3u8?HLS_version=ts" };
    },
  },
};

export function getAdapter(resolver: string | undefined): AdapterDefinition | null {
  return resolver ? definitions[resolver] ?? null : null;
}

export function listSupportedResolvers(): Array<{ resolver: string; provider: string }> {
  return Object.entries(definitions).map(([resolver, definition]) => ({
    resolver,
    provider: definition.provider,
  }));
}

export async function resolveChannel(
  channel: LiveChannel,
  fetcher: typeof fetch = fetch,
): Promise<ResolvedStream | null> {
  if (!channel.resolver) return null;
  const adapter = getAdapter(channel.resolver);
  if (!adapter) return null;
  return adapter.resolve(channel, fetcher);
}

export function safeStreamUrl(value: string): string {
  return assertHttpsUrl(value, "Resolved stream");
}
