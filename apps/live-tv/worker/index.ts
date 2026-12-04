import { channels, regions, catalogueSource, type LiveChannel } from "./catalogue";
import { getAdapter, listSupportedResolvers, resolveChannel, safeStreamUrl } from "./adapters";

interface Env {
  APP_ENV?: string;
  APP_BASE_URL?: string;
  LIVE_TV_DIAGNOSTICS_TOKEN?: string;
  LIVE_TV_PLAYBACK_SECRET?: string;
  FETCH?: typeof fetch;
}

type CheckStatus =
  | "menu"
  | "not_ported"
  | "resolve_error"
  | "http_200_manifest"
  | "http_200_non_manifest"
  | "http_403"
  | "http_error"
  | "auth_required"
  | "provider_restricted"
  | "region_restricted"
  | "network_error";

const RADIO_CHANNEL_KEYS = new Set([
  "be:mnm", "be:contact", "be:citymusic",
  "fr:franceinter", "fr:europe1", "fr:funradio", "fr:rtl", "fr:rtl2", "fr:sudradio",
  "it:rtl", "lu:radio", "lu:rtl-today-radio",
  "mk:МАКЕДОНСКО РАДИО 1", "mk:МАКЕДОНСКО РАДИО 2", "mk:МАКЕДОНСКО РАДИО 3", "mk:МАКЕДОНСКО РАДИО САТ",
  "ch:rtscouleur3",
]);
function isRadioChannel(channel: LiveChannel): boolean {
  return RADIO_CHANNEL_KEYS.has(channel.regionCode + ":" + channel.id);
}
const televisionChannels = channels.filter((channel) => !isRadioChannel(channel));

interface CheckResult {
  id: string;
  name: string;
  regionCode: string;
  region: string;
  resolver: string | null;
  adapter: string | null;
  status: CheckStatus;
  httpStatus?: number;
  contentType?: string;
  manifestType?: "hls" | "dash";
  streamHost?: string;
  mediaKind?: "audio" | "video" | "unknown";
  error?: string;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    },
  });
}

function fail(status: number, code: string, message: string): Response {
  return json({ success: false, error: { code, message } }, status);
}

function integerParam(value: string | null, fallback: number, min: number, max: number): number | null {
  if (value === null) return fallback;
  if (!/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= min && parsed <= max ? parsed : null;
}

function isAuthorized(request: Request, env: Env): boolean {
  const token = env.LIVE_TV_DIAGNOSTICS_TOKEN?.trim();
  return Boolean(token && request.headers.get("Authorization") === `Bearer ${token}`);
}

async function readPrefix(response: Response, maxBytes = 8192): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (bytes < maxBytes) {
      const part = await reader.read();
      if (part.done) break;
      const remaining = maxBytes - bytes;
      const value = part.value.subarray(0, remaining);
      chunks.push(value);
      bytes += value.length;
      if (part.value.length > remaining) break;
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
  const combined = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.length;
  }
  return new TextDecoder().decode(combined);
}

