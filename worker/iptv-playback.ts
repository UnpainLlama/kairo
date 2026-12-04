export interface IptvPlaybackBindings {
  IPTV_PLAYBACK_SECRET?: string;
}

type PlaybackFormat = "hls" | "mp4";
type PlaybackTicket = {
  url: string;
  expiresAt: number;
};

class PlaybackFault extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly details?: Record<string, string>,
  ) {
    super(message);
    this.name = "PlaybackFault";
  }
}

const PLAYBACK_TTL_MS = 4 * 60 * 60 * 1000;
const PLAYBACK_PROBE_BYTES = "bytes=0-4095";
const MAX_PLAYLIST_BYTES = 2 * 1024 * 1024;

function responseJson(
  requestId: string,
  status: number,
  payload: Record<string, unknown>,
): Response {
  return new Response(JSON.stringify({
    ...payload,
    meta: { requestId },
  }), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...(requestId ? { "X-Request-Id": requestId } : {}),
    },
  });
}

function failure(
  requestId: string,
  status: number,
  code: string,
  message: string,
  details?: Record<string, string>,
): Response {
  return responseJson(requestId, status, {
    success: false,
    error: { code, message, ...(details ? { details } : {}) },
  });
}

function isPrivateOrReservedIpv4(host: string): boolean {
  const match = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!match) return false;
  const [a, b, c, d] = match.slice(1).map(Number);
  if ([a, b, c, d].some((part) => part < 0 || part > 255)) return true;
  return (
    a === 0 || a === 10 || a === 127 || a >= 224 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && (b === 0 || b === 168)) ||
    (a === 192 && b === 88 && c === 99) ||
    (a === 198 && (b === 18 || b === 19)) ||
    (a === 198 && b === 51 && c === 100) ||
    (a === 203 && b === 0 && c === 113)
  );
}

function isNonPublicIpv6(host: string): boolean {
  if (!host.startsWith("[") || !host.endsWith("]")) return false;
  const address = host.slice(1, -1).toLowerCase();
  if (!address || address === "::" || address === "::1" || address.startsWith("::")) return true;
  if (/^(?:fc|fd|fe[89ab]|ff)/.test(address) || address.startsWith("2001:db8:")) return true;
  const firstHextet = Number.parseInt(address.split(":")[0], 16);
  return !Number.isInteger(firstHextet) || firstHextet < 0x2000 || firstHextet > 0x3fff;
}

function validateStreamUrl(value: string): string {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new PlaybackFault("The imported stream URL is invalid.", 400, "IPTV_STREAM_URL_INVALID");
  }

  const host = parsed.hostname.toLowerCase();
  if (
    (parsed.protocol !== "https:" && parsed.protocol !== "http:") ||
    parsed.username ||
    parsed.password ||
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal") ||
    isPrivateOrReservedIpv4(host) ||
    isNonPublicIpv6(host)
  ) {
    throw new PlaybackFault(
      "The stream URL must use HTTP or HTTPS and a public host. Local/private addresses and URL-embedded credentials are not supported.",
      400,
      "IPTV_STREAM_URL_UNSAFE",
    );
  }

  parsed.hash = "";
  return parsed.toString();
}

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

async function sealTicket(ticket: PlaybackTicket, secret: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await playbackCryptoKey(secret);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(JSON.stringify(ticket)),
  );
  return encodeBase64Url(iv) + "." + encodeBase64Url(new Uint8Array(ciphertext));
}

async function openTicket(value: string, secret: string): Promise<PlaybackTicket | null> {
  try {
    if (value.length > 12000) return null;
    const [ivValue, ciphertextValue, extra] = value.split(".");
    if (!ivValue || !ciphertextValue || extra !== undefined) return null;
    const iv = decodeBase64Url(ivValue);
    const ciphertext = decodeBase64Url(ciphertextValue);
    if (iv.length !== 12 || ciphertext.length < 17) return null;

    const key = await playbackCryptoKey(secret);
    const ivBuffer = new ArrayBuffer(iv.length);
    new Uint8Array(ivBuffer).set(iv);
    const cipherBuffer = new ArrayBuffer(ciphertext.length);
    new Uint8Array(cipherBuffer).set(ciphertext);
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: ivBuffer },
      key,
      cipherBuffer,
    );
    const parsed = JSON.parse(new TextDecoder().decode(plaintext)) as Partial<PlaybackTicket>;
    if (
      typeof parsed.url !== "string" ||
      typeof parsed.expiresAt !== "number"
    ) return null;

    const url = validateStreamUrl(parsed.url);
    return { url, expiresAt: parsed.expiresAt };
  } catch {
    return null;
  }
}

