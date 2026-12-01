import { chromium } from "playwright";

const ORIGIN = "https://kairo.unpainllama.workers.dev";
const CASES = [
  { title: "Naruto", malId: "20", aniListId: "20" },
  { title: "Cowboy Bebop", malId: "1", aniListId: "1" },
  { title: "Fullmetal Alchemist: Brotherhood", malId: "5114", aniListId: "5114" },
];
const LANGUAGES = ["sub", "dub"];
const PROVIDERS = ["anixo", "vidplus", "xxiku"];
const MEDIA = /\.(?:m3u8|mpd|mp4|m4v|m4s|ts|aac|mp3|vtt|srt|ass)(?:$|[?#])/i;
const TYPES = /mpegurl|video\/|audio\/|mp2t|octet-stream/i;

function getUrl(provider, anime, language) {
  if (provider === "anixo") {
    return "https://anixo.buzz/embed/mal/" + anime.malId + "/1?track=" + language;
  }
  if (provider === "vidplus") {
    return "https://player.vidplus.to/embed/anime/" + anime.aniListId + "/1?dub=" + (language === "dub") + "&autoplay=true";
  }
  return "https://player.xxiku.com/embed/anime/mal/" + anime.malId + "/1/" + language + "?best=1&auto=1";
}
function safeUrl(value) {
  try {
    const u = new URL(value);
    return { host: u.hostname, path: u.pathname.split("/").map((p) => /^\d+$/.test(p) ? "[id]" : p.length > 40 ? "[redacted]" : p).join("/") };
  } catch { return null; }
}
async function inspect(frame) {
  try {
    return await frame.evaluate(() => ({
      title: document.title,
      url: location.href,
      bodyText: (document.body?.innerText || "").slice(0, 160),
      videos: [...document.querySelectorAll("video")].map((v) => ({
        readyState: v.readyState,
        paused: v.paused,
        currentTime: v.currentTime,
        duration: Number.isFinite(v.duration) ? v.duration : null,
        error: v.error ? { code: v.error.code, message: v.error.message } : null,
      })),
    }));
  } catch (e) { return { url: frame.url(), error: String(e).slice(0, 160) }; }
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
        const target = getUrl(provider, anime, language);
        const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
        const mediaRequests = [];
        const mediaResponses = [];
        const failed = [];
        const errors = [];
        page.on("request", (req) => {
          if (MEDIA.test(req.url()) || req.resourceType() === "media") {
            mediaRequests.push({ type: req.resourceType(), url: safeUrl(req.url()) });
          }
        });
        page.on("response", (res) => {
          const req = res.request();
          const type = res.headers()["content-type"] || "";
          if (MEDIA.test(res.url()) || req.resourceType() === "media" || TYPES.test(type)) {
            mediaResponses.push({ type: req.resourceType(), url: safeUrl(res.url()), status: res.status(), contentType: type });
          }
        });
        page.on("requestfailed", (req) => {
          const host = (() => { try { return new URL(req.url()).hostname; } catch { return ""; } })();
          if (host && (host.includes("anixo.buzz") || host.includes("vidplus.to") || host.includes("xxiku.com"))) {
            failed.push({ type: req.resourceType(), url: safeUrl(req.url()), error: req.failure()?.errorText || "failed" });
          }
        });
        page.on("console", (msg) => {
          if (msg.type() === "error") errors.push(msg.text().slice(0, 160));
        });

        let responseStatus = null;
        let headers = {};
        let navigationError = null;
        try {
          const response = await page.goto(target, { waitUntil: "domcontentloaded", timeout: 15000 });
          responseStatus = response?.status() ?? null;
          headers = response ? {
            xFrameOptions: response.headers()["x-frame-options"] || null,
            contentType: response.headers()["content-type"] || null,
          } : {};
        } catch (e) { navigationError = String(e).slice(0, 180); }

        if (responseStatus && responseStatus < 400) {
          await page.waitForTimeout(6500);
          for (const frame of page.frames()) {
            try {
              await frame.evaluate(async () => {
                const v = document.querySelector("video");
                if (v) { v.muted = true; await v.play().catch(() => {}); }
              });
            } catch {}
          }
          await page.waitForTimeout(4000);
        } else {
          await page.waitForTimeout(1000);
        }

        const frameStates = [];
        for (const frame of page.frames()) frameStates.push(await inspect(frame));
        const videos = frameStates.flatMap((f) => Array.isArray(f.videos) ? f.videos : []);
        const advanced = videos.some((v) => v.currentTime > 1 && !v.paused);
        const media200 = mediaResponses.filter((r) => r.status >= 200 && r.status < 300);
        const playlist200 = media200.filter((r) => /mpegurl|m3u8/i.test((r.contentType || "") + " " + (r.url?.path || ""))).length;
        const segments200 = media200.filter((r) => /mp2t|video\/|audio\/|\.ts|\.m4s|\.mp4/i.test((r.contentType || "") + " " + (r.url?.path || ""))).length;
        results.push({
          provider, title: anime.title, language,
          target: safeUrl(target),
          topLevelStatus: responseStatus,
          headers, navigationError,
          pageLoaded: responseStatus !== null && responseStatus < 400,
          videoCount: videos.length, videos, advanced,
          mediaRequests: mediaRequests.length, successfulMedia: media200.length,
          playlist200, segments200,
          frames: frameStates.map((f) => ({ title: f.title, url: safeUrl(f.url), videoCount: f.videos?.length || 0, error: f.error })),
          failures: failed.slice(0, 8),
          consoleErrors: errors.slice(0, 6),
        });
        console.log("Standalone provider check: " + provider + " / " + anime.title + " / " + language + " " + JSON.stringify({
          status: responseStatus, pageLoaded: responseStatus !== null && responseStatus < 400,
          advanced, playlist200, segments200,
        }));
        await page.close();
      }
    }
  }
} finally {
  await browser.close();
}
const summary = {
  service: "kairo-fallback-standalone-page-validation",
  checkedAt: new Date().toISOString(),
  cases: results.length,
  providers: PROVIDERS.map((provider) => ({
    provider,
    cases: results.filter((r) => r.provider === provider).length,
    pagesLoaded: results.filter((r) => r.provider === provider && r.pageLoaded).length,
    videoAdvanced: results.filter((r) => r.provider === provider && r.advanced).length,
    mediaCases: results.filter((r) => r.provider === provider && (r.successfulMedia > 0 || r.advanced)).length,
    successfulPlaylists: results.filter((r) => r.provider === provider).reduce((n, r) => n + r.playlist200, 0),
    successfulSegments: results.filter((r) => r.provider === provider).reduce((n, r) => n + r.segments200, 0),
  })),
  results,
};
console.log("KAIRO_STANDALONE_PROVIDER_REPORT");
console.log(JSON.stringify(summary, null, 2));
