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


function decodeHtmlText(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&#x([0-9a-f]+);/gi, (_match, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_match, decimal: string) => String.fromCharCode(Number(decimal)));
}

function extractHlsCandidate(source: string): string | undefined {
  const decoded = decodeHtmlText(source)
    .replaceAll("\\/", "/")
    .replaceAll("\\u0026", "&")
    .replaceAll("\\u003d", "=");
  const match = decoded.match(/https?:\/\/[^"'\\\s<>]+?\.m3u8(?:\?[^"'\\\s<>]*)?/i);
  return match?.[0]?.replace(/[),;]+$/, "");
}

function extractDailymotionId(source: string): string | undefined {
  const normalized = source.replaceAll("\\/", "/").replaceAll("&amp;", "&");
  const patterns = [
    /dailymotion\.com\/(?:embed\/)?video\/([a-z0-9]+)/i,
    /\/(?:embed\/)?video\/([a-z0-9]+)/i,
    /(?:dailymotion|dm)[_-]?(?:video)?[_-]?id["'\s:=]+([a-z0-9]+)/i,
    /["']videoId["']\s*:\s*["']([a-z0-9]{6,})["']/i,
  ];
  for (const pattern of patterns) {
    const match = normalized.match(pattern);
    if (match?.[1]) return match[1];
  }
  return undefined;
}
function assertHttpsUrl(value: string, context: string): string {
  let parsed: URL;
  try { parsed = new URL(value); }
  catch { throw new Error(context + " returned an invalid URL"); }
  if (parsed.protocol !== "https:") throw new Error(context + " did not return HTTPS");
  if (parsed.username || parsed.password) throw new Error(context + " returned a URL containing credentials");
  if (parsed.port && parsed.port !== "443") throw new Error(context + " returned a non-standard port");
  const host = parsed.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") ||
      host.endsWith(".internal") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host) || host.includes(":")) {
    throw new Error(context + " returned a non-public host");
  }
  return parsed.toString();
}

function hostAllowed(value: string, allowed: string[]): boolean {
  const host = new URL(value).hostname.toLowerCase();
  return allowed.some((suffix) => host === suffix || host.endsWith("." + suffix));
}

/** Validate each provider redirect before making the next request. */
async function fetchWithAllowlistedRedirects(url: string, allowedHosts: string[], fetcher: typeof fetch, init: RequestInit): Promise<Response> {
  let currentUrl = assertHttpsUrl(url, "Provider");
  for (let hop = 0; hop <= 5; hop += 1) {
    if (!hostAllowed(currentUrl, allowedHosts)) {
      throw new Error("Provider URL host is not allowlisted: " + new URL(currentUrl).hostname);
    }
    const response = await fetcher(currentUrl, { ...init, redirect: "manual" });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error("Provider redirect did not include a Location header");
      if (hop === 5) throw new Error("Provider exceeded the maximum of five redirects");
      const nextUrl = assertHttpsUrl(new URL(location, currentUrl).toString(), "Provider redirect");
      if (!hostAllowed(nextUrl, allowedHosts)) {
        throw new Error("Provider redirected to an unapproved host: " + new URL(nextUrl).hostname);
      }
      currentUrl = nextUrl;
      continue;
    }
    if (response.url) {
      const finalUrl = assertHttpsUrl(response.url, "Provider response");
      if (!hostAllowed(finalUrl, allowedHosts)) {
        throw new Error("Provider returned an unapproved response host: " + new URL(finalUrl).hostname);
      }
    }
    return response;
  }
  throw new Error("Provider exceeded the maximum of five redirects");
}

