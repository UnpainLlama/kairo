import { chromium } from "playwright";

const APP_ORIGIN = (process.env.KAIRO_EMBED_ORIGIN || "https://kairo.unpainllama.workers.dev").replace(/\/+$/, "");
const CASES = [
  { title: "Naruto", malId: "20", aniListId: "20" },
  { title: "Cowboy Bebop", malId: "1", aniListId: "1" },
  { title: "Fullmetal Alchemist: Brotherhood", malId: "5114", aniListId: "5114" },
];
const LANGUAGES = ["sub", "dub"];
const PROVIDERS = ["anixo", "vidplus", "xxiku"];
const MEDIA_PATH = /\.(?:m3u8|mpd|mp4|m4v|m4s|ts|aac|mp3|vtt|srt|ass)(?:$|[?#])/i;
const MEDIA_TYPE = /mpegurl|video\/|audio\/|mp2t|octet-stream/i;

function safeUrl(value) {
  try {
    const url = new URL(value);
    const parts = url.pathname.split("/").filter(Boolean).slice(0, 4).map((part) =>
      /^\d+$/.test(part) ? "[id]" : part.length > 36 ? "[redacted]" : part
    );
    return { host: url.hostname, path: "/" + parts.join("/"), extension: (url.pathname.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase() || null };
  } catch {
    return null;
  }
}

function embedUrl(provider, anime, language) {
  if (provider === "anixo") {
    return "https://anixo.buzz/embed/ani/" + anime.aniListId + "/1?track=" + language;
  }
  if (provider === "vidplus") {
    return "https://player.vidplus.to/embed/anime/" + anime.aniListId + "/1?dub=" + (language === "dub") + "&autoplay=true";
  }
  return "https://player.xxiku.com/embed/anime/mal/" + anime.malId + "/1/" + language + "?best=1&auto=1";
}

async function inspectFrame(frame) {
  try {
    return await frame.evaluate(() => {
      const videos = [...document.querySelectorAll("video")].map((video) => ({
        readyState: video.readyState,
        networkState: video.networkState,
        paused: video.paused,
        currentTime: video.currentTime,
        duration: Number.isFinite(video.duration) ? video.duration : null,
        currentSrcHost: (() => {
          try { return video.currentSrc ? new URL(video.currentSrc).hostname : null; }
          catch { return null; }
        })(),
        error: video.error ? { code: video.error.code, message: video.error.message } : null,
      }));
      return {
        url: location.href,
        title: document.title,
        bodyText: (document.body?.innerText || "").slice(0, 180),
        videos,
      };
    });
  } catch (error) {
    return { url: frame.url(), error: String(error).slice(0, 120) };
  }
}

async function probeXxikuSources(page, anime, language) {
  const url = "https://player.xxiku.com/api/sources/anime/mal/" + anime.malId + "/1/" + language;
  try {
    return await page.evaluate(async (endpoint) => {
      try {
        const response = await fetch(endpoint, { signal: AbortSignal.timeout(9000) });
        const payload = await response.json().catch(() => null);
        const sources = Array.isArray(payload?.sources) ? payload.sources : [];
        return {
          status: response.status,
          corsReadable: true,
          ok: payload?.ok ?? null,
          sourceCount: sources.length,
          onlineCount: sources.filter((source) => source?.status === "online" || source?.online === true).length,
          firstSourceFields: sources[0] && typeof sources[0] === "object" ? Object.keys(sources[0]).slice(0, 12) : [],
          error: typeof payload?.error === "string" ? payload.error : null,
        };
      } catch (error) {
        return { corsReadable: false, error: String(error).slice(0, 180) };
      }
    }, url);
  } catch (error) {
    return { corsReadable: false, error: String(error).slice(0, 180) };
  }
}

async function runCase(browser, provider, anime, language) {
  const url = embedUrl(provider, anime, language);
  const page = await browser.newPage({
    viewport: { width: 1280, height: 800 },
    ignoreHTTPSErrors: false,
  });
  const requests = [];
  const responses = [];
  const failures = [];
  const consoleErrors = [];
  const docResponses = [];

  const relevant = (request) => {
    const value = request.url();
    return MEDIA_PATH.test(value) || request.resourceType() === "media";
  };

  page.on("request", (request) => {
    if (!relevant(request)) return;
    requests.push({ type: request.resourceType(), method: request.method(), url: safeUrl(request.url()) });
  });
  page.on("response", (response) => {
    const request = response.request();
    const headers = response.headers();
    const item = {
      type: request.resourceType(),
      url: safeUrl(response.url()),
      status: response.status(),
      contentType: headers["content-type"] || "unknown",
    };
    if (relevant(request) || MEDIA_TYPE.test(item.contentType)) responses.push(item);
    if (request.resourceType() === "document" && new URL(response.url()).hostname !== new URL(APP_ORIGIN).hostname) {
      docResponses.push({ url: safeUrl(response.url()), status: response.status(), contentType: item.contentType, xFrameOptions: headers["x-frame-options"] || null });
    }
  });
  page.on("requestfailed", (request) => {
    if (relevant(request) || new URL(request.url()).hostname.endsWith("anixo.buzz")
      || new URL(request.url()).hostname.endsWith("vidplus.to")
      || new URL(request.url()).hostname.endsWith("xxiku.com")) {
      failures.push({ type: request.resourceType(), url: safeUrl(request.url()), error: request.failure()?.errorText || "request failed" });
    }
  });
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text().slice(0, 180));
  });
  page.on("pageerror", (error) => consoleErrors.push(String(error).slice(0, 180)));

  let parentStatus = null;
  let sourcesApi = null;
  try {
    const parent = await page.goto(APP_ORIGIN + "/anime", { waitUntil: "domcontentloaded", timeout: 20000 });
    parentStatus = parent?.status() ?? null;
    if (provider === "xxiku") sourcesApi = await probeXxikuSources(page, anime, language);

    await page.evaluate(({ src, title }) => {
      const wrapper = document.createElement("div");
      wrapper.id = "provider-validation";
      wrapper.style.cssText = "position:fixed;inset:0;background:#000;z-index:2147483647";
      const frame = document.createElement("iframe");
      frame.id = "provider-frame";
      frame.title = title;
      frame.src = src;
      frame.allow = "autoplay; fullscreen; picture-in-picture; encrypted-media";
      frame.allowFullscreen = true;
      frame.style.cssText = "width:100%;height:100%;border:0";
      wrapper.appendChild(frame);
      document.body.appendChild(wrapper);
    }, { src: url, title: provider + " " + anime.title + " " + language });
  } catch (error) {
    await page.close().catch(() => {});
    return { provider, title: anime.title, language, embed: safeUrl(url), parentStatus, setupError: String(error).slice(0, 180), sourcesApi, requests, responses, failures };
  }

  await page.waitForTimeout(8500);
  let frames = page.frames().filter((frame) => frame !== page.mainFrame());
  let frameStates = [];
  for (const frame of frames) frameStates.push(await inspectFrame(frame));
  let videos = frameStates.flatMap((state) => Array.isArray(state.videos) ? state.videos : []);
  let playAttempts = [];

  // First try the native video element directly, then a center click for custom players.
  for (const frame of frames) {
    try {
      const outcome = await Promise.race([
        frame.evaluate(async () => {
          const video = document.querySelector("video");
          if (!video) return null;
          video.muted = true;
          try { await video.play(); return "video.play() resolved"; }
          catch (error) { return "video.play() rejected: " + String(error).slice(0, 100); }
        }),
        new Promise((resolve) => setTimeout(() => resolve("play attempt timed out"), 4000)),
      ]);
      if (outcome) playAttempts.push(outcome);
    } catch {}
  }

  const advancedBeforeClick = videos.some((video) => video.currentTime > 1 && !video.paused);
  if (!advancedBeforeClick) {
    try { await page.mouse.click(640, 400); } catch {}
  }
  await page.waitForTimeout(6500);
  frames = page.frames().filter((frame) => frame !== page.mainFrame());
  frameStates = [];
  for (const frame of frames) frameStates.push(await inspectFrame(frame));
  videos = frameStates.flatMap((state) => Array.isArray(state.videos) ? state.videos : []);

  const mediaResponses = responses.filter((item) =>
    item.type === "media" || MEDIA_PATH.test(item.url?.path || "") || MEDIA_TYPE.test(item.contentType || "")
  );
  const successfulMedia = mediaResponses.filter((item) => item.status >= 200 && item.status < 300);
  const playlistResponses = successfulMedia.filter((item) => /mpegurl|m3u8/i.test((item.contentType || "") + " " + (item.url?.path || "")));
  const segmentResponses = successfulMedia.filter((item) =>
    /mp2t|video\/|audio\/|\.ts|\.m4s|\.mp4/i.test((item.contentType || "") + " " + (item.url?.path || ""))
  );
  const advanced = videos.some((video) => video.currentTime > 1 && !video.paused);
  const playerFrameLoaded = frames.some((frame) => {
    try {
      const host = new URL(frame.url()).hostname;
      return host === new URL(url).hostname || host.endsWith("." + new URL(url).hostname);
    } catch { return false; }
  });

  const result = {
    provider,
    title: anime.title,
    malId: anime.malId,
    aniListId: anime.aniListId,
    language,
    embed: safeUrl(url),
    parentStatus,
    playerFrameLoaded,
    documentResponses: docResponses,
    videoElements: videos.length,
    videoStates: videos,
    playAttempts,
    playbackAdvanced: advanced,
    successfulMediaResponses: successfulMedia.length,
    playlists200: playlistResponses.length,
    mediaSegments200: segmentResponses.length,
    mediaResponses: mediaResponses.slice(0, 30),
    requests: requests.slice(0, 35),
    failures: failures.slice(0, 20),
    consoleErrors: consoleErrors.slice(0, 10),
    sourcesApi,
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
  for (const provider of PROVIDERS) {
    for (const anime of CASES) {
      for (const language of LANGUAGES) {
        const result = await runCase(browser, provider, anime, language);
        result.playbackEvidence = result.playbackAdvanced || result.mediaSegments200 > 0;
        results.push(result);
        console.log("Provider check: " + provider + " / " + anime.title + " / " + language
          + " " + JSON.stringify({
            frame: result.playerFrameLoaded,
            videoAdvanced: result.playbackAdvanced,
            playlists200: result.playlists200,
            mediaSegments200: result.mediaSegments200,
            sourcesApi: result.sourcesApi ? { corsReadable: result.sourcesApi.corsReadable, sourceCount: result.sourcesApi.sourceCount } : undefined,
          }));
      }
    }
  }
} finally {
  await browser.close();
}

const summary = {
  service: "kairo-fallback-provider-live-validation",
  checkedAt: new Date().toISOString(),
  appOrigin: APP_ORIGIN,
  cases: results.length,
  providers: PROVIDERS.map((provider) => ({
    provider,
    cases: results.filter((item) => item.provider === provider).length,
    playerFramesLoaded: results.filter((item) => item.provider === provider && item.playerFrameLoaded).length,
    videosAdvanced: results.filter((item) => item.provider === provider && item.playbackAdvanced).length,
    casesWithSuccessfulMedia: results.filter((item) => item.provider === provider && item.playbackEvidence).length,
    successfulPlaylists: results.filter((item) => item.provider === provider).reduce((sum, item) => sum + (item.playlists200 || 0), 0),
    successfulSegments: results.filter((item) => item.provider === provider).reduce((sum, item) => sum + (item.mediaSegments200 || 0), 0),
  })),
  results,
};
console.log("KAIRO_FALLBACK_VALIDATION_REPORT");
console.log(JSON.stringify(summary, null, 2));

if (!results.some((item) => item.playbackEvidence)) {
  console.error("No tested fallback provider returned verifiable media traffic or advancing video.");
  process.exitCode = 1;
}
