import type { LiveChannel } from "./catalogue";

export interface ResolvedStream {
  provider: string;
  url: string;
}

export interface AdapterDefinition {
  provider: string;
  resolve(channel: LiveChannel, fetcher: typeof fetch): Promise<ResolvedStream>;
}

const USER_AGENT = "KairoLiveTV/0.1 (+https://github.com/UnpainLlama/kairo)";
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
): Promise<Response> {
  const safeUrl = assertHttpsUrl(url, "Provider");
  if (!hostAllowed(safeUrl, allowedHosts)) throw new Error("Provider URL host is not allowlisted");
  const response = await fetcher(safeUrl, {
    method: "GET",
    redirect: "follow",
    headers: { "User-Agent": USER_AGENT, Accept: "application/json,text/html,*/*" },
    signal: AbortSignal.timeout(12_000),
  });
  if (response.url) {
    const finalUrl = assertHttpsUrl(response.url, "Provider redirect");
    if (!hostAllowed(finalUrl, allowedHosts)) throw new Error("Provider redirected outside its allowlist");
  }
  if (!response.ok) throw new Error(`Provider returned HTTP ${response.status}`);
  return response;
}

async function providerText(url: string, hosts: string[], fetcher: typeof fetch): Promise<string> {
  return (await providerResponse(url, hosts, fetcher)).text();
}

async function providerJson<T>(url: string, hosts: string[], fetcher: typeof fetch): Promise<T> {
  const response = await providerResponse(url, hosts, fetcher);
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
      return { provider: "ABC News", url: requireStreamUrl(source?.["@attributes"]?.url, "ABC News") };
    },
  },
  "/resources/lib/channels/us/pbskids:get_live_url": {
    provider: "PBS Kids",
    async resolve(_channel, fetcher) {
      const data = await providerJson<{ livestream_drm?: { non_drm_url?: unknown } }>(
        "https://pbskids.org/api/video/v1/livestream?station=KIDS",
        ["pbskids.org"],
        fetcher,
      );
      return { provider: "PBS Kids", url: requireStreamUrl(data.livestream_drm?.non_drm_url, "PBS Kids") };
    },
  },
  "/resources/lib/channels/jp/ntvnews24:get_live_url": {
    provider: "日テレ News24",
    async resolve(_channel, fetcher) {
      const data = await providerJson<{ pta?: unknown }>(
        "https://news.ntv.co.jp/api/generate-pta",
        ["news.ntv.co.jp"],
        fetcher,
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