async function checkStream(
  url: string, fetcher: typeof fetch, streamHeaders: Record<string, string> = {},
  knownMediaKind?: "audio" | "video",
): Promise<{
  status: CheckStatus; httpStatus: number; contentType: string;
  manifestType?: "hls" | "dash"; streamHost: string;
  mediaKind: "audio" | "video" | "unknown"; error?: string;
}> {
  let currentUrl = safeStreamUrl(url);
  let response: Response | undefined;
  for (let hop = 0; hop <= 5; hop += 1) {
    const next = await fetcher(currentUrl, {
      method: "GET", redirect: "manual",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "application/vnd.apple.mpegurl,application/x-mpegURL,application/dash+xml,*/*",
        ...streamHeaders,
      },
      signal: AbortSignal.timeout(12_000),
    });
    if (next.status >= 300 && next.status < 400) {
      const location = next.headers.get("location");
      if (!location) throw new Error("Stream redirect did not include a Location header");
      if (hop === 5) throw new Error("Stream exceeded the maximum of five redirects");
      currentUrl = safeStreamUrl(new URL(location, currentUrl).toString());
      continue;
    }
    response = next;
    break;
  }
  if (!response) throw new Error("Stream exceeded the maximum of five redirects");
  const contentType = response.headers.get("content-type") ?? "";
  const prefix = await readPrefix(response);
  const sample = prefix.trimStart();
  const isHls = sample.startsWith("#EXTM3U") || /mpegurl/i.test(contentType);
  const isDash = /<MPD[\s>]/i.test(sample) || /dash\+xml/i.test(contentType);
  const finalUrl = response.url ? safeStreamUrl(response.url) : currentUrl;
  const streamHost = new URL(finalUrl).host;
  const mediaKind = knownMediaKind ?? (/^audio\//i.test(contentType) ? "unknown" : "video");
  if (response.status === 403) return {
    status: "http_403", httpStatus: 403, contentType, streamHost, mediaKind,
    error: "Provider refused the request; this may reflect regional, referer, account, or access policy.",
  };
  if (response.status !== 200) return { status: "http_error", httpStatus: response.status, contentType, streamHost, mediaKind };
  if (isHls) return { status: "http_200_manifest", httpStatus: 200, contentType, manifestType: "hls", streamHost, mediaKind };
  if (isDash) return { status: "http_200_manifest", httpStatus: 200, contentType, manifestType: "dash", streamHost, mediaKind };
  return { status: "http_200_non_manifest", httpStatus: 200, contentType, streamHost, mediaKind };
}


type PlaybackFormat = "hls" | "mp4";
type PlaybackTicket = {
  url: string;
  headers: Record<string, string>;
  expiresAt: number;
  regionCode: string;
  channelId: string;
};

const PLAYBACK_TTL_MS = 4 * 60 * 60 * 1000;

function encodeBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function decodeBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function playbackCryptoKey(secret: string): Promise<CryptoKey> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(secret));
  return crypto.subtle.importKey("raw", digest, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

async function sealPlaybackTicket(ticket: PlaybackTicket, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await playbackCryptoKey(secret);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(JSON.stringify(ticket)),
  );
  return encodeBase64Url(iv) + "." + encodeBase64Url(new Uint8Array(ciphertext));
}

async function openPlaybackTicket(value: string, secret: string): Promise<PlaybackTicket | null> {
  try {
    if (value.length > 16000) return null;
    const [ivValue, ciphertextValue, extra] = value.split(".");
    if (!ivValue || !ciphertextValue || extra !== undefined) return null;
    const iv = decodeBase64Url(ivValue);
    const ciphertext = decodeBase64Url(ciphertextValue);
    if (iv.length !== 12 || ciphertext.length < 17) return null;
    const key = await playbackCryptoKey(secret);
    const ivBuffer = new ArrayBuffer(iv.length);
    new Uint8Array(ivBuffer).set(iv);
    const ciphertextBuffer = new ArrayBuffer(ciphertext.length);
    new Uint8Array(ciphertextBuffer).set(ciphertext);
    const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: ivBuffer }, key, ciphertextBuffer);
    const parsed = JSON.parse(new TextDecoder().decode(plaintext)) as Partial<PlaybackTicket>;
    if (
      typeof parsed.url !== "string" ||
      typeof parsed.expiresAt !== "number" ||
      typeof parsed.regionCode !== "string" ||
      typeof parsed.channelId !== "string" ||
      !parsed.headers ||
      typeof parsed.headers !== "object" ||
      Array.isArray(parsed.headers)
    ) return null;
    return parsed as PlaybackTicket;
  } catch {
    return null;
  }
}

function playbackRequestHeaders(source: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const [name, value] of Object.entries(source)) {
    const key = name.toLowerCase();
    if (key === "referer" || key === "user-agent" || key === "accept") headers[name] = value;
  }
  return headers;
}

async function fetchPlaybackUpstream(
  sourceUrl: string,
  sourceHeaders: Record<string, string>,
  fetcher: typeof fetch,
  method: "GET" | "HEAD" = "GET",
  range?: string,
): Promise<{ response: Response; finalUrl: string }> {
  let currentUrl = safeStreamUrl(sourceUrl);
  for (let hop = 0; hop <= 5; hop += 1) {
    const headers = new Headers(sourceHeaders);
    headers.set("Accept", "application/vnd.apple.mpegurl,application/x-mpegURL,video/mp4,*/*");
    if (range) headers.set("Range", range);
    const response = await fetcher(currentUrl, { method, headers, redirect: "manual" });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error("Stream redirect did not include a Location header");
      if (hop === 5) throw new Error("Stream exceeded the maximum of five redirects");
      currentUrl = safeStreamUrl(new URL(location, currentUrl).toString());
      continue;
    }
    const finalUrl = response.url ? safeStreamUrl(response.url) : currentUrl;
    return { response, finalUrl };
  }
  throw new Error("Stream exceeded the maximum of five redirects");
}