async function fetchUpstream(
  sourceUrl: string,
  method: "GET" | "HEAD",
  range?: string,
): Promise<{ response: Response; finalUrl: string }> {
  let currentUrl = validateStreamUrl(sourceUrl);
  for (let hop = 0; hop <= 5; hop += 1) {
    const headers = new Headers({
      Accept: "application/vnd.apple.mpegurl, application/x-mpegURL, video/mp4, */*",
      "User-Agent": "Kairo-IPTV-Player/1.0",
    });
    if (range) headers.set("Range", range);

    const response = await fetch(currentUrl, {
      method,
      headers,
      redirect: "manual",
      signal: AbortSignal.timeout(20_000),
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new PlaybackFault("The stream returned an incomplete redirect.", 502, "IPTV_STREAM_REDIRECT_INVALID");
      if (hop === 5) throw new PlaybackFault("The stream redirected too many times.", 502, "IPTV_STREAM_REDIRECT_LIMIT");
      currentUrl = validateStreamUrl(new URL(location, currentUrl).toString());
      continue;
    }

    const finalUrl = response.url
      ? validateStreamUrl(response.url)
      : currentUrl;
    return { response, finalUrl };
  }
  throw new PlaybackFault("The stream redirected too many times.", 502, "IPTV_STREAM_REDIRECT_LIMIT");
}


function providerRejectionDetails(response: Response, url: string, attempt: string): Record<string, string> {
  const details: Record<string, string> = {
    upstreamStatus: String(response.status),
    upstreamHost: new URL(url).host,
    attempt,
  };
  const safeHeaders: Array<[string, string]> = [
    ["content-type", "upstreamContentType"],
    ["server", "upstreamServer"],
    ["cf-ray", "upstreamCfRay"],
    ["www-authenticate", "upstreamAuthChallenge"],
    ["retry-after", "upstreamRetryAfter"],
    ["via", "upstreamVia"],
    ["x-request-id", "upstreamRequestId"],
    ["x-correlation-id", "upstreamCorrelationId"],
  ];
  for (const [header, key] of safeHeaders) {
    const value = response.headers.get(header);
    if (value) details[key] = value.slice(0, 200);
  }
  return details;
}

function providerRejected(
  response: Response,
  url: string,
  attempt: string,
): PlaybackFault {
  return new PlaybackFault(
    attempt === "normal_get_after_range_403"
      ? "The broadcaster returned HTTP 403 to both the ranged probe and a normal GET. It may require provider-specific access headers or block requests from Cloudflare."
      : "The broadcaster blocked this media request (HTTP 403). Check the upstream diagnostic details.",
    403,
    "IPTV_PROVIDER_RESTRICTED",
    providerRejectionDetails(response, url, attempt),
  );
}

async function readPrefix(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const part = await reader.read();
      if (part.done) break;
      const remaining = maxBytes - total;
      const chunk = part.value.byteLength > remaining ? part.value.slice(0, remaining) : part.value;
      chunks.push(chunk);
      total += chunk.byteLength;
      if (chunk.byteLength !== part.value.byteLength) break;
    }
    await reader.cancel().catch(() => undefined);
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

async function readTextLimited(response: Response): Promise<string> {
  const declaredLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_PLAYLIST_BYTES) {
    throw new PlaybackFault("The HLS manifest is too large to process.", 413, "IPTV_MANIFEST_TOO_LARGE");
  }
  if (!response.body) throw new PlaybackFault("The broadcaster returned an empty HLS manifest.", 502, "IPTV_MANIFEST_EMPTY");

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      total += part.value.byteLength;
      if (total > MAX_PLAYLIST_BYTES) {
        await reader.cancel().catch(() => undefined);
        throw new PlaybackFault("The HLS manifest is too large to process.", 413, "IPTV_MANIFEST_TOO_LARGE");
      }
      chunks.push(part.value);
    }
  } finally {
    reader.releaseLock();
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const text = new TextDecoder().decode(bytes).replace(/^\uFEFF/, "");
  if (!text.trimStart().startsWith("#EXTM3U")) {
    throw new PlaybackFault("The broadcaster did not return a valid HLS manifest.", 415, "IPTV_MANIFEST_INVALID");
  }
  return text;
}

