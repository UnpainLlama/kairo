import { channels, regions, catalogueSource, type LiveChannel } from "./catalogue";
import { getAdapter, listSupportedResolvers, resolveChannel, safeStreamUrl } from "./adapters";

interface Env {
  APP_ENV?: string;
  LIVE_TV_DIAGNOSTICS_TOKEN?: string;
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
      return json({ success: true, data: { service: "kairo-live-tv", api: "/api/live-tv", health: "/api/health" } });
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
