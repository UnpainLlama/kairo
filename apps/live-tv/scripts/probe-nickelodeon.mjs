/**
 * Verifies that the Nickelodeon France HLS source currently serves a manifest
 * and at least one media segment. This does not establish playback in a browser
 * or legal permission to redistribute the broadcast.
 */
const SOURCE_URL = "https://r.eu.cdn-redge.media/livehls/oeu/mt/live/nickelodeon/live.livx/playlist.m3u8";
const HEADERS = {
  Accept: "application/vnd.apple.mpegurl,application/x-mpegURL,*/*",
  "User-Agent": "Mozilla/5.0 (compatible; KairoLiveTVSourceProbe/1.0)",
};

async function request(url, extraHeaders = {}) {
  return fetch(url, {
    redirect: "follow",
    headers: { ...HEADERS, ...extraHeaders },
    signal: AbortSignal.timeout(15_000),
  });
}

async function readManifest(url) {
  const response = await request(url);
  if (!response.ok) {
    throw new Error(\`HLS request failed with HTTP \${response.status} at \${response.url || url}\`);
  }
  if (response.url && new URL(response.url).protocol !== "https:") {
    throw new Error("HLS playlist redirected to a non-HTTPS URL");
  }
  const body = await response.text();
  if (!body.trimStart().startsWith("#EXTM3U")) {
    throw new Error("Source did not return an HLS playlist");
  }
  return { body, url: response.url || url };
}

function firstMediaReference(body, isMaster) {
  const lines = body.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (isMaster) {
    const streamIndex = lines.findIndex((line) => line.startsWith("#EXT-X-STREAM-INF"));
    if (streamIndex < 0) throw new Error("Master playlist has no variant stream");
    return lines.slice(streamIndex + 1).find((line) => !line.startsWith("#"));
  }
  return lines.find((line) => !line.startsWith("#"));
}

let current = await readManifest(SOURCE_URL);
let segmentUrl;

for (let depth = 0; depth < 4; depth += 1) {
  const isMaster = current.body.includes("#EXT-X-STREAM-INF");
  const reference = firstMediaReference(current.body, isMaster);
  if (!reference) throw new Error("HLS playlist did not contain a media reference");
  const resolved = new URL(reference, current.url);
  if (resolved.protocol !== "https:") throw new Error("HLS media reference is not HTTPS");

  if (isMaster || /\.m3u8?(?:[?#]|$)/i.test(resolved.href)) {
    current = await readManifest(resolved.href);
    continue;
  }
  segmentUrl = resolved.href;
  break;
}

if (!segmentUrl) {
  throw new Error("Could not locate a media segment after following HLS variants");
}

const segment = await request(segmentUrl, { Range: "bytes=0-1023" });
if (segment.status !== 200 && segment.status !== 206) {
  throw new Error(\`First media segment returned HTTP \${segment.status}\`);
}
if (segment.url && new URL(segment.url).protocol !== "https:") {
  throw new Error("Media segment redirected to a non-HTTPS URL");
}
const reader = segment.body?.getReader();
if (!reader) throw new Error("Media segment response had no body");
const firstChunk = await reader.read();
await reader.cancel().catch(() => undefined);
if (firstChunk.done || !firstChunk.value?.byteLength) {
  throw new Error("Media segment response was empty");
}

console.log("Nickelodeon France source probe passed.");
console.log(\`Manifest host: \${new URL(current.url).host}\`);
console.log(\`First segment host: \${new URL(segment.url || segmentUrl).host}\`);
console.log(\`Segment bytes received: \${firstChunk.value.byteLength}\`);