function streamFormat(url: string, response: Response, prefix: string): PlaybackFormat {
  const contentType = response.headers.get("content-type") ?? "";
  const pathname = new URL(url).pathname.toLowerCase();
  if (contentType.startsWith("audio/")) {
    throw new PlaybackFault("This channel is an audio-only stream.", 415, "IPTV_AUDIO_NOT_SUPPORTED");
  }
  if (prefix.trimStart().startsWith("#EXTM3U") || /mpegurl/i.test(contentType) || /\.m3u8?$/i.test(pathname)) {
    if (!prefix.trimStart().startsWith("#EXTM3U") && !/mpegurl/i.test(contentType) && !/\.m3u8?$/i.test(pathname)) {
      throw new PlaybackFault("The broadcaster did not return a valid HLS manifest.", 415, "IPTV_MANIFEST_INVALID");
    }
    return "hls";
  }
  if (/^video\/(?:mp4|quicktime|x-m4v)/i.test(contentType) || /\.(?:mp4|m4v|mov)$/i.test(pathname)) {
    return "mp4";
  }
  throw new PlaybackFault("This browser player supports HLS and MP4 streams only.", 415, "IPTV_FORMAT_UNSUPPORTED");
}

async function prepareStream(url: string): Promise<{ url: string; format: PlaybackFormat }> {
  let probe = await fetchUpstream(url, "GET", PLAYBACK_PROBE_BYTES);
  if (probe.response.status === 405 || probe.response.status === 416 || probe.response.status === 403) {
    const retryAfterRangeRejection = probe.response.status === 403;
    await probe.response.body?.cancel().catch(() => undefined);
    probe = await fetchUpstream(url, "GET");
    if (retryAfterRangeRejection && probe.response.status === 403) {
      throw providerRejected(probe.response, probe.finalUrl, "normal_get_after_range_403");
    }
  }
  const { response, finalUrl } = probe;

  if (response.status === 401) throw new PlaybackFault("The broadcaster requires authentication.", 403, "IPTV_AUTH_REQUIRED");
  if (response.status === 403) throw providerRejected(response, finalUrl, "initial_probe");
  if (response.status !== 200 && response.status !== 206) {
    throw new PlaybackFault("The broadcaster returned HTTP " + response.status + ".", 502, "IPTV_UPSTREAM_HTTP_ERROR");
  }

  const prefix = await readPrefix(response, 4096);
  return { url: finalUrl, format: streamFormat(finalUrl, response, prefix) };
}

async function rewriteManifest(
  manifest: string,
  manifestUrl: string,
  ticket: PlaybackTicket,
  secret: string,
): Promise<string> {
  const rewriteUri = async (value: string): Promise<string> => {
    if (!value || /^(?:data:|skd:|urn:)/i.test(value)) return value;
    const target = validateStreamUrl(new URL(value, manifestUrl).toString());
    const nestedTicket = await sealTicket({ ...ticket, url: target }, secret);
    return "/api/v1/iptv/playback/resource/" + nestedTicket;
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
      const replacement = await rewriteUri(match[2]);
      rewritten = rewritten.replace(match[0], "URI=" + match[1] + replacement + match[1]);
    }
    lines[index] = rewritten;
  }
  return lines.join("\n");
}

function sessionError(error: unknown): { status: number; code: string; message: string; details?: Record<string, string> } {
  if (error instanceof PlaybackFault) {
    return {
      status: error.status,
      code: error.code,
      message: error.message,
      ...(error.details ? { details: error.details } : {}),
    };
  }
  return {
    status: 502,
    code: "IPTV_PLAYBACK_PREPARE_FAILED",
    message: "The broadcaster stream could not be prepared. It may be offline or unavailable.",
  };
}