async function providerResponse(
  url: string, allowedHosts: string[], fetcher: typeof fetch,
  requestHeaders: Record<string, string> = {},
): Promise<Response> {
  const safeUrl = assertHttpsUrl(url, "Provider");
  if (!hostAllowed(safeUrl, allowedHosts)) throw new Error("Provider URL host is not allowlisted");
  const response = await fetchWithAllowlistedRedirects(safeUrl, allowedHosts, fetcher, {
    method: "GET",
    headers: { "User-Agent": USER_AGENT, Accept: "application/json,text/html,*/*", ...requestHeaders },
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error("Provider returned HTTP " + response.status);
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

async function providerJsonPost<T>(
  url: string, hosts: string[], fetcher: typeof fetch, body: URLSearchParams,
  requestHeaders: Record<string, string> = {},
): Promise<T> {
  const safeUrl = assertHttpsUrl(url, "Provider");
  if (!hostAllowed(safeUrl, hosts)) throw new Error("Provider URL host is not allowlisted");
  const response = await fetcher(safeUrl, {
    method: "POST", redirect: "manual",
    headers: {
      "User-Agent": USER_AGENT, Accept: "application/json",
      "Content-Type": "application/x-www-form-urlencoded", ...requestHeaders,
    },
    body: body.toString(), signal: AbortSignal.timeout(12_000),
  });
  if (response.status >= 300 && response.status < 400) {
    throw new Error("Provider attempted to redirect a POST request; refusing to follow it");
  }
  if (response.url) {
    const finalUrl = assertHttpsUrl(response.url, "Provider response");
    if (!hostAllowed(finalUrl, hosts)) {
      throw new Error("Provider returned an unapproved response host: " + new URL(finalUrl).hostname);
    }
  }
  if (!response.ok) throw new Error("Provider returned HTTP " + response.status);
  return response.json() as Promise<T>;
}

async function resolveInfomaniakLive(
  provider: string,
  playerPageUrl: string,
  pageHosts: string[],
  streamName: string,
  playerMode: string,
  fallbackPlayerId: string | null,
  fetcher: typeof fetch,
): Promise<ResolvedStream> {
  const page = await providerText(playerPageUrl, pageHosts, fetcher);
  const pagePlayerId = page.match(/[?&;]player=(\d+)(?:[&'";\s]|$)/i)?.[1]
    ?? page.match(/data-player=["'](\d+)["']/i)?.[1];
  const playerId = pagePlayerId ?? fallbackPlayerId;
  if (!playerId) throw new Error(provider + " official live page did not expose its Infomaniak player ID");

  const iframe = new URL("https://livevideo.infomaniak.com/iframe.php");
  iframe.searchParams.set("stream", streamName);
  iframe.searchParams.set("name", playerMode);
  iframe.searchParams.set("player", playerId);
  const redirect = await fetcher(iframe.toString(), {
    method: "GET",
    redirect: "manual",
    headers: { "User-Agent": USER_AGENT, Accept: "text/html,*/*" },
    signal: AbortSignal.timeout(12_000),
  });
  if (redirect.status < 300 || redirect.status >= 400) {
    throw new Error(provider + " Infomaniak player did not return its configuration redirect");
  }
  const location = redirect.headers.get("location");
  if (!location) throw new Error(provider + " Infomaniak player redirect did not include a Location header");
  const target = assertHttpsUrl(new URL(location, iframe).toString(), provider + " Infomaniak redirect");
  if (!hostAllowed(target, ["infomaniak.com"])) {
    throw new Error(provider + " Infomaniak player redirected to an unapproved host");
  }
  const configUrl = new URL(target);
  configUrl.pathname = "/playerConfig.php";
  const config = await providerJson<{
    data?: { integrations?: Array<{ type?: unknown; url?: unknown }> };
  }>(configUrl.toString(), ["infomaniak.com"], fetcher);
  const integration = config.data?.integrations?.find((entry) =>
    typeof entry.type === "string"
      && entry.type.toLowerCase().includes("hls")
      && typeof entry.url === "string",
  );
  return {
    provider,
    url: requireStreamUrl(integration?.url, provider),
  };
}

function requireStreamUrl(value: unknown, provider: string): string {
  if (typeof value !== "string" || !value.trim()) throw new Error(`${provider} did not return a stream URL`);
  return assertHttpsUrl(value.trim(), provider);
}

async function resolveDailymotion(
  provider: string,
  videoId: string,
  embedder: string,
  fetcher: typeof fetch,
): Promise<ResolvedStream> {
  const endpoint = new URL(`https://www.dailymotion.com/player/metadata/video/${encodeURIComponent(videoId)}`);
  endpoint.searchParams.set("embedder", embedder);
  const data = await providerJson<{
    qualities?: Record<string, Array<{ url?: unknown }>>;
  }>(
    endpoint.toString(),
    ["dailymotion.com"],
    fetcher,
    { Referer: "https://www.dailymotion.com/", Accept: "*/*" },
  );
  const url = data.qualities?.auto?.find((item) => typeof item.url === "string")?.url;
  return {
    provider,
    url: requireStreamUrl(url, provider),
    headers: { Referer: "https://www.dailymotion.com/", Accept: "*/*" },
  };
}

function extractJsonObjectAfter(source: string, marker: string): string {
  const markerIndex = source.indexOf(marker);
  if (markerIndex < 0) throw new Error(`Provider response did not include ${marker}`);
  const start = source.indexOf("{", markerIndex + marker.length);
  if (start < 0) throw new Error("Provider response did not include a JSON object");
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < source.length; index += 1) {
    const char = source[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') inString = true;
    else if (char === "{") depth += 1;
    else if (char === "}") {
      depth -= 1;
      if (depth === 0) return source.slice(start, index + 1);
    }
  }
  throw new Error("Provider response contained an incomplete JSON object");
}

async function resolveBrightcove(
  provider: string,
  accountId: string,
  playerId: string,
  videoId: string,
  referer: string,
  fetcher: typeof fetch,
): Promise<ResolvedStream> {
  const playerScript = await providerText(
    `https://players.brightcove.net/${accountId}/${playerId}_default/index.min.js`,
    ["players.brightcove.net"],
    fetcher,
    { Referer: referer },
  );
  const policyKey = playerScript.match(/policyKey:"([^"]+)"/)?.[1]
    ?? playerScript.match(/policyKey:'([^']+)'/)?.[1];
  if (!policyKey) throw new Error(`${provider} did not expose its Brightcove public policy key`);
  const data = await providerJson<{
    sources?: Array<{
      src?: unknown;
      key_systems?: Record<string, unknown>;
    }>;
  }>(
    `https://edge.api.brightcove.com/playback/v1/accounts/${accountId}/videos/${encodeURIComponent(videoId)}`,
    ["edge.api.brightcove.com"],
    fetcher,
    {
      Accept: `application/json;pk=${policyKey}`,
      Referer: referer,
    },
  );
  const source = data.sources?.find((item) =>
    !item.key_systems && typeof item.src === "string" && /\.m3u8(?:$|[?#])/i.test(item.src),
  );
  if (!source) throw new Error(`${provider} did not provide a public non-DRM HLS source`);
  return {
    provider,
    url: requireStreamUrl(source.src, provider),
    headers: { Referer: referer },
  };
}


async function resolveTvpProduct(liveId: number, fetcher: typeof fetch): Promise<ResolvedStream> {
  const endpoint = new URL("https://vod.tvp.pl/api/products/" + liveId + "/videos/playlist");
  endpoint.searchParams.set("videoType", "LIVE");
  endpoint.searchParams.set("lang", "PL");
  endpoint.searchParams.set("platform", "BROWSER");
  const data = await providerJson<{
    sources?: { HLS?: Array<{ src?: unknown }>; DASH?: Array<{ src?: unknown }> };
    drm?: { WIDEVINE?: { src?: unknown } };
  }>(endpoint.toString(), ["vod.tvp.pl"], fetcher);
  if (data.drm?.WIDEVINE?.src) throw new Error("TVP live stream requires Widevine DRM and is not available to this public adapter");
  const hls = data.sources?.HLS?.find((source) => typeof source.src === "string");
  const dash = data.sources?.DASH?.find((source) => typeof source.src === "string");
  const source = hls?.src ?? dash?.src;
  if (!source) throw new Error("TVP did not expose a public non-DRM HLS or DASH stream");
  return { provider: "TVP", url: requireStreamUrl(source, "TVP") };
}

const definitions: Record<string, AdapterDefinition> = {
  "/resources/lib/channels/be/notele:get_live_url": {
    provider: "notélé",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://www.notele.be/it105-md5-direct.html", ["notele.be"], fetcher);
      const video = page.match(/<video\b(?=[^>]*\bid=["']live["'])[^>]*>([\s\S]*?)<\/video>/i)?.[1] ?? "";
      const source = video.match(/<source\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1];
      return { provider: "notélé", url: requireStreamUrl(decodeHtmlText(source ?? ""), "notélé") };
    },
  },
  "/resources/lib/channels/be/tvcom:get_live_url": {
    provider: "TV Com",
    async resolve(_channel, fetcher) {
      const pageUrl = "https://www.tvcom.be/direct";
      const page = await providerText(pageUrl, ["tvcom.be"], fetcher);
      const token = page.match(/"live_token"\s*:\s*"([^"]+)"/i)?.[1];
      if (!token) throw new Error("TV Com official page did not expose its public Freecaster live token");
      const data = await providerJson<{ video?: { src?: Array<{ src?: unknown }> } }>(
        "https://tvlocales-player.freecaster.com/embed/" + encodeURIComponent(token) + ".json",
        ["tvlocales-player.freecaster.com"], fetcher, { Referer: pageUrl },
      );
      const stream = data.video?.src?.find((source) => typeof source.src === "string")?.src;
      return { provider: "TV Com", url: requireStreamUrl(stream, "TV Com"), headers: { Referer: pageUrl } };
    },
  },
  "/resources/lib/channels/be/bouke:get_live_url": {
    provider: "Boukè",
    async resolve(_channel, fetcher) {
      const pageUrl = "https://www.bouke.media/direct";
      const page = await providerText(pageUrl, ["bouke.media"], fetcher);
      const token = page.match(/live_token\\?"\s*:\s*\\?"([^"\\]+)\\?"/i)?.[1]
        ?? page.match(/live_token["']?\s*:\s*["']([^"']+)["']/i)?.[1];
      if (!token) throw new Error("Boukè official page did not expose its public Freecaster live token");
      const data = await providerJson<{ video?: { src?: Array<{ src?: unknown }> } }>(
        "https://tvlocales-player.freecaster.com/embed/" + encodeURIComponent(token) + ".json",
        ["tvlocales-player.freecaster.com"], fetcher, { Referer: pageUrl },
      );
      const stream = data.video?.src?.find((source) => typeof source.src === "string")?.src;
      return { provider: "Boukè", url: requireStreamUrl(stream, "Boukè"), headers: { Referer: pageUrl } };
    },
  },
  "/resources/lib/channels/bo/atb:get_live_url": {
    provider: "ATB Bolivia",
    async resolve(_channel, fetcher) {
      const pageUrl = "https://www.atb.com.bo/atb-en-vivo/";
      const page = await providerText(pageUrl, ["atb.com.bo"], fetcher);
      const videoId = extractDailymotionId(page);
      if (!videoId) throw new Error("ATB official live page did not expose its Dailymotion player");
      return resolveDailymotion("ATB Bolivia", videoId, "www.atb.com.bo", fetcher);
    },
  },
  "/resources/lib/channels/bo/reduno:get_live_url": {
    provider: "Red Uno",
    async resolve(_channel, fetcher) {
      const pageUrl = "https://www.reduno.com.bo/senal-en-vivo";
      const page = await providerText(pageUrl, ["reduno.com.bo"], fetcher);
      const videoId = extractDailymotionId(page);
      if (!videoId) throw new Error("Red Uno official live page did not expose its Dailymotion player");
      return resolveDailymotion("Red Uno", videoId, "www.reduno.com.bo", fetcher);
    },
  },
  "/resources/lib/channels/es/realmadridtv:get_live_url": {
    provider: "Real Madrid TV",
    async resolve(_channel, fetcher) {
      const data = await providerJson<{ vurl?: Record<string, unknown> }>(
        "https://www.realmadrid.com/sv-st-rmtv?cp=300", ["realmadrid.com"], fetcher,
        { Referer: "https://www.realmadrid.com/real-madrid-tv" },
      );
      const stream = data.vurl?.en ?? data.vurl?.es;
      return { provider: "Real Madrid TV", url: requireStreamUrl(stream, "Real Madrid TV") };
    },
  },
  "/resources/lib/channels/es/trece:get_live_url": {
    provider: "Trece",
    async resolve(_channel, fetcher) {
      const data = await providerJson<{ medias?: Array<{ url?: unknown }> }>(
        "https://www.cope.es/api/es/appbeta/streaming/trece", ["cope.es"], fetcher,
      );
      return { provider: "Trece", url: requireStreamUrl(data.medias?.[0]?.url, "Trece") };
    },
  },
  "/resources/lib/channels/pe/panamericana:get_live_url": {
    provider: "Panamericana TV",
    async resolve(_channel, fetcher) {
      const pageUrl = "https://panamericana.pe/tvenvivo";
      const page = await providerText(pageUrl, ["panamericana.pe"], fetcher);
      const iframeTag = page.match(/<iframe\b(?=[^>]*allowfullscreen)[^>]*>/i)?.[0]
        ?? page.match(/<iframe\b[^>]*>/i)?.[0];
      const iframeSrc = iframeTag?.match(/\bsrc=["']([^"']+)["']/i)?.[1];
      if (!iframeSrc) throw new Error("Panamericana official page did not expose its live player iframe");
      const iframeUrl = assertHttpsUrl(new URL(iframeSrc, pageUrl).toString(), "Panamericana player");
      if (hostAllowed(iframeUrl, ["geo.dailymotion.com"])) {
        const videoId = new URL(iframeUrl).searchParams.get("video");
        if (!videoId) throw new Error("Panamericana official Dailymotion player did not include its video ID");
        return resolveDailymotion("Panamericana TV", videoId, "www.panamericana.pe", fetcher);
      }
      if (!hostAllowed(iframeUrl, ["iblups.com"])) {
        throw new Error("Panamericana official page returned an unapproved player host");
      }
      const player = await providerText(iframeUrl, ["iblups.com"], fetcher, { Referer: pageUrl });
      const encoded = player.replaceAll("\\\\", "");
      const stream = encoded.match(/"streamUrl"\s*:\s*"([^"]+)"/i)?.[1]
        ?? encoded.match(/streamUrl\s*:\s*["']([^"']+)["']/i)?.[1];
      return { provider: "Panamericana TV", url: requireStreamUrl(decodeHtmlText(stream ?? ""), "Panamericana TV"), headers: { Referer: iframeUrl } };
    },
  },
  "/resources/lib/channels/ch/alpenwelle:get_live_url": {
    provider: "Alpen-Welle",
    async resolve() {
      return {
        provider: "Alpen-Welle",
        url: "https://alpen-wellelivestream.vedge.infomaniak.com/livecast/ik:alpen-wellelivestream/manifest.m3u8",
      };
    },
  },
  "/resources/lib/channels/ch/dieneuezeit:get_live_url": {
    provider: "Die Neue Zeit TV",
    async resolve() {
      return {
        provider: "Die Neue Zeit TV",
        url: "https://bild-und-ton.stream/die-neue-zeit-tv-live/smil:dnz-de.smil/playlist.m3u8",
      };
    },
  },
  "/resources/lib/channels/pe/enlace:get_live_url": {
    provider: "Enlace",
    async resolve(_channel, fetcher) {
      const pageUrl = "https://www.enlace.org/envivo/";
      const page = await providerText(pageUrl, ["enlace.org"], fetcher);
      const iframeTag = page.match(/<iframe\b(?=[^>]*class=["'][^"']*livevideo[^"']*["'])[^>]*>/i)?.[0];
      const iframeSrc = iframeTag?.match(/\bsrc=["']([^"']+)["']/i)?.[1];
      if (!iframeSrc) throw new Error("Enlace official live page did not expose its live player frame");
      const iframeUrl = assertHttpsUrl(new URL(iframeSrc, pageUrl).toString(), "Enlace player");
      if (!hostAllowed(iframeUrl, ["componentes.enlace.org"])) {
        throw new Error("Enlace official page returned an unapproved player host");
      }
      const player = await providerText(iframeUrl, ["componentes.enlace.org"], fetcher, { Referer: pageUrl });
      const normalized = player.replaceAll("\\/", "/").replaceAll("\\u0026", "&");
      const stream = normalized.match(/["']file["']\s*:\s*["']([^"']+\.m3u8(?:\?[^"']*)?)["']/i)?.[1]
        ?? extractHlsCandidate(normalized);
      const normalizedStream = typeof stream === "string" ? (() => { const parsed = new URL(stream); parsed.pathname = parsed.pathname.replace(/\/{2,}/g, "/"); return parsed.toString(); })() : stream;
      return { provider: "Enlace", url: requireStreamUrl(decodeHtmlText(normalizedStream ?? ""), "Enlace"), headers: { Referer: iframeUrl } };
    },
  },
  "/resources/lib/channels/ch/dieutv:get_live_url": {
    provider: "DieuTV",
    async resolve() {
      return {
        provider: "DieuTV",
        url: "https://cdn.katapy.io/cache/stream/katapytv/dieu/playlist.m3u8",
      };
    },
  },
  "/resources/lib/channels/ro/regional:get_live_url": {
    provider: "Banat TV",
    async resolve() {
      return {
        provider: "Banat TV",
        url: "https://www.btv.ro/hls/banat-tv.m3u8",
      };
    },
  },
  "/resources/lib/channels/tr/turkuvaz:get_live_url": {
    provider: "Turkuvaz Media Group",
    async resolve(channel, fetcher) {
      const pages: Record<string, { url: string; host: string }> = {
        a2tv: { url: "https://www.a2tv.com.tr/webtv/canli-yayin", host: "a2tv.com.tr" },
        ahaberhd: { url: "https://www.ahaber.com.tr/webtv/canli-yayin", host: "ahaber.com.tr" },
        aparahd: { url: "https://www.apara.com.tr/webtv/canli-yayin", host: "apara.com.tr" },
        asporhd: { url: "https://www.aspor.com.tr/webtv/canli-yayin", host: "aspor.com.tr" },
        atvhd: { url: "https://www.atv.com.tr/webtv/canli-yayin", host: "atv.com.tr" },
        atvavrupa: { url: "https://www.atvavrupa.tv/webtv/canli-yayin", host: "atvavrupa.tv" },
        minikagococuk: { url: "https://www.minikacocuk.com.tr/webtv/canli-yayin", host: "minikacocuk.com.tr" },
        minikago: { url: "https://www.minikago.com.tr/webtv/canli-yayin", host: "minikago.com.tr" },
        vavtv: { url: "https://www.vavtv.com.tr/webtv/canli-yayin", host: "vavtv.com.tr" },
      };
      const pageConfig = pages[channel.id];
      if (!pageConfig) throw new Error("Turkuvaz channel is not in the public TV allowlist");
      const page = await providerText(pageConfig.url, [pageConfig.host], fetcher);
      const playerTag = [...page.matchAll(/<div\b[^>]*>/gi)].map((match) => match[0])
        .find((tag) => /\bdata-videoid=/i.test(tag) && /\bdata-websiteid=/i.test(tag));
      if (!playerTag) throw new Error("Turkuvaz official page did not expose its public video player metadata");
      const videoId = playerTag.match(/\bdata-videoid=["']([^"']+)["']/i)?.[1];
      const websiteId = playerTag.match(/\bdata-websiteid=["']([^"']+)["']/i)?.[1];
      if (!videoId || !websiteId) throw new Error("Turkuvaz public player metadata is incomplete");
      const video = await providerJson<{
        success?: boolean;
        video?: { VideoId?: string; Title?: string; VideoSmilUrl?: unknown };
      }>(
        "https://videojs.tmgrup.com.tr/getvideo/" + encodeURIComponent(websiteId) + "/" + encodeURIComponent(videoId),
        ["tmgrup.com.tr"],
        fetcher,
      );
      if (video.success !== true || !video.video) throw new Error("Turkuvaz public player API did not return the requested video");
      const staticLiveFeeds: Record<string, string> = {
        "9BBE055A-4CF6-4BC3-A675-D40E89B55B91": "https://trkvz.daioncdn.net/aspor/aspor.m3u8?ce=3&app=45f847c4-04e8-419a-a561-2ebf87084765",
        "0C1BC8FF-C3B1-45BE-A95B-F7BB9C8B03ED": "https://trkvz.daioncdn.net/a2tv/a2tv.m3u8?ce=3&app=59363a60-be96-4f73-9eff-355d0ff2c758",
        "AAE2E325-4EAE-45B7-B017-26FD7DDB6CE4": "https://trkvz.daioncdn.net/minikago/minikago.m3u8?app=web&ce=3",
        "01ED59F2-4067-4945-8204-45F6C6DB4045": "https://trkvz.daioncdn.net/minikago_cocuk/minikago_cocuk.m3u8?app=web&ce=3",
      };
      const direct = video.video.VideoId === "00000000-0000-0000-0000-000000000000"
        ? staticLiveFeeds[websiteId.toUpperCase()]
        : undefined;
      const source = requireStreamUrl(direct ?? String(video.video.VideoSmilUrl ?? ""), "Turkuvaz");
      const tokenEndpoint = new URL("https://securevideotoken.tmgrup.com.tr/webtv/secure");
      tokenEndpoint.searchParams.set("url", source);
      const token = await providerJson<{ Success?: boolean; Url?: unknown }>(
        tokenEndpoint.toString(), ["tmgrup.com.tr"], fetcher, { Referer: pageConfig.url },
      );
      if (token.Success !== true) throw new Error("Turkuvaz public player did not issue a stream URL");
      return { provider: "Turkuvaz Media Group", url: requireStreamUrl(token.Url, "Turkuvaz") };
    },
  },
  "/resources/lib/channels/fr/kto:get_live_url": {
    provider: "KTO",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://www.ktotv.com/", ["ktotv.com"], fetcher);
      const declared = [...page.matchAll(/window\.direct_video\.src\s*=\s*["']([^"']+)["']/gi)]
        .map((match) => decodeHtmlText(match[1]));
      const stream = declared.find((value) => /\.m3u8(?:$|[?#])/i.test(value))
        ?? extractHlsCandidate(page);
      return { provider: "KTO", url: requireStreamUrl(stream, "KTO") };
    },
  },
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
        : "https://abcnews-streams.akamaized.net/hls/live/2023560/abcnewshudson1/master.m3u8";
      return { provider: "ABC News", url: requireStreamUrl(url, "ABC News") };
    },
  },
  "/resources/lib/channels/us/pbskids:get_live_url": {
    provider: "PBS Kids",
    async resolve() {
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
        FREECASTER_HOSTS,
        fetcher,
      );
      return {
        provider: "Télé MB",
        url: requireStreamUrl(data.video?.src?.[0]?.src, "Télé MB"),
        headers: { Referer: "https://www.telemb.be/" },
      };
    },
  },
  "/resources/lib/channels/be/rtc:get_live_url": {
    provider: "Qu4tre",
    async resolve() {
      // RTC Télé Liège was renamed Qu4tre; use the broadcaster's current public channel listing.
      return {
        provider: "Qu4tre",
        url: "https://tvlocales-live.freecaster.com/rtc/95d2f6ec-22f7-4027-b23d-d5372116b2ad/95d2f6ec-22f7-4027-b23d-d5372116b2ad.isml/master.m3u8",
        headers: { Referer: "https://www.qu4tre.be/" },
      };
    },
  },
  "/resources/lib/channels/ch/lemanbleu:get_live_url": {
    provider: "Léman Bleu",
    async resolve() {
      return {
        provider: "Léman Bleu",
        url: "https://livevideo.vedge.infomaniak.com/livecast/naxoo/master.m3u8",
      };
    },
  },
  "/resources/lib/channels/fr/tvmonaco:get_live_url": {
    provider: "TVMonaco",
    async resolve() {
      return {
        provider: "TVMonaco",
        url: "https://production-fast-mcrtv.content.okast.tv/channels/2116dc08-1959-465d-857f-3619daefb66b/b702b2b9-aebd-436c-be69-2118f56f3d86/master.m3u8",
      };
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
        "https://api.arte.tv/api/player/v2/config/" + language + "/LIVE",
        ["api.arte.tv"],
        fetcher,
        {
          Accept: "application/vnd.api+json",
          Authorization: "Bearer " + ARTE_API_TOKEN,
        },
      );
      const streams = data.data?.attributes?.streams ?? [];
      const stream = streams.find((entry) => typeof entry.url === "string" && entry.url.length > 0);
      return { provider: "ARTE", url: requireStreamUrl(stream?.url, "ARTE") };
    },
  },  "/resources/lib/channels/wo/eptworld:get_live_url": {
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
    async resolve(channel) {
      const feeds: Record<string, string> = {
        tv5mondeinfo: "info",
        tv5mondefbs: "fbs",
      };
      const feed = feeds[channel.id];
      if (!feed) throw new Error("TV5Monde channel ID is not mapped");
      return {
        provider: "TV5Monde",
        url: `https://ott.tv5monde.com/Content/HLS/Live/channel(${feed})/variant.m3u8`,
      };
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
        FREECASTER_HOSTS,
        fetcher,
      );
      return {
        provider: "Antenne Centre TV",
        url: requireStreamUrl(data.video?.src?.[0]?.src, "Antenne Centre TV"),
        headers: { Referer: "https://www.antennecentre.tv/" },
      };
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
        FREECASTER_HOSTS,
        fetcher,
      );
      return {
        provider: "Télésambre",
        url: requireStreamUrl(data.video?.src?.[0]?.src, "Télésambre"),
        headers: { Referer: "https://www.telesambre.be/" },
      };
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
        FREECASTER_HOSTS,
        fetcher,
      );
      return {
        provider: "TV Lux",
        url: requireStreamUrl(data.video?.src?.[0]?.src, "TV Lux"),
        headers: { Referer: "https://www.tvlux.be/" },
      };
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
  "/resources/lib/channels/wo/afriquemedia:get_live_url": {
    provider: "Afrique Media",
    async resolve() {
      return {
        provider: "Afrique Media",
        url: "https://cloud.odysee.live/content/fe06b3cdc9412e359368b2455b6ea5e93856e382/master.m3u8",
        headers: { Referer: "https://odysee.com" },
      };
    },
  },
  "/resources/lib/channels/ch/canal9:get_live_url": {
    provider: "CANAL9",
    async resolve() {
      return {
        provider: "CANAL9",
        url: "https://livehd.vedge.infomaniak.com/livecast/ik:livehd/manifest.m3u8",
      };
    },
  },
  "/resources/lib/channels/ch/canalalpha:get_live_url": {
    provider: "CANALALPHA",
    async resolve() {
      return {
        provider: "CANALALPHA",
        url: "https://canalalpha.vedge.infomaniak.com/livecast/ik:canalalpha/playlist.m3u8",
      };
    },
  },
  "/resources/lib/channels/ch/latele:get_live_url": {
    provider: "LATELE",
    async resolve() {
      return {
        provider: "LATELE",
        url: "https://latele2.vedge.infomaniak.com/livecast/ik:latele2/manifest.m3u8",
      };
    },
  },
  "/resources/lib/channels/be/bruzz:get_live_url": {
    provider: "BRUZZ",
    async resolve() {
      return {
        provider: "BRUZZ",
        url: "https://hls-origin01-bruzz.cdn02.rambla.be/main/adliveorigin-bruzz/_definst_/V3n5YY.smil/playlist.m3u8",
        headers: { Referer: "https://player.cdn01.rambla.be/players/video-js/" },
      };
    },
  },
  "/resources/lib/channels/wo/rt:get_live_url": {
    provider: "RT",
    async resolve(_channel, fetcher) {
      const referer = "https://rtarabic.org/live/";
      const page = await providerText(referer, ["rtarabic.org", "rtarabic.net", "rtarabic.com"], fetcher);
      const player = page.match(/<(?:div|video|iframe)\b[^>]*(?:live-player__main-video|video-js|player)[^>]*>/i)?.[0] ?? "";
      const stream = player.match(/(?:data-src|src)=["']([^"']+)["']/i)?.[1]
        ?? page.match(/(?:data-src|file|sourceUrl)["'\s:=]+["']([^"']+\.m3u8[^"']*)["']/i)?.[1]
        ?? extractHlsCandidate(page);
      return { provider: "RT", url: requireStreamUrl(stream, "RT"), headers: { Referer: referer } };
    },
  },
  "/resources/lib/channels/fr/franceinter:get_live_url": {
    provider: "France Inter",
    async resolve(_channel, fetcher) {
      return resolveDailymotion(
        "France Inter",
        "x17qw0a",
        "https://www.radiofrance.fr/franceinter/direct",
        fetcher,
      );
    },
  },
  "/resources/lib/channels/fr/publicsenat:get_live_url": {
    provider: "Public Sénat",
    async resolve(_channel, fetcher) {
      const referer = "https://www.publicsenat.fr/direct";
      const page = await providerText(referer, ["publicsenat.fr"], fetcher);
      let videoId = extractDailymotionId(page);
      const liveReferer = "https://www.dailymotion.com/user/publicsenat/live";
      if (!videoId) {
        const live = await providerResponse(liveReferer, ["dailymotion.com"], fetcher, { Referer: referer });
        videoId = extractDailymotionId(live.url) ?? extractDailymotionId(await live.text());
      }
      if (!videoId) throw new Error("Public Sénat's current official live pages did not expose a Dailymotion video ID");
      return resolveDailymotion("Public Sénat", videoId, liveReferer, fetcher);
    },
  },
  "/resources/lib/channels/fr/sportenfrance:get_live_url": {
    provider: "Sport en France",
    async resolve(_channel, fetcher) {
      const endpoint = new URL("https://apisef.mytvchain.com/public/api.php");
      for (const [key, value] of Object.entries({
        a: "getVideos",
        mode: "live",
        onair: "yes",
        reallyLive: "false",
      })) endpoint.searchParams.set(key, value);
      let videoId = "x8sayn8";
      try {
        const data = await providerJson<{ videos?: Array<{ daily_id?: unknown }> }>(
          endpoint.toString(),
          ["apisef.mytvchain.com"],
          fetcher,
          { Referer: "https://www.sportenfrance.com" },
        );
        if (typeof data.videos?.[0]?.daily_id === "string" && data.videos[0].daily_id) {
          videoId = data.videos[0].daily_id;
        }
      } catch {
        // The pinned source resolver explicitly falls back to this public channel ID.
      }
      return resolveDailymotion("Sport en France", videoId, "https://www.sportenfrance.com", fetcher);
    },
  },
  "/resources/lib/channels/wo/aljazeera:get_live_url": {
    provider: "Al Jazeera English",
    async resolve(_channel, fetcher) {
      return resolveBrightcove(
        "Al Jazeera English",
        "665003303001",
        "AvByVmBYDu",
        "6368602483112",
        "https://www.aljazeera.com/",
        fetcher,
      );
    },
  },
  "/resources/lib/channels/wo/channelnewsasia:get_live_url": {
    provider: "Channel NewsAsia",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://www.channelnewsasia.com/watch", ["channelnewsasia.com"], fetcher);
      const videoTag = page.match(/<video-js\b[^>]*>/i)?.[0]
        ?? page.match(/<video\b[^>]*>/i)?.[0]
        ?? "";
      const accountId = videoTag.match(/data-account=["']([0-9]+)["']/i)?.[1];
      const playerId = videoTag.match(/data-player=["']([a-z0-9_-]+)["']/i)?.[1];
      const videoId = videoTag.match(/data-video-id=["']([a-z0-9_-]+)["']/i)?.[1];
      if (!accountId || !playerId || !videoId) throw new Error("Channel NewsAsia did not expose its Brightcove player details");
      return resolveBrightcove(
        "Channel NewsAsia",
        accountId,
        playerId,
        videoId,
        "https://www.channelnewsasia.com/watch",
        fetcher,
      );
    },
  },
  "/resources/lib/channels/ch/carac:get_live_url": {
    provider: "CARAC",
    async resolve(channel) {
      const feeds: Record<string, string> = {
        CARAC1: "https://event.vedge.infomaniak.com/livecast/ik:event/manifest.m3u8",
        CARAC2: "https://onefmmd.vedge.infomaniak.com/livecast/ik:onefmmd/manifest.m3u8",
        CARAC3: "https://lfmmd.vedge.infomaniak.com/livecast/ik:lfmmd/manifest.m3u8",
        CARAC4: "https://edge17.vedge.infomaniak.com/livecast/ik:compack_media_1/playlist.m3u8",
      };
      const url = feeds[channel.id];
      if (!url) throw new Error("CARAC channel ID is not mapped");
      return { provider: channel.id, url };
    },
  },
  "/resources/lib/channels/ch/telem1:get_live_url": {
    provider: "Tele M1",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://www.telem1.ch/live", ["telem1.ch"], fetcher);
      const marker = page.indexOf("contentUrl");
      const section = (marker >= 0 ? page.slice(marker, marker + 4096) : page).replaceAll("\\/", "/");
      const url = section.match(/https?:\/\/[^"'\s]+?\.m3u8[^"'\s]*/i)?.[0];
      return { provider: "Tele M1", url: requireStreamUrl(url, "Tele M1") };
    },
  },

  "/resources/lib/channels/ch/teleticino:get_live_url": {
    provider: "Teleticino",
    async resolve(_channel, fetcher) {
      const referer = "https://www.teleticino.ch/diretta";
      const page = await providerText(referer, ["teleticino.ch"], fetcher);
      const url = extractHlsCandidate(page);
      if (!url) throw new Error("Teleticino's current official direct page did not expose a public HLS source");
      return { provider: "Teleticino", url: requireStreamUrl(url, "Teleticino"), headers: { Referer: referer } };
    },
  },
  "/resources/lib/channels/fr/tv7colmar:get_live_url": {
    provider: "TV7 Colmar",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://www.tv7.fr", ["tv7.fr"], fetcher);
      const container = page.match(/<div\b[^>]*class=["']HDR_VISIO["'][^>]*>/i)?.[0] ?? "";
      const dataUrl = container.match(/data-url=["']([^"']+)["']/i)?.[1];
      if (!dataUrl) throw new Error("TV7 Colmar did not expose its public live player");
      const endpoint = new URL(dataUrl, "https://www.tv7.fr");
      endpoint.searchParams.set("mode", "html");
      const data = await providerJson<{ files?: { auto?: unknown } }>(
        endpoint.toString(),
        ["tv7.fr"],
        fetcher,
        { Referer: "https://www.tv7.fr/" },
      );
      return {
        provider: "TV7 Colmar",
        url: requireStreamUrl(data.files?.auto, "TV7 Colmar"),
        headers: { Referer: "https://www.tv7.fr/" },
      };
    },
  },
  "/resources/lib/channels/fr/tl7:get_live_url": {
    provider: "TL7",
    async resolve(_channel, fetcher) {
      const referer = "https://www.tl7.fr/direct.html";
      const page = await providerText(referer, ["tl7.fr"], fetcher);
      const iframe = page.match(/<iframe\b[^>]*src=["']([^"']*player\.twitch\.tv[^"']*)["'][^>]*>/i)?.[1];
      const twitchSource = iframe ?? page;
      const channelName = twitchSource.match(/[?&]channel=([a-z0-9_]+)/i)?.[1];
      if (!channelName) {
        const videoId = extractDailymotionId(page);
        if (videoId) return resolveDailymotion("TL7", videoId, referer, fetcher);
        throw new Error("TL7's current live page did not expose a supported public player channel");
      }
      const url = new URL("https://usher.ttvnw.net/api/channel/hls/" + encodeURIComponent(channelName) + ".m3u8");
      url.searchParams.set("allow_source", "true");
      url.searchParams.set("allow_audio_only", "true");
      url.searchParams.set("player", "twitchweb");
      url.searchParams.set("segment_preference", "4");
      return { provider: "TL7", url: requireStreamUrl(url.toString(), "TL7"), headers: { Referer: referer } };
    },
  },
  "/resources/lib/channels/fr/sudradio:get_live_url": {
    provider: "Sud Radio",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://www.sudradio.fr/", ["sudradio.fr"], fetcher);
      const iframe = page.match(/<iframe\b[^>]*data-src=["']([^"']+)["'][^>]*>/i)?.[1]
        ?? page.match(/<iframe\b[^>]*src=["']([^"']+)["'][^>]*>/i)?.[1];
      const videoId = iframe?.match(/dailymotion\.com\/(?:video|embed\/video)\/([a-z0-9]+)/i)?.[1] ?? "x8jqxru";
      return resolveDailymotion("Sud Radio", videoId, "https://www.sudradio.fr/", fetcher);
    },
  },
  "/resources/lib/channels/ca/telequebec:get_live_url": {
    provider: "Télé-Québec",
    async resolve(_channel, fetcher) {
      const epgUrl = new URL("https://beacon.playback.api.brightcove.com/telequebec/api/epg");
      epgUrl.searchParams.set("device_type", "web");
      epgUrl.searchParams.set("device_layout", "web");
      epgUrl.searchParams.set("datetimestamp", String(Math.floor(Date.now() / 1000)));
      const epg = await providerJson<{
        data?: { blocks?: Array<{ widgets?: Array<{ playlist?: { contents?: Array<{
          id?: unknown;
          streams?: Array<{ id?: unknown }>;
        }> } }> }> };
      }>(epgUrl.toString(), ["beacon.playback.api.brightcove.com"], fetcher);
      const live = epg.data?.blocks?.[0]?.widgets?.[0]?.playlist?.contents?.[0];
      const contentId = typeof live?.id === "string" ? live.id : "";
      const streamId = typeof live?.streams?.[0]?.id === "string" ? live.streams[0].id : "";
      if (!contentId || !streamId) throw new Error("Télé-Québec EPG did not identify a live stream");
      const asset = await providerJsonPost<{
        data?: { stream?: {
          video_provider_details?: { account_id?: unknown };
          url?: unknown;
        } };
      }>(
        `https://beacon.playback.api.brightcove.com/telequebec/api/assets/${encodeURIComponent(contentId)}/streams/${encodeURIComponent(streamId)}`,
        ["beacon.playback.api.brightcove.com"],
        fetcher,
        new URLSearchParams({ device_layout: "web", device_type: "web" }),
      );
      const accountId = asset.data?.stream?.video_provider_details?.account_id;
      const videoId = asset.data?.stream?.url;
      if (typeof accountId !== "string" || typeof videoId !== "string") {
        throw new Error("Télé-Québec stream metadata did not identify its Brightcove asset");
      }
      return resolveBrightcove(
        "Télé-Québec",
        accountId,
        "default",
        videoId,
        "https://www.telequebec.com/",
        fetcher,
      );
    },
  },
  "/resources/lib/channels/ca/tva:get_live_url": {
    provider: "TVA",
    async resolve(channel, fetcher) {
      const page = await providerText(
        `https://www.qub.ca/tvaplus/${encodeURIComponent(channel.id)}/en-direct`,
        ["qub.ca"],
        fetcher,
      );
      const encodedUrl = page.match(/"videoSourceUrl"\s*:\s*"([^"]+)"/i)?.[1];
      const url = encodedUrl?.replaceAll("\\/", "/").replaceAll("\\u0026", "&");
      return { provider: "TVA", url: requireStreamUrl(url, "TVA") };
    },
  },
  "/resources/lib/channels/fr/telepaese:get_live_url": {
    provider: "TéléPaese",
    async resolve(_channel, fetcher) {
      const referer = "https://tv.telepaese.media/live5/";
      const widgetUrl = "https://srv.webtvmanager.fr/live-stream-video-widget/viatelepaese";
      const page = await providerText(widgetUrl, ["srv.webtvmanager.fr"], fetcher, { Referer: referer });
      const stream = extractHlsCandidate(page);
      if (!stream) throw new Error("TéléPaese's current official live widget did not expose a public HLS source");
      return { provider: "TéléPaese", url: requireStreamUrl(stream, "TéléPaese"), headers: { Referer: widgetUrl } };
    },
  },  "/resources/lib/channels/be/matele:get_live_url": {
    provider: "MATELE",
    async resolve() {
      return {
        provider: "MATELE",
        url: "https://live.matele.be/hls/live.m3u8",
      };
    },
  },
  "/resources/lib/channels/be/canalzoom:get_live_url": {
    provider: "Canal Zoom",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://www.canalzoom.be/direct", ["canalzoom.be"], fetcher);
      const token = page.match(/"live_token"\s*:\s*"([a-f0-9-]{16,64})"/i)?.[1];
      if (!token) throw new Error("Canal Zoom did not expose its public Freecaster live token");
      return {
        provider: "Canal Zoom",
        url: `https://tvlocales-live.freecaster.com/${token}/${token}.isml/master.m3u8`,
      };
    },
  },
  "/resources/lib/channels/fr/20minutes:get_live_url": {
    provider: "20 Minutes",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://www.20minutes.fr/tv/direct", ["20minutes.fr"], fetcher);
      const iframe = page.match(/<iframe\b[^>]*allowfullscreen[^>]*>/i)?.[0]
        ?? page.match(/<iframe\b[^>]*>/i)?.[0]
        ?? "";
      const source = iframe.match(/\b(?:data-src|src)=["']([^"']+)["']/i)?.[1];
      if (!source) throw new Error("20 Minutes did not expose its live player iframe");
      const playerUrl = assertHttpsUrl(new URL(source, "https://www.20minutes.fr").toString(), "20 Minutes player");
      if (!hostAllowed(playerUrl, ["20minutes.fr", "www.ultimedia.com"])) throw new Error("20 Minutes official page embeds an unapproved player host: " + new URL(playerUrl).hostname);
      const player = await providerText(playerUrl, ["www.ultimedia.com"], fetcher, { Referer: "https://www.20minutes.fr/tv/direct" });
      try {
        const raw = extractJsonObjectAfter(player, "DtkPlayer.init(");
        const data = JSON.parse(raw) as {
          video?: { media_sources?: { live?: { src?: unknown } } };
        };
        return {
          provider: "20 Minutes",
          url: requireStreamUrl(data.video?.media_sources?.live?.src, "20 Minutes"),
          headers: { Referer: playerUrl },
        };
      } catch (error) {
        const publicHls = extractHlsCandidate(player);
        if (publicHls) {
          return {
            provider: "20 Minutes",
            url: requireStreamUrl(publicHls, "20 Minutes"),
            headers: { Referer: playerUrl },
          };
        }
        throw new Error("20 Minutes player did not expose a public HLS source or DtkPlayer data: " + (error instanceof Error ? error.message : "unknown player response"));
      }
    },
  },
  "/resources/lib/channels/ie/tg4:get_live_url": {
    provider: "TG4",
    async resolve(_channel, fetcher) {
      const referer = "https://www.tg4.ie/en/player/watch-live/home/";
      const page = await providerText(referer, ["tg4.ie"], fetcher);
      const videoId = page.match(/(?:VideoID|videoId|video_id|data-video-id)["'\s:=]+["']?([a-z0-9_-]+)/i)?.[1]
        ?? page.match(/[?&]videoId=([a-z0-9_-]+)/i)?.[1];
      const accountId = page.match(/(?:data-account|accountId|account_id)["'\s:=,]+["']?(\d{8,})/i)?.[1];
      const playerId = page.match(/(?:data-player|playerId|player_id)["'\s:=,]+["']?([a-z0-9_-]+)/i)?.[1];
      if (!accountId || !playerId || !videoId) {
        throw new Error("TG4's current live-player page did not expose complete public Brightcove player metadata");
      }
      return resolveBrightcove("TG4", accountId, playerId, videoId, referer, fetcher);
    },
  },
  "/resources/lib/channels/be/ln24:get_live_url": {
    provider: "LN24",
    async resolve(_channel, fetcher) {
      const referer = "https://www.ln24.be/en-direct/";
      const page = await providerText(referer, ["ln24.be"], fetcher);
      const playerSource = page.match(/(?:href|src)=["']([^"']*rise-api\/videoplayers\/live\.php[^"']*)["']/i)?.[1];
      const playerUrl = new URL(playerSource ?? "/rise-api/videoplayers/live.php?autoplay=on", referer).toString();
      const player = await providerText(playerUrl, ["ln24.be"], fetcher, { Referer: referer });
      if (/not available in your region|pas disponible dans votre région/i.test(player)) {
        throw new Error("Region-restricted: LN24's official player says this content is unavailable in this region");
      }
      const stream = extractHlsCandidate(player);
      if (!stream) throw new Error("LN24's current official live player did not expose a public HLS source");
      return { provider: "LN24", url: requireStreamUrl(stream, "LN24"), headers: { Referer: playerUrl } };
    },
  },
  "/resources/lib/channels/mk/mpt:get_live_url": {
    provider: "MPT",
    async resolve(channel, fetcher) {
      const referer = "https://play.mrt.com.mk/live";
      const page = await providerText(referer, ["play.mrt.com.mk"], fetcher);
      const anchors = [...page.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi)];
      const normalizeLabel = (value: string) => value.toLowerCase()
        .replace(/м/g, "m").replace(/р/g, "p").replace(/т/g, "t")
        .replace(/[^\p{L}\p{N}]/gu, "");
      const channelNumber = channel.id.match(/^MPT\s*(\d+)$/i)?.[1];
      const aliases = channelNumber ? ["MRT " + channelNumber, "MRT" + channelNumber] : [];
      const wanted = new Set([channel.id, channel.name, ...aliases].map(normalizeLabel));
      const anchor = anchors.find((match) => wanted.has(normalizeLabel(decodeHtmlText(match[2].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim()))));
      const href = anchor?.[1].match(/\bhref=["']([^"']+)["']/i)?.[1];
      if (!href) throw new Error("MPT did not list channel " + channel.id + " on its official live page");
      const playerUrl = new URL(decodeHtmlText(href), referer).toString();
      if (!hostAllowed(playerUrl, ["play.mrt.com.mk"])) throw new Error("MPT player URL is outside the official player host");
      const player = await providerText(playerUrl, ["play.mrt.com.mk"], fetcher, { Referer: referer });
      const playlist = player.match(/gxArCurrPlaylist\s*=\s*(\[\[[\s\S]*?\]\])/i)?.[1];
      let stream: unknown;
      if (playlist) {
        try {
          const data = JSON.parse(playlist) as Array<Array<{ src?: unknown }>>;
          stream = data[0]?.[0]?.src;
        } catch {
          stream = undefined;
        }
      }
      stream ??= extractHlsCandidate(player);
      if (!stream) throw new Error("MPT player page did not expose a public HLS source");
      return { provider: "MPT", url: requireStreamUrl(stream, "MPT"), headers: { Referer: playerUrl } };
    },
  },

  "/resources/lib/channels/ma/snrt:get_live_url": {
    provider: "SNRT",
    async resolve(channel, fetcher) {
      const endpoint = new URL("https://snrtlive.atlashoster.net/api/feeds-by-category");
      endpoint.searchParams.set("lang", "fr");
      endpoint.searchParams.set("category", "3");
      const items = await providerJson<Array<{ id?: string | number; url?: unknown }>>(endpoint.toString(), ["snrtlive.atlashoster.net"], fetcher);
      const item = items.find((entry) => String(entry.id) === channel.id);
      if (!item) throw new Error("SNRT public feed catalogue did not include channel " + channel.id);
      return { provider: "SNRT", url: requireStreamUrl(item.url, "SNRT") };
    },
  },

  "/resources/lib/channels/gr/ept:get_live_url": {
    provider: "ERT",
    async resolve(channel, fetcher) {
      const liveCodes: Record<string, string> = {
        eptnews: "ert-news", ept1: "ept1-live", ept2: "ept2-live", ept3: "ept3-live-2",
        eptsport1: "ert-sports-live-ww", eptsport2: "ert-sports-2-live-ww", eptkids: "ert-kids-live",
      };
      const codename = liveCodes[channel.id];
      if (!codename) throw new Error("ERT has no public live mapping for " + channel.id);
      const endpoint = new URL("https://api.app.ertflix.gr/v1/Player/AcquireContent");
      endpoint.searchParams.set("platformCodename", "www");
      endpoint.searchParams.set("codename", codename);
      const data = await providerJson<{
        MediaFiles?: Array<{ Formats?: Array<{ Url?: unknown }> }>;
        DRM?: unknown;
        drm?: unknown;
      }>(endpoint.toString(), ["api.app.ertflix.gr"], fetcher);
      if (data.DRM || data.drm) throw new Error("ERT stream is provider-restricted because DRM is required");
      const formats = data.MediaFiles?.flatMap((media) => media.Formats ?? []) ?? [];
      const format = formats.find((entry) => typeof entry.Url === "string" && /\.m3u8(?:$|[?#])/i.test(entry.Url))
        ?? formats.find((entry) => typeof entry.Url === "string" && /\.mpd(?:$|[?#])/i.test(entry.Url));
      return { provider: "ERT", url: requireStreamUrl(format?.Url, "ERT") };
    },
  },

  "/resources/lib/channels/pl/tvp:get_live_url": {
    provider: "TVP",
    async resolve(channel, fetcher) {
      const fallbackIds: Record<string, number> = {
        tvp1: 399697, tvp2: 399698, tvpinfo: 399699, tvppolonia: 399723,
        tvpwilno: 999687, tvpworld: 399731, tvpalfa: 399726, tvp3: 399732,
      };
      const liveId = fallbackIds[channel.id];
      if (!liveId) throw new Error("TVP does not have a public VOD live fallback for " + channel.id);
      return resolveTvpProduct(liveId, fetcher);
    },
  },

  "/resources/lib/channels/pl/tvp:get_vod_live_url": {
    provider: "TVP",
    async resolve(channel, fetcher) {
      const liveIds: Record<string, number> = {
        tvpabc: 399704, tvpabc2: 399727, tvpkryminaly: 2543050, tvpmilosc: 2724087,
        tvpmuzyka: 2999109, tvpkultura: 399700, tvpkobieta: 399701, tvpsport: 399702,
        tvphistoria: 399703, tvpdokument: 399721, tvpnauka: 399722, tvprozrywka: 399724,
        tvphistoria2: 399725, tvpkultura2: 399728, belsat: 399729, tvpsejm: 1065594,
        tvpsenat: 1065595,
      };
      const liveId = liveIds[channel.id];
      if (!liveId) throw new Error("TVP does not have a public VOD live mapping for " + channel.id);
      return resolveTvpProduct(liveId, fetcher);
    },
  },

  "/resources/lib/channels/it/mediaset:get_live_url": {
    provider: "Mediaset",
    async resolve(channel, fetcher) {
      const data = await providerJson<{
        entries?: Array<{
          callSign?: string;
          tuningInstruction?: { "urn:theplatform:tv:location:any"?: Array<{
            format?: string;
            assetTypes?: string[];
            publicUrls?: unknown[];
          }> };
        }>;
      }>("https://feed.entertainment.tv.theplatform.eu/f/PR1GhC/mediaset-prod-all-stations", ["feed.entertainment.tv.theplatform.eu"], fetcher);
      const item = data.entries?.find((entry) => entry.callSign === channel.id);
      const sources = item?.tuningInstruction?.["urn:theplatform:tv:location:any"] ?? [];
      const source = sources.find((entry) => entry.format === "application/x-mpegURL" && entry.assetTypes?.includes("geoIT"));
      const url = source?.publicUrls?.find((value) => typeof value === "string");
      if (!url) throw new Error("Mediaset has no public geoIT HLS feed for " + channel.id);
      return { provider: "Mediaset", url: requireStreamUrl(url, "Mediaset") };
    },
  },

  "/resources/lib/channels/it/raiplay:get_live_url": {
    provider: "RaiPlay",
    async resolve(channel, fetcher) {
      const endpoint = "https://www.raiplay.it/dirette/" + encodeURIComponent(channel.id) + ".json";
      const data = await providerJson<{ video?: { content_url?: unknown } }>(endpoint, ["raiplay.it", "rai.it"], fetcher);
      if (typeof data.video?.content_url !== "string") throw new Error("RaiPlay did not expose a content URL for " + channel.id);
      const contentUrl = new URL(data.video.content_url);
      contentUrl.searchParams.set("output", "64");
      const xml = await providerText(contentUrl.toString(), ["raiplay.it", "rai.it", "mediapolis.rai.it"], fetcher);
      const cdata = xml.match(/<!\[CDATA\[([\s\S]*?)\]\]>/)?.[1];
      return { provider: "RaiPlay", url: requireStreamUrl(cdata, "RaiPlay") };
    },
  },

  "/resources/lib/channels/tr/trt:get_live_url": {
    provider: "TRT",
    async resolve(channel) {
      const id = channel.id.trim().toLowerCase();
      if (!/^(trt1|trt2|trtavaz|trtbelgesel|trtcocuk|trthaber)$/.test(id)) throw new Error("TRT channel ID is not in the approved public TV list");
      return { provider: "TRT", url: requireStreamUrl("https://tv-" + id + ".medya.trt.com.tr/master.m3u8", "TRT") };
    },
  },
  "/resources/lib/channels/es/rtve:get_live_url": {
    provider: "RTVE",
    async resolve(channel) {
      const id = channel.id.trim().toLowerCase();
      if (!/^(la1|la2|tdp|24h)$/.test(id)) throw new Error("RTVE channel ID is not in the approved public TV list");
      return { provider: "RTVE", url: requireStreamUrl("https://rtvelivestream-lvlt.rtve.es/" + id + "/" + id + "_main.m3u8", "RTVE") };
    },
  },
  "/resources/lib/channels/si/rtvslo:get_live_url": {
    provider: "RTV Slovenija",
    async resolve(channel, fetcher) {
      const shortcuts: Record<string, string> = {
        slo1: "s1", slo2: "s2", slo3: "s3", kp1: "kp", mb1: "mb", mmctv: "mmc",
      };
      const shortcut = shortcuts[channel.id];
      if (!shortcut) throw new Error("RTV Slovenija channel ID is not supported");
      const page = await providerText("https://www.rtvslo.si/tv/vzivo/tv" + shortcut, ["rtvslo.si"], fetcher);
      const clientId = page.match(/client_id\s*[:=]\s*["']?([^&"'\s;]+)/i)?.[1]
        ?? page.match(/client_id=([^&"'\s;]+)/i)?.[1];
      if (!clientId) throw new Error("RTV Slovenija live page did not expose its public client ID");
      const endpoint = new URL("https://api.rtvslo.si/ava/getLiveStream/tv." + channel.id);
      endpoint.searchParams.set("callback", "ava_");
      endpoint.searchParams.set("client_id", clientId);
      const jsonp = await providerText(endpoint.toString(), ["api.rtvslo.si"], fetcher);
      const start = jsonp.indexOf("(");
      const end = jsonp.lastIndexOf(")");
      if (start < 0 || end <= start) throw new Error("RTV Slovenija returned an invalid live response");
      const payload = JSON.parse(jsonp.slice(start + 1, end)) as {
        response?: { mediaFiles?: Array<{ streamer?: unknown; file?: unknown }> };
      };
      const media = payload.response?.mediaFiles?.find((item) =>
        typeof item.streamer === "string" && typeof item.file === "string",
      );
      if (!media) throw new Error("RTV Slovenija did not expose a live media file");
      return { provider: "RTV Slovenija", url: requireStreamUrl(String(media.streamer) + String(media.file), "RTV Slovenija") };
    },
  },
  "/resources/lib/channels/pe/atv:get_live_url": {
    provider: "ATV Peru",
    async resolve(channel, fetcher) {
      if (!["atv", "atvmas"].includes(channel.id)) throw new Error("ATV Peru channel ID is not supported");
      const page = await providerText("https://www.atv.pe/envivo-" + channel.id, ["atv.pe"], fetcher);
      const raw = page.match(/["']streamUrl["']\s*:\s*["']([^"']+)["']/i)?.[1];
      const stream = raw?.replaceAll("\\/", "/").replaceAll("\\u0026", "&");
      return { provider: "ATV Peru", url: requireStreamUrl(stream, "ATV Peru") };
    },
  },
  "/resources/lib/channels/bo/boliviatv:get_live_url": {
    provider: "Bolivia TV",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://www.boliviatv.bo/principal/vivo71.php", ["boliviatv.bo"], fetcher);
      const videoId = extractDailymotionId(page);
      if (!videoId) throw new Error("Bolivia TV official page did not expose its Dailymotion player");
      return resolveDailymotion("Bolivia TV", videoId, "www.boliviatv.bo", fetcher);
    },
  },
  "/resources/lib/channels/tn/nessma:get_live_url": {
    provider: "Nessma TV",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://www.nessma.tv/ar/live", ["nessma.tv"], fetcher);
      const videoId = extractDailymotionId(page);
      if (!videoId) throw new Error("Nessma TV official page did not expose its Dailymotion player");
      return resolveDailymotion("Nessma TV", videoId, "www.nessma.tv", fetcher);
    },
  },
  "/resources/lib/channels/ro/atomic:get_live_url": {
    provider: "Atomic TV",
    async resolve(channel, fetcher) {
      if (!["atomictv", "atomicacademytv"].includes(channel.id)) throw new Error("Atomic channel ID is not supported");
      const host = channel.id + ".ro";
      const page = await providerText("https://www." + host + "/", [host], fetcher);
      const source = page.match(/<source\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1]
        ?? page.match(/<video\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1];
      return { provider: "Atomic TV", url: requireStreamUrl(decodeHtmlText(source ?? ""), "Atomic TV") };
    },
  },
  "/resources/lib/channels/ch/srgssr:get_live_url": {
    provider: "SRG SSR",
    async resolve(channel, fetcher) {
      const channelMap: Record<string, { brand: string; title: string }> = {
        rtsun: { brand: "rts", title: "RTS 1" },
        rtsdeux: { brand: "rts", title: "RTS 2" },
        rtsinfo: { brand: "rts", title: "RTS Info" },
        rsila1: { brand: "rsi", title: "La 1" },
        rsila2: { brand: "rsi", title: "La 2" },
        srf1: { brand: "srf", title: "SRF 1" },
        srfinfo: { brand: "srf", title: "SRF info" },
        srfzwei: { brand: "srf", title: "SRF zwei" },
        rtraufsrf1: { brand: "rtr", title: "RTR auf SRF 1" },
        rtraufsrfinfo: { brand: "rtr", title: "RTR auf SRF Info" },
        rtraufsrf2: { brand: "rtr", title: "RTR auf SRF 2" },
      };
      const selection = channelMap[channel.id];
      if (!selection) throw new Error("SRG SSR channel is not a supported television service");
      const listUrl = "https://www." + selection.brand + ".ch/play/v3/api/" + selection.brand + "/production/tv-livestreams";
      const liveList = await providerJson<{ data?: Array<{ title?: string; id?: string }> }>(
        listUrl, [selection.brand + ".ch"], fetcher,
      );
      const liveEntry = (liveList.data ?? []).find((item) =>
        typeof item.id === "string" && item.title?.toLowerCase() === selection.title.toLowerCase(),
      );
      if (!liveEntry?.id) throw new Error("SRG SSR did not publish the selected live television entry");

      const infoUrl = new URL(
        "https://il.srgssr.ch/integrationlayer/2.0/mediaComposition/byUrn/urn:" +
        selection.brand + ":video:" + liveEntry.id + ".json",
      );
      infoUrl.searchParams.set("onlyChapters", "false");
      infoUrl.searchParams.set("vector", "portalplay");
      const info = await providerJson<{
        chapterList?: Array<{
          urn?: string;
          resourceList?: Array<{
            protocol?: string;
            quality?: string;
            url?: string;
            drmList?: unknown[];
          }>;
        }>;
      }>(infoUrl.toString(), ["il.srgssr.ch"], fetcher);
      const chapter = (info.chapterList ?? []).find((item) => item.urn === liveEntry.id)
        ?? info.chapterList?.[0];
      const resources = (chapter?.resourceList ?? []).filter((resource) =>
        ["hls", "hls-dvr"].includes((resource.protocol ?? "").toLowerCase()) &&
        typeof resource.url === "string" &&
        (!resource.drmList || resource.drmList.length === 0),
      );
      resources.sort((left, right) => {
        const rank = (quality?: string) => /hd|high/i.test(quality ?? "") ? 2 : /sd|standard/i.test(quality ?? "") ? 1 : 0;
        return rank(right.quality) - rank(left.quality);
      });
      const selected = resources[0];
      if (!selected?.url) throw new Error("provider-restricted: SRG SSR did not expose a public non-DRM HLS resource");

      const manifest = new URL(requireStreamUrl(selected.url, "SRG SSR"));
      const directory = manifest.pathname.slice(0, manifest.pathname.lastIndexOf("/") + 1);
      const tokenUrl = new URL("https://tp.srgssr.ch/akahd/token");
      tokenUrl.searchParams.set("acl", directory + "*");
      const tokenResponse = await providerJson<{ token?: { authparams?: string } }>(
        tokenUrl.toString(), ["tp.srgssr.ch"], fetcher,
      );
      if (!tokenResponse.token?.authparams) throw new Error("SRG SSR did not issue public HLS access parameters");
      const auth = new URLSearchParams(tokenResponse.token.authparams);
      for (const [key, value] of auth) manifest.searchParams.set(key, value);
      return { provider: "SRG SSR", url: requireStreamUrl(manifest.toString(), "SRG SSR") };
    },
  },
  "/resources/lib/channels/tr/dogus:get_live_url": {
    provider: "Doğuş TV",
    async resolve(channel, fetcher) {
      const pageConfig: Record<string, { url: string; kind: "daion" | "live" }> = {
        dmax: { url: "https://www.dmax.com.tr/canli-izle", kind: "daion" },
        tlc: { url: "https://www.tlctv.com.tr/canli-izle", kind: "daion" },
        eurostar: { url: "https://www.eurostartv.com.tr/canli-izle", kind: "live" },
      };
      const config = pageConfig[channel.id];
      if (!config) throw new Error("Doğuş channel is not in the public HLS allowlist");
      const pageHost = new URL(config.url).hostname;
      const page = await providerText(config.url, [pageHost], fetcher);
      let raw: string | undefined;
      if (config.kind === "daion") {
        raw = page.match(/daionUrl\s*:\s*['"]([^'"]+)['"]/i)?.[1];
        if (raw) {
          const parsed = new URL(raw);
          if (parsed.protocol !== "https:") throw new Error("Doğuş source is not HTTPS");
          parsed.hostname = parsed.hostname.replace("dogus", "dogus-live");
          raw = parsed.toString();
        }
      } else {
        raw = page.match(/var\s+liveUrl\s*=\s*['"]([^'"]+)['"]/i)?.[1];
      }
      return { provider: "Doğuş TV", url: requireStreamUrl(decodeHtmlText(raw ?? ""), "Doğuş TV") };
    },
  },
  "/resources/lib/channels/tr/cinergroup:get_live_url": {
    provider: "Ciner Group",
    async resolve(channel, fetcher) {
      const pages: Record<string, { url: string; kind: "script" | "htplay" | "htplay_video" }> = {
        bloomberght: { url: "https://www.bloomberght.com/tv", kind: "script" },
        haberturk: { url: "https://www.haberturk.com/canliyayin", kind: "script" },
        showtv: { url: "https://www.showtv.com.tr/canli-yayin", kind: "htplay" },
        showturk: { url: "https://www.showturk.com.tr/canli-yayin", kind: "htplay_video" },
      };
      const config = pages[channel.id];
      if (!config) throw new Error("Ciner Group channel is not in the public HLS allowlist");
      const page = await providerText(config.url, [new URL(config.url).hostname], fetcher);
      let streamUrl: string | undefined;
      if (config.kind === "script") {
        streamUrl = page.match(/var\s+videoUrl\s*=\s*["']([^"']+)["']/i)?.[1];
      } else if (config.kind === "htplay") {
        const payloadText = page.match(/class=["'][^"']*htplay[^"']*["'][^>]*data-ht=["']([^"']+)["']/i)?.[1];
        if (payloadText) {
          const payload = JSON.parse(decodeHtmlText(payloadText)) as { ht_stream_m3u8?: unknown };
          if (typeof payload.ht_stream_m3u8 === "string") streamUrl = payload.ht_stream_m3u8;
        }
      } else {
        const payloadText = page.match(/class=["'][^"']*htplay_video[^"']*["'][^>]*data-ht=["']([^"']+)["']/i)?.[1];
        if (payloadText) {
          const payload = JSON.parse(decodeHtmlText(payloadText)) as { ht_stream_m3u8?: unknown };
          if (typeof payload.ht_stream_m3u8 === "string") streamUrl = payload.ht_stream_m3u8;
        }
      }
      return { provider: "Ciner Group", url: requireStreamUrl(decodeHtmlText(streamUrl ?? ""), "Ciner Group") };
    },
  },
  "/resources/lib/channels/tr/kanal7:get_live_url": {
    provider: "Kanal 7",
    async resolve(channel, fetcher) {
      if (!["kanal7", "kanal7avrupa"].includes(channel.id)) {
        throw new Error("Kanal 7 channel ID is not supported");
      }
      const page = await providerText("https://www.kanal7.com/canli-izle", ["kanal7.com"], fetcher);
      const matches = [...page.matchAll(/['"]video-source['"]\s*,\s*['"]([^'"]+)['"]/g)];
      const index = channel.id === "kanal7avrupa" ? 1 : 0;
      return { provider: "Kanal 7", url: requireStreamUrl(decodeHtmlText(matches[index]?.[1] ?? ""), "Kanal 7") };
    },
  },
  "/resources/lib/channels/jp/qvc:get_live_url": {
    provider: "QVC Japan",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://qvc.jp/content/shop-live-tv.html", ["qvc.jp"], fetcher);
      const encoded = page.match(/oLiveStreams\s*=\s*(.*?)\s*,\s*liveDefaultChannel/i)?.[1];
      if (!encoded) throw new Error("QVC Japan page did not expose its live stream configuration");
      const config = JSON.parse(decodeHtmlText(encoded)) as { QVC?: { url?: unknown } };
      return { provider: "QVC Japan", url: requireStreamUrl(config.QVC?.url, "QVC Japan") };
    },
  },
  "/resources/lib/channels/cn/cctv:get_live_url": {
    provider: "CCTV",
    async resolve(channel, fetcher) {
      if (!["cctv1", "cctv13"].includes(channel.id)) {
        throw new Error("CCTV channel is not in the verified public route set");
      }
      const endpoint = new URL("https://vdn.live.cntv.cn/api2/liveHtml5.do");
      endpoint.searchParams.set("channel", "pa://cctv_p2p_hd" + channel.id);
      endpoint.searchParams.set("client", "html5");
      endpoint.searchParams.set("ip", "127.0.0.1");
      const response = await providerText(endpoint.toString(), ["vdn.live.cntv.cn"], fetcher);
      const payload = JSON.parse(extractJsonObjectAfter(response, "var ")) as { hls_url?: { hls2?: unknown } };
      return { provider: "CCTV", url: requireStreamUrl(payload.hls_url?.hls2, "CCTV") };
    },
  },
  "/resources/lib/channels/wo/qvc:get_live_url": {
    provider: "QVC",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://www.qvc.com/content/shop-live-tv.html", ["qvc.com"], fetcher);
      const encoded = page.match(/oLiveStreams\s*=\s*(.*?)\s*,\s*liveDefaultChannel/i)?.[1];
      if (!encoded) throw new Error("QVC live page did not expose its stream configuration");
      const config = JSON.parse(decodeHtmlText(encoded)) as { QVC?: { url?: unknown } };
      return { provider: "QVC", url: requireStreamUrl(config.QVC?.url, "QVC") };
    },
  },
  "/resources/lib/channels/tr/beyaz:get_live_url": {
    provider: "Beyaz TV",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://beyaztv.com.tr/canli-yayin", ["beyaztv.com.tr"], fetcher);
      const url = page.match(/videoUrl\s*=\s*["']([^"']+)["']/i)?.[1];
      return { provider: "Beyaz TV", url: requireStreamUrl(decodeHtmlText(url ?? ""), "Beyaz TV") };
    },
  },
  "/resources/lib/channels/fr/bfmtv:get_live_url": {
    provider: "BFM TV",
    async resolve(channel, fetcher) {
      const pages: Record<string, string> = {
        "BFM TV": "https://www.bfmtv.com/en-direct/",
        "BFM Business": "https://www.bfmtv.com/economie/en-direct/",
        "BFM2": "https://www.bfmtv.com/en-direct/bfm2",
      };
      const pageUrl = pages[channel.id];
      if (!pageUrl) throw new Error("BFM resolver route is not a specific supported TV service");
      const page = await providerText(pageUrl, ["bfmtv.com"], fetcher);
      const player = page.match(/<div\b(?=[^>]*class=["']bitmovin-player-container["'])[^>]*>/i)?.[0];
      const stream = player?.match(/\bdata-video-url=["']([^"']+)["']/i)?.[1];
      return {
        provider: channel.id,
        url: requireStreamUrl(decodeHtmlText(stream ?? ""), channel.id),
        headers: { Referer: pageUrl },
      };
    },
  },
  "/resources/lib/channels/uk/sky:get_live_url": {
    provider: "Sky News",
    async resolve(_channel, fetcher) {
      const referer = "https://news.sky.com/watch-live";
      const page = await providerText(referer, ["news.sky.com"], fetcher);
      const player = page.match(/<div\b(?=[^>]*class=["']ui-video-player["'])[^>]*>/i)?.[0];
      if (!player) throw new Error("Sky News live page did not expose its public Brightcove player");
      const accountId = player.match(/\bdata-account-id=["']([^"']+)["']/i)?.[1];
      const playerId = player.match(/\bdata-player-id=["']([^"']+)["']/i)?.[1];
      const rawVideoId = player.match(/\bdata-video-id=["']([^"']+)["']/i)?.[1];
      if (!accountId || !playerId || !rawVideoId) {
        throw new Error("Sky News live page did not expose complete Brightcove player metadata");
      }
      const videoId = rawVideoId.startsWith("ref:") ? rawVideoId : "ref:" + rawVideoId;
      return resolveBrightcove("Sky News", accountId, playerId, videoId, referer, fetcher);
    },
  },
  "/resources/lib/channels/ch/tvm3:get_live_url": {
    provider: "TVM3",
    async resolve(_channel, fetcher) {
      return resolveInfomaniakLive(
        "TVM3", "https://www.tvm3.ch/", ["tvm3.ch"], "tvm3", "html5", null, fetcher,
      );
    },
  },
  "/resources/lib/channels/ch/lfmtv:get_live_url": {
    provider: "LFM TV",
    async resolve(_channel, fetcher) {
      return resolveInfomaniakLive(
        "LFM TV",
        "https://player.infomaniak.com/?channel=5240&player=3391",
        ["player.infomaniak.com"],
        "lfmmd",
        "test",
        "3391",
        fetcher,
      );
    },
  },
  "/resources/lib/channels/tr/24tv:get_live_url": {
    provider: "24 TV",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://www.yirmidort.tv/canli-yayin/", ["yirmidort.tv"], fetcher);
      const url = page.match(/<source\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1];
      return { provider: "24 TV", url: requireStreamUrl(decodeHtmlText(url ?? ""), "24 TV") };
    },
  },
  "/resources/lib/channels/tr/360tv:get_live_url": {
    provider: "360 TV",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://www.tv360.com.tr/canli-yayin", ["tv360.com.tr"], fetcher);
      const url = page.match(/<source\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1];
      return { provider: "360 TV", url: requireStreamUrl(decodeHtmlText(url ?? ""), "360 TV") };
    },
  },
  "/resources/lib/channels/tr/cnnturk:get_live_url": {
    provider: "CNN Türk",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://www.cnnturk.com/canli-yayin", ["cnnturk.com"], fetcher);
      const raw = page.match(/"contentUrl"\s*:\s*"([^"]+)"/i)?.[1];
      const decoded = decodeHtmlText(raw ?? "").replaceAll("\\/", "/");
      const url = decoded.replace("cdn.dogannet.tv", "live.duhnet.tv");
      return { provider: "CNN Türk", url: requireStreamUrl(url, "CNN Türk") };
    },
  },
  "/resources/lib/channels/tr/teve2:get_live_url": {
    provider: "Teve2",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://www.teve2.com.tr/canli-yayin", ["teve2.com.tr"], fetcher);
      const raw = page.match(/"contentUrl"\s*:\s*"([^"]+)"/i)?.[1];
      const url = decodeHtmlText(raw ?? "").replaceAll("\\/", "/");
      return { provider: "Teve2", url: requireStreamUrl(url, "Teve2") };
    },
  },
  "/resources/lib/channels/tr/haberglobal:get_live_url": {
    provider: "Haber Global",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://haberglobal.com/canli-yayin", ["haberglobal.com"], fetcher);
      const videoId = page.match(/data-video=["']([^"']+)["']/i)?.[1];
      if (!videoId) throw new Error("Haber Global official page did not expose its Dailymotion live video ID");
      return resolveDailymotion("Haber Global", decodeHtmlText(videoId), "haberglobal.com", fetcher);
    },
  },
  "/resources/lib/channels/tr/tv8:get_live_url": {
    provider: "TV8",
    async resolve(channel, fetcher) {
      if (channel.id !== "tv8") {
        throw new Error("TV8 International does not have a separately verified public player source");
      }
      const page = await providerText("https://www.tv8.com.tr/canli-yayin", ["tv8.com.tr"], fetcher);
      const url = page.match(/var\s+videoUrl\s*=\s*["']([^"']+\.m3u8[^"']*)["']/i)?.[1];
      return { provider: "TV8", url: requireStreamUrl(decodeHtmlText(url ?? ""), "TV8") };
    },
  },
  "/resources/lib/channels/tr/tvnet:get_live_url": {
    provider: "TVNET",
    async resolve(_channel, fetcher) {
      const page = await providerText("https://tvnet.com.tr/canli-yayin", ["tvnet.com.tr"], fetcher);
      const url = page.match(/<source\b[^>]*\bsrc=["']([^"']+)["']/i)?.[1];
      return { provider: "TVNET", url: requireStreamUrl(decodeHtmlText(url ?? ""), "TVNET") };
    },
  },
  "/resources/lib/channels/lt/lrt:get_live_url": {
    provider: "Lithuanian LRT",
    async resolve(channel, fetcher) {
      if (!["LTV1", "LTV2", "WORLD"].includes(channel.id)) throw new Error("Unsupported LRT TV channel ID");
      const url = "https://www.lrt.lt/servisai/stream_url/live/get_live_url.php?channel=" + encodeURIComponent(channel.id);
      const result = await providerJson<{ response?: { data?: { content?: unknown } } }>(url, ["lrt.lt"], fetcher);
      const stream = result.response?.data?.content;
      return { provider: "Lithuanian LRT", url: requireStreamUrl(stream, "Lithuanian LRT") };
    },
  },

  "/resources/lib/channels/ma/telemaroc:get_live_url": {
    provider: "Télé Maroc",
    async resolve(_channel, fetcher) {
      const pageUrl = "https://www.telemaroc.tv/liveTV";
      const page = await providerText(pageUrl, ["telemaroc.tv"], fetcher);
      const iframe = page.match(/<iframe[^>]+src=["']([^"']+)["']/i)?.[1];
      if (!iframe) throw new Error("Télé Maroc official live page did not expose its public player");
      const playerUrl = new URL(decodeHtmlText(iframe).replaceAll("\\\\/", "/"));
      if (playerUrl.protocol !== "https:" || playerUrl.hostname !== "player.restream.io") {
        throw new Error("Télé Maroc returned an unapproved player host");
      }
      const token = playerUrl.searchParams.get("token");
      if (!token || !/^[a-zA-Z0-9_-]{8,256}$/.test(token)) {
        throw new Error("Télé Maroc Restream player token is missing or invalid");
      }
      const data = await providerJson<{ videoUrl?: unknown }>(
        "https://player-backend.restream.io/public/videos/" + encodeURIComponent(token),
        ["player-backend.restream.io"], fetcher, { Referer: playerUrl.toString() },
      );
      return {
        provider: "Télé Maroc",
        url: requireStreamUrl(data.videoUrl, "Télé Maroc"),
        headers: { Referer: playerUrl.toString() },
      };
    },
  },
  "/resources/lib/channels/ma/medi1:get_live_url": {
    provider: "Medi1",
    async resolve(channel, fetcher) {
      const titles: Record<string, string> = {
        "MEDI1TV Maghreb": "Medi1 Maghreb",
        "MEDI1TV Arabic": "Medi1 Arabic",
        "MEDI1TV Afrique": "Medi1 Afrique",
      };
      const title = titles[channel.id];
      if (!title) throw new Error("Unsupported Medi1 TV channel ID");
      const list = await providerJson<Array<{ titre?: string; link?: string }>>(
        "https://idara.medi1tv.ma/rss/medi1tv/live.aspx",
        ["idara.medi1tv.ma"],
        fetcher,
      );
      const link = list.find(item => item.titre === title)?.link;
      if (!link) throw new Error("Medi1 did not publish the selected live service");
      const event = new URL(link);
      if (event.protocol !== "https:" || !event.hostname.endsWith("easybroadcast.io")) {
        throw new Error("Medi1 returned an unapproved public event URL");
      }
      const match = event.pathname.match(/\/events\/([\w-]+)/);
      if (!match?.[1]) throw new Error("Medi1 returned an invalid event identifier");
      const eventData = await providerJson<{ stream?: string; token_authentication?: boolean }>(
        "https://player.easybroadcast.io/api/events/" + encodeURIComponent(match[1]),
        ["easybroadcast.io"],
        fetcher,
      );
      if (!eventData.stream) throw new Error("Medi1 event did not expose a stream URL");
      let streamUrl = requireStreamUrl(eventData.stream, "Medi1");
      if (eventData.token_authentication) {
        const tokenEndpoint = new URL("https://token.easybroadcast.io/all");
        tokenEndpoint.searchParams.set("url", streamUrl);
        const token = (await providerText(tokenEndpoint.toString(), ["token.easybroadcast.io"], fetcher)).trim();
        if (!token) throw new Error("Medi1 public event did not return its stream access token");
        const parsed = new URL(streamUrl);
        const auth = new URLSearchParams(token);
        for (const [key, value] of auth) parsed.searchParams.set(key, value);
        streamUrl = requireStreamUrl(parsed.toString(), "Medi1");
      }
      return { provider: "Medi1", url: streamUrl };
    },
  },

  "/resources/lib/channels/tr/dogan:get_live_url": {
    provider: "Doğan TV",
    async resolve(channel, fetcher) {
      if (!["eurod", "kanald"].includes(channel.id)) throw new Error("Unsupported Doğan TV channel ID");
      const page = await providerText("https://www.kanald.com.tr/canli-yayin", ["kanald.com.tr"], fetcher);
      const suffix = page.match(/"contentUrl"\s*:\s*"https:[^"]*media\.duhnet\.tv([^"]+)"/i)?.[1];
      if (!suffix) throw new Error("Kanal D official live page did not expose its stream");
      let stream = "https://media.duhnet.tv" + suffix.replaceAll("\\/", "/");
      if (channel.id === "eurod") stream = stream.replace("kanalddainp", "eurodnp");
      return { provider: "Doğan TV", url: requireStreamUrl(stream, "Doğan TV") };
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
