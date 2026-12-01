import { chromium } from "playwright";

const APP_ORIGIN = (process.env.KAIRO_EMBED_ORIGIN || "https://kairo.unpainllama.workers.dev").replace(/\/+$/, "");
const MEGAVID = "https://megavid.buzz";
const USER_AGENT = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const CASES = [
  { title: "Naruto", malId: "20" },
  { title: "Cowboy Bebop", malId: "1" },
  { title: "Fullmetal Alchemist: Brotherhood", malId: "5114" },
];
const LANGUAGES = ["sub", "dub"];
const MEDIA_PATTERN = /\.(?:m3u8|mp4|m4v|mpd|m4s|ts|aac|mp3|vtt|srt|ass)(?:$|[?#])/i;
const MEDIA_HEADERS = {
  "User-Agent": USER_AGENT,
  Accept: "*/*",
  Origin: MEGAVID,
};

function safeUrl(value) {
  try {
    const u = new URL(value);
    const parts = u.pathname.split("/").filter(Boolean).slice(0, 3).map((part) =>
      part.length > 48 ? "[redacted]" : part
    );
    return { host: u.hostname, path: "/" + parts.join("/"), extension: (u.pathname.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase() || null };
  } catch {
    return null;
  }
}

async function readBodyPrefix(response, maxBytes = 96 * 1024) {
  if (!response.body) return { bytes: 0, text: "" };
  const reader = response.body.getReader();
  const chunks = [];
  let bytes = 0;
  try {
    while (bytes < maxBytes) {
      const part = await reader.read();
      if (part.done) break;
      const value = part.value;
      const take = value.slice(0, maxBytes - bytes);
      chunks.push(take);
      bytes += take.length;
      if (take.length !== value.length || bytes >= maxBytes) break;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const all = new Uint8Array(bytes);
  let offset = 0;
  for (const chunk of chunks) { all.set(chunk, offset); offset += chunk.length; }
  return { bytes, text: new TextDecoder().decode(all) };
}

async function fetchProbe(url, headers = {}, timeoutMs = 10000) {
  try {
    const response = await fetch(url, {
      method: "GET",
      headers: { ...MEDIA_HEADERS, ...headers, Range: "bytes=0-65535" },
      redirect: "follow",
      signal: AbortSignal.timeout(timeoutMs),
    });
    const prefix = await readBodyPrefix(response);
    return {
      status: response.status,
      finalUrl: safeUrl(response.url),
      contentType: response.headers.get("content-type") || "unknown",
      contentLength: response.headers.get("content-length"),
      acceptRanges: response.headers.get("accept-ranges"),
      contentRange: response.headers.get("content-range"),
      bytesRead: prefix.bytes,
      prefix: prefix.text,
    };
  } catch (error) {
    return { error: String(error).slice(0, 180) };
  }
}

function collectUrls(value) {
  const media = [];
  const subtitles = [];
  const seen = new Set();
  const visit = (node, key = "") => {
    if (typeof node === "string") {
      if (!/^https:\/\//i.test(node)) return;
      let parsed;
      try { parsed = new URL(node); } catch { return; }
      const target = { url: node, key };
      const lower = (parsed.pathname + parsed.search).toLowerCase();
      if (/\.(?:vtt|srt|ass)(?:$|[?&])/i.test(lower) || /subtitle|caption|track/i.test(key)) {
        if (!seen.has(node)) { subtitles.push(target); seen.add(node); }
      } else if (MEDIA_PATTERN.test(parsed.pathname) || /^(?:file|source|src|url|stream)$/i.test(key)) {
        if (!seen.has(node)) { media.push(target); seen.add(node); }
      }
      return;
    }
    if (Array.isArray(node)) {
      for (const item of node) visit(item, key);
      return;
    }
    if (node && typeof node === "object") {
      for (const [childKey, child] of Object.entries(node)) visit(child, childKey);
    }
  };
  visit(value);
  return { media, subtitles };
}

function playlistChild(manifestText) {
  const lines = manifestText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].startsWith("#EXT-X-STREAM-INF")) {
      for (let j = i + 1; j < lines.length; j += 1) {
        if (!lines[j].startsWith("#")) return lines[j];
      }
    }
  }
  for (let i = 0; i < lines.length; i += 1) {
    if (lines[i].startsWith("#EXTINF")) {
      for (let j = i + 1; j < lines.length; j += 1) {
        if (!lines[j].startsWith("#")) return lines[j];
      }
    }
  }
  return null;
}

async function probeHls(sourceUrl, embedUrl) {
  const first = await fetchProbe(sourceUrl, {
    Referer: embedUrl,
    Origin: MEGAVID,
    Accept: "application/vnd.apple.mpegurl,application/x-mpegURL,*/*",
  });
  const text = first.prefix || "";
  const isManifest = text.trimStart().startsWith("#EXTM3U")
    || /mpegurl/i.test(first.contentType || "");
  const result = {
    request: safeUrl(sourceUrl),
    status: first.status ?? null,
    contentType: first.contentType ?? null,
    isHlsManifest: isManifest,
    bytesRead: first.bytesRead ?? 0,
    variantStatus: null,
    segmentStatus: null,
    segmentContentType: null,
    segmentBytesRead: 0,
    error: first.error ?? null,
  };
  if (!isManifest || !text.trimStart().startsWith("#EXTM3U")) return result;

  const child = playlistChild(text);
  if (!child) {
    result.playlistHasMediaOrVariant = false;
    return result;
  }
  result.playlistHasMediaOrVariant = true;
  let childUrl;
  try { childUrl = new URL(child, sourceUrl).toString(); } catch { return result; }
  const childProbe = await fetchProbe(childUrl, {
    Referer: embedUrl,
    Origin: MEGAVID,
    Accept: "application/vnd.apple.mpegurl,application/x-mpegURL,*/*",
  });
  result.variantStatus = childProbe.status ?? null;
  result.variantContentType = childProbe.contentType ?? null;
  result.variantIsHls = (childProbe.prefix || "").trimStart().startsWith("#EXTM3U");
  if (!result.variantIsHls) return result;

  const segment = playlistChild(childProbe.prefix || "");
  if (!segment) {
    result.variantHasMediaSegment = false;
    return result;
  }
  result.variantHasMediaSegment = true;
  let segmentUrl;
  try { segmentUrl = new URL(segment, childUrl).toString(); } catch { return result; }
  const segmentProbe = await fetchProbe(segmentUrl, {
    Referer: embedUrl,
    Origin: MEGAVID,
    Accept: "*/*",
  });
  result.segmentStatus = segmentProbe.status ?? null;
  result.segmentContentType = segmentProbe.contentType ?? null;
  result.segmentBytesRead = segmentProbe.bytesRead ?? 0;
  result.segmentLooksLikeMedia = Boolean(
    segmentProbe.bytesRead > 0
    && !/text\/html|application\/json/i.test(segmentProbe.contentType || "")
    && [200, 206].includes(segmentProbe.status)
  );
  return result;
}

async function probeSourceApi(sample, language) {
  const embedUrl = MEGAVID + "/mal/" + sample.malId + "/1/" + language + "?autoplay=true";
  const sourceUrl = MEGAVID + "/api/mal/" + sample.malId + "/1/" + language;
  try {
    const response = await fetch(sourceUrl, {
      method: "GET",
      headers: {
        "User-Agent": USER_AGENT,
        Accept: "application/json,text/plain,*/*",
        Origin: APP_ORIGIN,
        Referer: APP_ORIGIN + "/anime",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(12000),
    });
    const prefix = await readBodyPrefix(response, 256 * 1024);
    let payload = null;
    try { payload = JSON.parse(prefix.text); } catch {}
    const allowOrigin = response.headers.get("access-control-allow-origin");
    const result = {
      requested: safeUrl(sourceUrl),
      status: response.status,
      contentType: response.headers.get("content-type") || "unknown",
      cors: {
        allowOrigin,
        allowMethods: response.headers.get("access-control-allow-methods"),
        allowsKairoOrigin: allowOrigin === "*" || allowOrigin === APP_ORIGIN,
      },
      json: Boolean(payload && typeof payload === "object"),
      payloadKeys: payload && typeof payload === "object" ? Object.keys(payload) : [],
      media: [],
      subtitles: [],
    };
    if (!response.ok || !payload || typeof payload !== "object") {
      result.error = prefix.text.replace(/https?:\/\/\S+/g, "[url]").slice(0, 240);
      return { result, mediaChecks: [] };
    }

    const urls = collectUrls(payload);
    result.media = urls.media.map((item) => ({ key: item.key, url: safeUrl(item.url) }));
    result.subtitles = urls.subtitles.map((item) => ({ key: item.key, url: safeUrl(item.url) }));
    const mediaChecks = [];
    for (const item of urls.media.slice(0, 1)) {
      let responseProbe;
      try {
        const u = new URL(item.url);
        if (/\.m3u8(?:$|[?#])/i.test(u.href)) {
          responseProbe = await probeHls(item.url, embedUrl);
        } else {
          const probe = await fetchProbe(item.url, {
            Referer: embedUrl,
            Origin: MEGAVID,
            Accept: "*/*",
          });
          responseProbe = {
            request: safeUrl(item.url),
            status: probe.status ?? null,
            contentType: probe.contentType ?? null,
            bytesRead: probe.bytesRead ?? 0,
            rangeStatus: probe.status === 206,
            looksLikeMedia: Boolean(probe.bytesRead > 0 && [200, 206].includes(probe.status)
              && !/text\/html|application\/json/i.test(probe.contentType || "")),
            error: probe.error ?? null,
          };
        }
      } catch (error) {
        responseProbe = { error: String(error).slice(0, 160) };
      }
      mediaChecks.push(responseProbe);
    }

    const subtitleChecks = [];
    for (const item of urls.subtitles.slice(0, 1)) {
      const probe = await fetchProbe(item.url, {
        Referer: embedUrl,
        Origin: MEGAVID,
        Accept: "text/vtt,text/plain,*/*",
      });
      subtitleChecks.push({
        request: safeUrl(item.url),
        status: probe.status ?? null,
        contentType: probe.contentType ?? null,
        bytesRead: probe.bytesRead ?? 0,
        returnedText: Boolean(probe.prefix && !/^\s*</.test(probe.prefix)),
        error: probe.error ?? null,
      });
    }
    result.subtitleChecks = subtitleChecks;
    return { result, mediaChecks };
  } catch (error) {
    return {
      result: { requested: safeUrl(sourceUrl), error: String(error).slice(0, 180) },
      mediaChecks: [],
    };
  }
}

function shouldRecordRequest(request) {
  const url = request.url();
  const type = request.resourceType();
  return MEDIA_PATTERN.test(url)
    || /getSources|\/api\/mal\//i.test(url)
    || type === "media";
}

async function inspectFrame(frame) {
  try {
    return await frame.evaluate(() => {
      const videos = Array.from(document.querySelectorAll("video")).map((video) => ({
        readyState: video.readyState,
        networkState: video.networkState,
        paused: video.paused,
        currentTime: video.currentTime,
        duration: Number.isFinite(video.duration) ? video.duration : null,
        source: video.currentSrc ? (() => {
          const u = new URL(video.currentSrc);
          return { host: u.hostname, extension: (u.pathname.match(/\.([a-z0-9]+)$/i) || [])[1] || null };
        })() : null,
        error: video.error ? { code: video.error.code, message: video.error.message } : null,
      }));
      return { url: location.href, title: document.title, videos };
    });
  } catch (error) {
    return { url: frame.url(), inspectError: String(error).slice(0, 120) };
  }
}

async function probeEmbedInBrowser(browser, sample, language) {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    ignoreHTTPSErrors: false,
  });
  const embedUrl = MEGAVID + "/mal/" + sample.malId + "/1/" + language + "?autoplay=true&color=%23a78bfa";
  const requests = [];
  const responses = [];
  const failures = [];
  const consoleErrors = [];

  page.on("request", (request) => {
    if (!shouldRecordRequest(request)) return;
    requests.push({
      type: request.resourceType(),
      method: request.method(),
      url: safeUrl(request.url()),
    });
  });
  page.on("response", (response) => {
    if (!shouldRecordRequest(response.request())) return;
    responses.push({
      type: response.request().resourceType(),
      url: safeUrl(response.url()),
      status: response.status(),
      contentType: response.headers()["content-type"] || "unknown",
    });
  });
  page.on("requestfailed", (request) => {
    if (!shouldRecordRequest(request)) return;
    failures.push({
      type: request.resourceType(),
      url: safeUrl(request.url()),
      error: request.failure()?.errorText || "request failed",
    });
  });
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text().slice(0, 180));
  });
  page.on("pageerror", (error) => consoleErrors.push(String(error).slice(0, 180)));

  let parentStatus = null;
  try {
    const parent = await page.goto(APP_ORIGIN + "/anime", { waitUntil: "domcontentloaded", timeout: 20000 });
    parentStatus = parent?.status() ?? null;
    await page.evaluate(({ src, title }) => {
      const wrapper = document.createElement("div");
      wrapper.id = "megavid-test-wrapper";
      wrapper.style.cssText = "position:fixed;inset:0;background:#000;z-index:2147483647";
      const frame = document.createElement("iframe");
      frame.id = "megavid-test-frame";
      frame.title = title;
      frame.src = src;
      frame.allow = "autoplay; fullscreen; picture-in-picture; encrypted-media";
      frame.allowFullscreen = true;
      frame.style.cssText = "width:100%;height:100%;border:0";
      wrapper.appendChild(frame);
      document.body.appendChild(wrapper);
    }, { src: embedUrl, title: sample.title + " " + language });
  } catch (error) {
    await page.close().catch(() => {});
    return {
      embedUrl: safeUrl(embedUrl),
      parentStatus,
      error: String(error).slice(0, 200),
      requests,
      responses,
      failures,
    };
  }

  await page.waitForTimeout(9000);
  let frames = page.frames().filter((frame) => frame !== page.mainFrame());
  let frameStates = [];
  for (const frame of frames) frameStates.push(await inspectFrame(frame));
  let videos = frameStates.flatMap((state) => Array.isArray(state.videos) ? state.videos : []);
  let playAttempt = null;

  if (videos.length) {
    for (const frame of frames) {
      try {
        const attempt = await Promise.race([
          frame.evaluate(async () => {
            const video = document.querySelector("video");
            if (!video) return null;
            video.muted = true;
            try {
              await video.play();
              return "play() resolved";
            } catch (error) {
              return "play() rejected: " + String(error).slice(0, 120);
            }
          }),
          new Promise((resolve) => setTimeout(() => resolve("play() timed out after 5s"), 5000)),
        ]);
        if (attempt) { playAttempt = attempt; break; }
      } catch {}
    }
    await page.waitForTimeout(3500);
    frames = page.frames().filter((frame) => frame !== page.mainFrame());
    frameStates = [];
    for (const frame of frames) frameStates.push(await inspectFrame(frame));
    videos = frameStates.flatMap((state) => Array.isArray(state.videos) ? state.videos : []);
  }

  const activeVideo = videos.find((video) => video.currentTime > 0.5);
  const mediaResponses = responses.filter((item) =>
    item.type === "media" || MEDIA_PATTERN.test((item.url?.path || ""))
    || /mpegurl|video|audio|octet-stream/i.test(item.contentType || "")
  );
  const sourceEndpointResponses = responses.filter((item) => /getSources|\/api\/mal\//i.test(item.url?.path || ""));
  const result = {
    embedUrl: safeUrl(embedUrl),
    parentStatus,
    iframeLoaded: frames.some((frame) => frame.url().includes("megavid.buzz")),
    frameCount: frames.length,
    frameStates,
    playAttempt,
    playbackAdvanced: Boolean(activeVideo),
    mediaRequests: requests,
    mediaResponses,
    sourceEndpointResponses,
    failedRequests: failures,
    consoleErrors: consoleErrors.slice(0, 12),
  };
  await page.close();
  return result;
}

const browser = await chromium.launch({
  headless: true,
  args: ["--no-sandbox", "--disable-dev-shm-usage", "--autoplay-policy=no-user-gesture-required"],
});

const results = [];
try {
  for (const sample of CASES) {
    for (const language of LANGUAGES) {
      const api = await probeSourceApi(sample, language);
      const browserResult = await probeEmbedInBrowser(browser, sample, language);
      results.push({
        title: sample.title,
        malId: sample.malId,
        language,
        sourceApi: api.result,
        mediaChecks: api.mediaChecks,
        iframePlayer: browserResult,
        verified: {
          sourceApiSucceeded: api.result.status === 200 && api.result.json,
          manifestReturned: api.mediaChecks.some((item) => item.isHlsManifest && item.status === 200),
          mediaSegmentReturned: api.mediaChecks.some((item) => item.segmentLooksLikeMedia === true),
          iframeVideoElement: browserResult.frameStates?.some((state) => state.videos?.length > 0) || false,
          iframePlaybackAdvanced: browserResult.playbackAdvanced === true,
        },
      });
      const latest = results[results.length - 1];
      console.log("Megavid case complete: " + sample.title + " (" + language + ") " + JSON.stringify(latest.verified));
    }
  }
} finally {
  await browser.close();
}

const summary = {
  service: "megavid-sub-dub-live-validation",
  checkedAt: new Date().toISOString(),
  appOrigin: APP_ORIGIN,
  provider: MEGAVID,
  titles: CASES.length,
  cases: results.length,
  sourceApi200: results.filter((item) => item.verified.sourceApiSucceeded).length,
  hlsManifests200: results.filter((item) => item.verified.manifestReturned).length,
  mediaSegments200: results.filter((item) => item.verified.mediaSegmentReturned).length,
  iframeVideoElements: results.filter((item) => item.verified.iframeVideoElement).length,
  iframePlaybackAdvanced: results.filter((item) => item.verified.iframePlaybackAdvanced).length,
  results,
};
console.log(JSON.stringify(summary, null, 2));