export async function handleIptvPlaybackRequest(
  request: Request,
  bindings: IptvPlaybackBindings,
  requestId = "",
): Promise<Response | null> {
  const url = new URL(request.url);
  const isSession = url.pathname === "/api/v1/iptv/playback/session";
  const resourceMatch = url.pathname.match(/^\/api\/v1\/iptv\/playback\/resource\/([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/);
  if (!isSession && !resourceMatch) return null;

  if (isSession) {
    if (request.method !== "POST") return failure(requestId, 405, "METHOD_NOT_ALLOWED", "Playback sessions only accept POST requests.");
    if (Number(request.headers.get("content-length")) > 4096) {
      return failure(requestId, 413, "IPTV_INVALID_REQUEST", "The playback request is too large.");
    }
    const origin = request.headers.get("Origin");
    if (origin && origin !== url.origin) {
      return failure(requestId, 403, "ORIGIN_FORBIDDEN", "This playback request origin is not allowed.");
    }

    const secret = bindings.IPTV_PLAYBACK_SECRET?.trim();
    if (!secret || secret.length < 32) {
      return failure(requestId, 503, "IPTV_PLAYBACK_NOT_CONFIGURED", "Secure IPTV playback is not configured on this Worker.");
    }
    let body: { url?: unknown };
    try {
      body = await request.json() as { url?: unknown };
    } catch {
      return failure(requestId, 400, "IPTV_INVALID_REQUEST", "Send an imported channel stream URL.");
    }
    if (typeof body.url !== "string" || body.url.length > 4096) {
      return failure(requestId, 400, "IPTV_INVALID_REQUEST", "Send a valid imported channel stream URL.");
    }

    try {
      const sourceUrl = validateStreamUrl(body.url);
      const stream = await prepareStream(sourceUrl);
      const expiresAt = Date.now() + PLAYBACK_TTL_MS;
      const token = await sealTicket({ url: stream.url, expiresAt }, secret);
      return responseJson(requestId, 200, {
        success: true,
        data: {
          url: "/api/v1/iptv/playback/resource/" + token,
          format: stream.format,
          expiresAt,
        },
      });
    } catch (error) {
      const mapped = sessionError(error);
      return failure(requestId, mapped.status, mapped.code, mapped.message, mapped.details);
    }
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    return failure(requestId, 405, "METHOD_NOT_ALLOWED", "Playback resources only accept GET or HEAD requests.");
  }

  const secret = bindings.IPTV_PLAYBACK_SECRET?.trim();
  if (!secret || secret.length < 32) {
    return failure(requestId, 503, "IPTV_PLAYBACK_NOT_CONFIGURED", "Secure IPTV playback is not configured on this Worker.");
  }
  const ticket = await openTicket(resourceMatch![1], secret);
  if (!ticket) {
    return failure(requestId, 404, "IPTV_PLAYBACK_RESOURCE_NOT_FOUND", "This playback resource is invalid or expired.");
  }
  if (ticket.expiresAt <= Date.now()) {
    return failure(requestId, 410, "IPTV_PLAYBACK_SESSION_EXPIRED", "This playback session has expired. Reopen the channel.");
  }

  const requestedRange = request.headers.get("Range");
  if (requestedRange && (!/^bytes=\d*-\d*$/.test(requestedRange) || requestedRange.length > 80)) {
    return failure(requestId, 416, "IPTV_INVALID_RANGE", "The requested media range is invalid.");
  }

  try {
    const upstream = await fetchUpstream(ticket.url, request.method as "GET" | "HEAD", requestedRange ?? undefined);
    const { response, finalUrl } = upstream;
    if (response.status === 401) return failure(requestId, 403, "IPTV_AUTH_REQUIRED", "The broadcaster requires authentication.");
    if (response.status === 403) {
      const fault = providerRejected(response, finalUrl, "playback_resource");
      return failure(requestId, fault.status, fault.code, fault.message, fault.details);
    }
    if (response.status !== 200 && response.status !== 206) {
      return failure(requestId, 502, "IPTV_UPSTREAM_HTTP_ERROR", "The broadcaster did not return playable media.");
    }

    const contentType = response.headers.get("content-type") ?? "application/octet-stream";
    const pathname = new URL(finalUrl).pathname.toLowerCase();
    const isManifest = /mpegurl/i.test(contentType) || /\.m3u8?$/i.test(pathname);
    if (isManifest) {
      if (request.method === "HEAD") {
        return new Response(null, {
          status: response.status,
          headers: {
            "Content-Type": "application/vnd.apple.mpegurl",
            "Cache-Control": "no-store",
            ...(requestId ? { "X-Request-Id": requestId } : {}),
          },
        });
      }
      const manifest = await readTextLimited(response);
      const rewritten = await rewriteManifest(manifest, finalUrl, ticket, secret);
      return new Response(rewritten, {
        status: 200,
        headers: {
          "Content-Type": "application/vnd.apple.mpegurl; charset=utf-8",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
          ...(requestId ? { "X-Request-Id": requestId } : {}),
        },
      });
    }

    const headers = new Headers({
      "Content-Type": contentType,
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    for (const name of ["content-length", "content-range", "accept-ranges"]) {
      const value = response.headers.get(name);
      if (value) headers.set(name, value);
    }
    if (requestId) headers.set("X-Request-Id", requestId);
    return new Response(request.method === "HEAD" ? null : response.body, {
      status: response.status,
      headers,
    });
  } catch (error) {
    const mapped = sessionError(error);
    return failure(requestId, mapped.status, mapped.code, mapped.message, mapped.details);
  }
}