async function classifyPlaybackStream(
  url: string,
  headers: Record<string, string>,
  fetcher: typeof fetch,
): Promise<{ url: string; format: PlaybackFormat }> {
  let probe = await fetchPlaybackUpstream(url, headers, fetcher, "GET", "bytes=0-8191");
  if (probe.response.status === 405 || probe.response.status === 416) {
    probe = await fetchPlaybackUpstream(url, headers, fetcher);
  }
  const { response, finalUrl } = probe;
  if (response.status === 401) throw new Error("PLAYBACK_AUTH_REQUIRED");
  if (response.status === 403) throw new Error("PLAYBACK_PROVIDER_RESTRICTED");
  if (response.status !== 200 && response.status !== 206) throw new Error("PLAYBACK_UPSTREAM_HTTP_" + response.status);

  const contentType = response.headers.get("content-type") ?? "";
  const prefix = (await readPrefix(response, 8192)).trimStart();
  const pathname = new URL(finalUrl).pathname.toLowerCase();
  if (/^audio\//i.test(contentType)) throw new Error("PLAYBACK_AUDIO_NOT_SUPPORTED");
  if (prefix.startsWith("#EXTM3U") || /mpegurl/i.test(contentType) || /\.m3u8?$/i.test(pathname)) {
    return { url: finalUrl, format: "hls" };
  }
  if (/<MPD[\s>]/i.test(prefix) || /dash\+xml/i.test(contentType) || /\.mpd$/i.test(pathname)) {
    throw new Error("PLAYBACK_DASH_UNSUPPORTED");
  }
  if (/^video\/(?:mp4|quicktime|x-m4v)/i.test(contentType) || /\.(?:mp4|m4v|mov)$/i.test(pathname)) {
    return { url: finalUrl, format: "mp4" };
  }
  throw new Error("PLAYBACK_FORMAT_UNSUPPORTED");
}

async function rewriteHlsManifest(
  manifest: string,
  manifestUrl: string,
  ticket: PlaybackTicket,
  secret: string,
): Promise<string> {
  const rewriteUri = async (value: string): Promise<string> => {
    if (!value || /^(?:data:|skd:|urn:)/i.test(value)) return value;
    const target = safeStreamUrl(new URL(value, manifestUrl).toString());
    const resourceTicket = await sealPlaybackTicket({ ...ticket, url: target }, secret);
    return "/api/live-tv/playback/resource/" + resourceTicket;
  };

  const lines = manifest.split(/\r?\n/);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!line.trim()) continue;
    if (!line.trimStart().startsWith("#")) {
      lines[index] = await rewriteUri(line.trim());
      continue;
    }

    const matches = [...line.matchAll(/URI=(["'])(.*?)\1/g)];
    if (!matches.length) continue;
    let rewritten = line;
    for (const match of matches) {
      const original = match[2];
      const replacement = await rewriteUri(original);
      rewritten = rewritten.replace(match[0], "URI=" + match[1] + replacement + match[1]);
    }
    lines[index] = rewritten;
  }
  return lines.join("\n");
}

function playbackErrorFromResolver(error: unknown): Response {
  const message = error instanceof Error ? error.message : "";
  if (/PLAYBACK_AUTH_REQUIRED|HTTP 401|authentication required|login required/i.test(message)) {
    return fail(403, "PLAYBACK_AUTH_REQUIRED", "This broadcaster requires an authenticated session and is not available for public playback.");
  }
  if (/PLAYBACK_PROVIDER_RESTRICTED|HTTP 403|DRM|protected stream|provider-restricted/i.test(message)) {
    return fail(403, "PLAYBACK_PROVIDER_RESTRICTED", "The broadcaster restricts this stream from this request. Kairo will not bypass that restriction.");
  }
  if (/PLAYBACK_DASH_UNSUPPORTED/i.test(message)) {
    return fail(415, "PLAYBACK_FORMAT_UNSUPPORTED", "This channel currently uses a stream format not supported by the Kairo player.");
  }
  if (/PLAYBACK_AUDIO_NOT_SUPPORTED/i.test(message)) {
    return fail(415, "PLAYBACK_AUDIO_NOT_SUPPORTED", "This is an audio-only stream and cannot be played as a television channel.");
  }
  if (/PLAYBACK_FORMAT_UNSUPPORTED/i.test(message)) {
    return fail(415, "PLAYBACK_FORMAT_UNSUPPORTED", "The broadcaster did not return a supported public video stream.");
  }
  return fail(502, "PLAYBACK_RESOLVE_FAILED", "The broadcaster stream could not be prepared. It may be offline or unavailable.");
}

async function proxyPlaybackResource(
  request: Request,
  ticket: PlaybackTicket,
  secret: string,
  fetcher: typeof fetch,
): Promise<Response> {
  if (ticket.expiresAt <= Date.now()) return fail(410, "PLAYBACK_SESSION_EXPIRED", "This playback session has expired. Start the channel again.");
  let range: string | undefined;
  const requestedRange = request.headers.get("Range");
  if (requestedRange) {
    if (!/^bytes=\d*-\d*$/.test(requestedRange) || requestedRange.length > 80) {
      return fail(416, "INVALID_RANGE", "The requested media range is invalid.");
    }
    range = requestedRange;
  }

  let upstream: { response: Response; finalUrl: string };
  try {
    upstream = await fetchPlaybackUpstream(
      ticket.url,
      playbackRequestHeaders(ticket.headers),
      fetcher,
      request.method === "HEAD" ? "HEAD" : "GET",
      range,
    );
  } catch {
    return fail(502, "PLAYBACK_UPSTREAM_FAILED", "The broadcaster stream could not be reached.");
  }

  const upstreamResponse = upstream.response;
  if (upstreamResponse.status === 401) return fail(403, "PLAYBACK_AUTH_REQUIRED", "This broadcaster requires an authenticated session.");
  if (upstreamResponse.status === 403) return fail(403, "PLAYBACK_PROVIDER_RESTRICTED", "The broadcaster restricted this stream. Kairo will not bypass that restriction.");
  if (upstreamResponse.status !== 200 && upstreamResponse.status !== 206) {
    return fail(upstreamResponse.status >= 400 ? upstreamResponse.status : 502, "PLAYBACK_UPSTREAM_HTTP_ERROR", "The broadcaster did not return playable media.");
  }

  const contentType = upstreamResponse.headers.get("content-type") ?? "application/octet-stream";
  const pathname = new URL(upstream.finalUrl).pathname.toLowerCase();
  let isManifest = /mpegurl/i.test(contentType) || /\.m3u8?$/i.test(pathname);
  if (!isManifest && request.method !== "HEAD" && upstreamResponse.body) {
    try {
      const prefix = (await readPrefix(upstreamResponse.clone(), 8192)).trimStart();
      isManifest = prefix.startsWith("#EXTM3U");
    } catch {
      isManifest = false;
    }
  }

  if (isManifest) {
    if (request.method === "HEAD") {
      return new Response(null, { status: upstreamResponse.status, headers: {
        "Content-Type": "application/vnd.apple.mpegurl",
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      } });
    }
    let manifest: string;
    try {
      manifest = await upstreamResponse.text();
      if (manifest.length > 1_000_000) return fail(502, "PLAYBACK_MANIFEST_TOO_LARGE", "The broadcaster playlist exceeds the supported size.");
      manifest = await rewriteHlsManifest(manifest, upstream.finalUrl, ticket, secret);
    } catch {
      return fail(502, "PLAYBACK_MANIFEST_INVALID", "The broadcaster playlist could not be prepared for playback.");
    }
    return new Response(manifest, { status: 200, headers: {
      "Content-Type": "application/vnd.apple.mpegurl; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    } });
  }

  const headers = new Headers();
  headers.set("Content-Type", contentType);
  for (const name of ["content-length", "content-range", "accept-ranges", "etag", "last-modified"]) {
    const value = upstreamResponse.headers.get(name);
    if (value) headers.set(name, value);
  }
  headers.set("Cache-Control", "private, max-age=30");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "no-referrer");
  return new Response(request.method === "HEAD" ? null : upstreamResponse.body, {
    status: upstreamResponse.status,
    headers,
  });
}

async function checkChannel(channel: (typeof channels)[number], fetcher: typeof fetch): Promise<CheckResult> {
  const knownMediaKind = isRadioChannel(channel) ? "audio" : undefined;
  if (knownMediaKind === "audio") {
    return {
      id: channel.id, name: channel.name, regionCode: channel.regionCode, region: channel.region,
      resolver: channel.resolver ?? null, adapter: null, status: "not_ported", mediaKind: "audio",
      error: "Radio/audio services are excluded from the television catalogue and target.",
    };
  }
  if (channel.route && !channel.resolver) {
    return { id: channel.id, name: channel.name, regionCode: channel.regionCode, region: channel.region,
      resolver: null, adapter: null, status: "menu", mediaKind: knownMediaKind ?? "unknown" };
  }
  const adapter = getAdapter(channel.resolver);
  if (!adapter) {
    return { id: channel.id, name: channel.name, regionCode: channel.regionCode, region: channel.region,
      resolver: channel.resolver ?? null, adapter: null, status: "not_ported", mediaKind: knownMediaKind ?? "unknown" };
  }
  let resolved;
  try {
    resolved = await resolveChannel(channel, fetcher);
    if (!resolved) throw new Error("Resolver did not return a stream");
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown resolver failure";
    const providerHttpStatus = message.match(/Provider returned HTTP (\d{3})/i)?.[1];
    const httpStatus = providerHttpStatus ? Number(providerHttpStatus) : undefined;
    const status: CheckStatus = httpStatus === 403
      ? "provider_restricted"
      : httpStatus !== undefined
        ? "http_error"
        : /region-restricted|not available in your region|not available in your area|pas disponible dans votre région/i.test(message)
          ? "region_restricted"
          : /(?:\/authorize\b|silent-auth|authentication required|login required|unauthorized)/i.test(message)
            ? "auth_required"
            : /(?:\bDRM\b|Widevine|protected stream|provider-restricted)/i.test(message)
              ? "provider_restricted"
              : "resolve_error";
    return { id: channel.id, name: channel.name, regionCode: channel.regionCode, region: channel.region,
      resolver: channel.resolver ?? null, adapter: adapter.provider, status, httpStatus,
      error: message.slice(0, 240), mediaKind: knownMediaKind ?? "unknown" };
  }
  try {
    const checked = await checkStream(resolved.url, fetcher, resolved.headers, knownMediaKind);
    return { id: channel.id, name: channel.name, regionCode: channel.regionCode, region: channel.region,
      resolver: channel.resolver ?? null, adapter: resolved.provider, ...checked };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown stream check failure";
    return { id: channel.id, name: channel.name, regionCode: channel.regionCode, region: channel.region,
      resolver: channel.resolver ?? null, adapter: resolved.provider, status: "network_error",
      mediaKind: knownMediaKind ?? "unknown", error: message.slice(0, 240) };
  }
}

async function mapConcurrent<T, R>(items: T[], concurrency: number, action: (item: T) => Promise<R>): Promise<R[]> {
  const output = new Array<R>(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      output[index] = await action(items[index]);
    }
  });
  await Promise.all(runners);
  return output;
}

function getStats() {
  const enabled = channels.filter((channel) => channel.enabled);
  const disabled = channels.filter((channel) => !channel.enabled);
  const direct = enabled.filter((channel) => Boolean(channel.resolver));
  const menus = enabled.filter((channel) => Boolean(channel.route) && !channel.resolver);
  const televisionEnabled = televisionChannels.filter((channel) => channel.enabled);
  const televisionDirect = televisionEnabled.filter((channel) => Boolean(channel.resolver));
  return {
    total: channels.length,
    enabled: enabled.length,
    disabled: disabled.length,
    directResolvers: direct.length,
    menuRoutes: menus.length,
    regions: regions.length,
    uniqueResolverCallbacks: new Set(channels.map((channel) => channel.resolver).filter(Boolean)).size,
    portedResolverCallbacks: listSupportedResolvers().length,
    enabledChannelsWithPortedAdapters: direct.filter((channel) => getAdapter(channel.resolver)).length,
    televisionTotal: televisionChannels.length,
    televisionEnabled: televisionEnabled.length,
    excludedRadioEntries: channels.length - televisionChannels.length,
    televisionEnabledWithPortedAdapters: televisionDirect.filter((channel) => getAdapter(channel.resolver)).length,
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const fetcher = env.FETCH ?? fetch;

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, OPTIONS", "Access-Control-Allow-Headers": "Authorization, Content-Type" } });
    }

    if (url.pathname === "/" && request.method === "GET") {
      const appBaseUrl = (env.APP_BASE_URL ?? "https://kairo.unpainllama.workers.dev").replace(/\/+$/, "");
      return Response.redirect(`${appBaseUrl}/tv`, 302);
    }

    if ((url.pathname === "/api/health" || url.pathname === "/api/live-tv/health") && request.method === "GET") {
      return json({ success: true, data: { service: "kairo-live-tv", status: "ok", environment: env.APP_ENV ?? "unknown", catalogueSource, ...getStats() } });
    }

    if (url.pathname === "/api/live-tv/regions" && request.method === "GET") {
      const data = regions.map((region) => {
        const entries = televisionChannels.filter((channel) => channel.regionCode === region.id);
        return {
          ...region,
          total: entries.length,
          enabled: entries.filter((channel) => channel.enabled).length,
          disabled: entries.filter((channel) => !channel.enabled).length,
        };
      });
      return json({ success: true, data, meta: { count: data.length } });
    }

    if (url.pathname === "/api/live-tv/channels" && request.method === "GET") {
      const region = url.searchParams.get("region")?.toLowerCase();
      const enabledFilter = url.searchParams.get("enabled") ?? "true";
      if (region && !regions.some((item) => item.id === region)) return fail(400, "INVALID_REGION", "Unknown region code.");
      if (!["true", "false", "all"].includes(enabledFilter)) return fail(400, "INVALID_ENABLED_FILTER", "enabled must be true, false, or all.");
      const limit = integerParam(url.searchParams.get("limit"), 100, 1, 500);
      const offset = integerParam(url.searchParams.get("offset"), 0, 0, 10000);
      if (limit === null || offset === null) return fail(400, "INVALID_PAGINATION", "limit or offset is outside its permitted range.");
      let items = televisionChannels.filter((channel) => (!region || channel.regionCode === region) &&
        (enabledFilter === "all" || channel.enabled === (enabledFilter === "true")));
      const total = items.length;
      items = items.slice(offset, offset + limit);
      return json({ success: true, data: items, meta: { total, limit, offset, returned: items.length } });
    }

    const channelMatch = url.pathname.match(/^\/api\/live-tv\/channels\/([a-z0-9-]+)\/([^/]+)$/i);
    if (channelMatch && request.method === "GET") {
      const [, regionCode, rawId] = channelMatch;
      let id: string;
      try { id = decodeURIComponent(rawId); } catch { return fail(400, "INVALID_CHANNEL_ID", "Channel ID is malformed."); }
      const channel = televisionChannels.find((item) => item.regionCode === regionCode.toLowerCase() && item.id === id);
      return channel ? json({ success: true, data: channel }) : fail(404, "CHANNEL_NOT_FOUND", "Channel was not found in this region.");
    }

    if (url.pathname === "/api/live-tv/adapters" && request.method === "GET") {
      const counts = new Map<string, number>();
      for (const channel of televisionChannels) if (channel.resolver) counts.set(channel.resolver, (counts.get(channel.resolver) ?? 0) + 1);
      const items = listSupportedResolvers().map((adapter) => ({ ...adapter, channelsUsingResolver: counts.get(adapter.resolver) ?? 0 }));
      const allResolvers = [...counts.entries()].map(([resolver, channelCount]) => ({
        resolver, channelCount, supported: Boolean(getAdapter(resolver)), provider: getAdapter(resolver)?.provider ?? null,
      }));
      return json({ success: true, data: { supported: items, inventory: allResolvers }, meta: { supportedCallbacks: items.length, resolverCallbacks: allResolvers.length } });
    }


    if (url.pathname === "/api/live-tv/playback/session" && request.method === "POST") {
      const secret = env.LIVE_TV_PLAYBACK_SECRET?.trim();
      if (!secret) return fail(503, "PLAYBACK_NOT_CONFIGURED", "Live TV playback has not been configured on this Worker.");
      let body: { regionCode?: unknown; channelId?: unknown };
      try {
        body = await request.json() as { regionCode?: unknown; channelId?: unknown };
      } catch {
        return fail(400, "INVALID_PLAYBACK_REQUEST", "A region code and channel ID are required.");
      }
      if (typeof body.regionCode !== "string" || typeof body.channelId !== "string" || body.regionCode.length > 8 || body.channelId.length > 120) {
        return fail(400, "INVALID_PLAYBACK_REQUEST", "A valid region code and channel ID are required.");
      }
      const regionCode = body.regionCode.toLowerCase();
      const channel = televisionChannels.find((item) =>
        item.enabled && item.regionCode === regionCode && item.id === body.channelId,
      );
      if (!channel) return fail(404, "CHANNEL_NOT_FOUND", "This enabled television channel was not found.");
      if (!channel.resolver || !getAdapter(channel.resolver)) {
        return fail(409, "CHANNEL_NOT_READY", "This channel does not have a playback adapter yet.");
      }

      try {
        const resolved = await resolveChannel(channel, fetcher);
        if (!resolved) return fail(409, "CHANNEL_NOT_READY", "This channel does not have a playback adapter yet.");
        const resolvedUrl = safeStreamUrl(resolved.url);
        const headers = playbackRequestHeaders(resolved.headers);
        const stream = await classifyPlaybackStream(resolvedUrl, headers, fetcher);
        const expiresAt = Date.now() + PLAYBACK_TTL_MS;
        const ticket: PlaybackTicket = {
          url: stream.url,
          headers,
          expiresAt,
          regionCode: channel.regionCode,
          channelId: channel.id,
        };
        const token = await sealPlaybackTicket(ticket, secret);
        return json({
          success: true,
          data: {
            url: "/api/live-tv/playback/resource/" + token,
            format: stream.format,
            expiresAt,
            channel: { regionCode: channel.regionCode, id: channel.id, name: channel.name },
          },
        });
      } catch (error) {
        return playbackErrorFromResolver(error);
      }
    }

    const playbackMatch = url.pathname.match(/^\/api\/live-tv\/playback\/resource\/([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/);
    if (playbackMatch && (request.method === "GET" || request.method === "HEAD")) {
      const secret = env.LIVE_TV_PLAYBACK_SECRET?.trim();
      if (!secret) return fail(503, "PLAYBACK_NOT_CONFIGURED", "Live TV playback is not configured.");
      const ticket = await openPlaybackTicket(playbackMatch[1], secret);
      if (!ticket) return fail(404, "PLAYBACK_RESOURCE_NOT_FOUND", "This playback resource is invalid.");
      return proxyPlaybackResource(request, ticket, secret, fetcher);
    }

    if (url.pathname === "/api/live-tv/check" && request.method === "GET") {
      if (!isAuthorized(request, env)) return fail(401, "DIAGNOSTICS_AUTH_REQUIRED", "A valid temporary diagnostics token is required.");
      const cursor = integerParam(url.searchParams.get("cursor"), 0, 0, 10000);
      const limit = integerParam(url.searchParams.get("limit"), 10, 1, 12);
      if (cursor === null || limit === null) return fail(400, "INVALID_PAGINATION", "cursor or limit is outside its permitted range.");
      const enabled = channels.filter((channel) => channel.enabled);
      const page = enabled.slice(cursor, cursor + limit);
      const items = await mapConcurrent(page, 3, (channel) => checkChannel(channel, fetcher));
      const summary = items.reduce<Record<string, number>>((result, item) => {
        result[item.status] = (result[item.status] ?? 0) + 1;
        return result;
      }, {});
      const nextCursor = cursor + items.length < enabled.length ? cursor + items.length : null;
      return json({ success: true, data: { cursor, nextCursor, totalEnabled: enabled.length, items, summary } });
    }

    return fail(404, "NOT_FOUND", "The requested Live TV Worker route does not exist.");
  },
};
