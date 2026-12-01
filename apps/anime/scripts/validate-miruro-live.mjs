const base = (process.env.ANIME_WORKER_BASE_URL || "https://anime.unpainllama.workers.dev").replace(/\/+$/, "");
const api = base + "/api/anime";
const ids = ["20", "1", "5114"];
const USER_AGENT = "Mozilla/5.0 (compatible; KairoMiruroLiveCheck/1.0)";

async function getJson(path, timeoutMs = 50_000) {
  const response = await fetch(api + path, {
    headers: { Accept: "application/json", "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await response.text();
  let body;
  try { body = JSON.parse(text); } catch { body = { raw: text.slice(0, 300) }; }
  return { status: response.status, body };
}

function isObject(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function urlInfo(value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? { host: url.hostname, path: url.pathname } : null;
  } catch {
    return null;
  }
}

async function probeSource(value) {
  const info = urlInfo(value);
  if (!info) return { checked: false, reason: "not-an-https-url" };
  try {
    const response = await fetch(value, {
      method: "GET",
      headers: {
        Accept: "*/*",
        Range: "bytes=0-2047",
        Referer: "https://www.miruro.to/",
        "User-Agent": USER_AGENT,
      },
      redirect: "follow",
      signal: AbortSignal.timeout(12_000),
    });
    let prefix = "";
    if (response.body) {
      const reader = response.body.getReader();
      const part = await reader.read();
      if (part.value) prefix = new TextDecoder().decode(part.value.slice(0, 128));
      await reader.cancel().catch(() => {});
    }
    const contentType = response.headers.get("content-type") || "unknown";
    return {
      checked: true,
      status: response.status,
      host: info.host,
      contentType,
      hlsManifest: prefix.trimStart().startsWith("#EXTM3U"),
      reachable: response.ok,
    };
  } catch (error) {
    return { checked: true, host: info.host, error: String(error).slice(0, 140), reachable: false };
  }
}


async function getExternalJson(url, timeoutMs = 20_000) {
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": USER_AGENT },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await response.text();
    let body;
    try { body = JSON.parse(text); } catch { body = { raw: text.slice(0, 240) }; }
    return { status: response.status, body };
  } catch (error) {
    return { status: 0, error: String(error).slice(0, 180) };
  }
}

async function probeEmbedPage(value) {
  const info = urlInfo(value);
  if (!info) return { checked: false, reason: "not-an-https-url" };
  try {
    const response = await fetch(value, {
      method: "GET",
      headers: {
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        Referer: "https://www.miruro.to/",
        "User-Agent": USER_AGENT,
      },
      redirect: "follow",
      signal: AbortSignal.timeout(15_000),
    });
    const contentType = response.headers.get("content-type") || "unknown";
    const xFrameOptions = response.headers.get("x-frame-options");
    const csp = response.headers.get("content-security-policy") || "";
    const frameAncestors = csp.match(/frame-ancestors[^;]*/i)?.[0] || null;
    if (response.body) {
      const reader = response.body.getReader();
      await reader.read();
      await reader.cancel().catch(() => {});
    }
    return {
      checked: true,
      status: response.status,
      host: urlInfo(response.url)?.host || info.host,
      contentType,
      reachable: response.ok,
      htmlDocument: contentType.includes("text/html"),
      xFrameOptions,
      frameAncestors,
    };
  } catch (error) {
    return { checked: true, host: info.host, error: String(error).slice(0, 160), reachable: false };
  }
}

async function validateDirectEmbedFallback() {
  const results = [];
  for (const language of ["sub", "dub"]) {
    const endpoint = await getExternalJson(
      `https://mirurotvapi.vercel.app/api/embed/20/1?lang=${language}`,
    );
    const data = endpoint.body?.results ?? endpoint.body?.data ?? {};
    const providers = Array.isArray(data.providers) ? data.providers.filter(isObject) : [];
    const providerChecks = await Promise.all(providers.map(async (provider) => ({
      id: String(provider.id || "unknown"),
      name: String(provider.name || provider.id || "unknown"),
      cors: provider.cors === true,
      page: await probeEmbedPage(provider.url),
    })));
    results.push({
      language,
      endpointStatus: endpoint.status,
      endpointSuccess: endpoint.body?.success === true,
      providersReturned: providers.length,
      providers: providerChecks,
      error: endpoint.body?.message || endpoint.body?.error?.message || endpoint.error || null,
    });
  }
  return results;
}

const inventory = new Map();
const titleResults = [];

const providersResponse = await getJson("/miruro/providers", 20_000);
if (providersResponse.status !== 200 || providersResponse.body?.success !== true
  || !isObject(providersResponse.body?.data?.providers)) {
  console.log(JSON.stringify({
    service: "miruro",
    providersEndpoint: { status: providersResponse.status, error: providersResponse.body?.error ?? "invalid provider envelope" },
    episodeLookups: [],
    warning: "Could not read Miruro provider configuration through the deployed Service Binding.",
  }, null, 2));
  process.exit(0);
}

const providerConfig = providersResponse.body.data.providers;
const healthResponse = await getJson("/miruro/health", 15_000);
const healthData = healthResponse.body?.data ?? {};

for (const anilistId of ids) {
  let response;
  try {
    response = await getJson("/miruro/episodes/" + anilistId, 50_000);
  } catch (error) {
    titleResults.push({ anilistId, error: String(error).slice(0, 160) });
    continue;
  }

  const providerRows = response.body?.data?.providers;
  if (response.status !== 200 || response.body?.success !== true || !isObject(providerRows)) {
    titleResults.push({
      anilistId,
      status: response.status,
      error: response.body?.error?.code || response.body?.error?.message || "No provider episode map returned",
      upstreamStatus: response.body?.error?.upstreamStatus ?? null,
      upstreamContentType: response.body?.error?.upstreamContentType ?? null,
      upstreamMessage: response.body?.error?.upstreamMessage ?? null,
    });
    continue;
  }

  let titleProviderCount = 0;
  let titleEpisodeCount = 0;
  for (const [provider, providerData] of Object.entries(providerRows)) {
    if (!isObject(providerData) || !isObject(providerData.episodes)) continue;
    for (const [category, rows] of Object.entries(providerData.episodes)) {
      if (!Array.isArray(rows) || rows.length === 0) continue;
      titleProviderCount += 1;
      titleEpisodeCount += rows.length;
      const first = rows.find((row) => isObject(row) && typeof row.id === "string");
      if (!first) continue;
      const rawId = String(first.id);
      const slug = rawId.includes("/") ? rawId.split("/").at(-1) : rawId;
      if (!slug || !/^[a-z0-9._-]{1,100}$/i.test(slug)) continue;
      const key = provider + "|" + category;
      if (!inventory.has(key)) inventory.set(key, { provider, category, anilistId, slug, episodeCount: rows.length });
    }
  }
  titleResults.push({ anilistId, status: response.status, providerTracks: titleProviderCount, episodes: titleEpisodeCount });
}

const candidates = [...inventory.values()].slice(0, 36);
const streamResults = [];
let cursor = 0;
async function worker() {
  while (cursor < candidates.length) {
    const item = candidates[cursor++];
    const query = new URLSearchParams({
      provider: item.provider,
      anilistId: item.anilistId,
      category: item.category,
      slug: item.slug,
    });
    try {
      const response = await getJson("/miruro/stream?" + query.toString(), 50_000);
      const data = response.body?.data;
      const streams = isObject(data) && Array.isArray(data.streams) ? data.streams.filter(isObject) : [];
      const best = isObject(data?.bestStream) ? data.bestStream : streams.find((stream) => typeof stream.url === "string");
      const bestUrl = typeof best?.url === "string" ? best.url : null;
      const config = providerConfig[item.provider] || {};
      let probe = { checked: false, reason: "no stream URL" };
      if (bestUrl && config.player !== "iframe") probe = await probeSource(bestUrl);
      else if (bestUrl && config.player === "iframe") probe = { checked: false, reason: "iframe source; browser embed validation required", host: urlInfo(bestUrl)?.host || null };

      streamResults.push({
        provider: item.provider,
        player: config.player || "unknown",
        category: item.category,
        anilistId: item.anilistId,
        episodeCount: item.episodeCount,
        httpStatus: response.status,
        success: response.body?.success === true,
        streamCount: streams.length,
        qualityLabels: [...new Set(streams.map((stream) => String(stream.quality || stream.label || "")).filter(Boolean))].slice(0, 8),
        streamHosts: [...new Set(streams.map((stream) => urlInfo(stream.url)?.host).filter(Boolean))],
        subtitleCount: Array.isArray(data?.subtitles) ? data.subtitles.length : 0,
        skipTimes: isObject(data?.skipTimes) && Object.values(data.skipTimes).some(Boolean),
        sourceProbe: probe,
        error: response.body?.error?.code || response.body?.error?.message || null,
      });
    } catch (error) {
      streamResults.push({
        provider: item.provider,
        category: item.category,
        anilistId: item.anilistId,
        error: String(error).slice(0, 180),
      });
    }
  }
}
await Promise.all(Array.from({ length: 3 }, () => worker()));

const directEmbedChecks = await validateDirectEmbedFallback();

const configuredProviders = Object.keys(providerConfig);
const returnedProviders = [...new Set([...inventory.values()].map((item) => item.provider))];
console.log(JSON.stringify({
  service: "miruro-live-playback-diagnostic",
  checkedAt: new Date().toISOString(),
  apiBase: base,
  miruroHealth: {
    httpStatus: healthResponse.status,
    status: healthData.status ?? null,
    version: healthData.version ?? null,
    endpoints: healthData.endpoints ?? null,
    platform: healthData.platform ?? null,
  },
  providerCatalogue: {
    declaredTotal: providersResponse.body.data.total ?? configuredProviders.length,
    providerCount: configuredProviders.length,
    players: Object.fromEntries(["native", "iframe"].map((kind) => [kind,
      configuredProviders.filter((name) => providerConfig[name]?.player === kind).length,
    ])),
    returnedWithEpisodes: returnedProviders.sort(),
    configured: configuredProviders.map((name) => ({
      name,
      visible: providerConfig[name]?.visible !== false,
      player: providerConfig[name]?.player || "unknown",
      capabilities: providerConfig[name]?.capabilities || {},
    })),
  },
  episodeLookups: titleResults,
  directEmbedFallback: directEmbedChecks,
  streamChecks: streamResults.sort((a, b) => a.provider.localeCompare(b.provider) || a.category.localeCompare(b.category)),
  totals: {
    providerTracksFound: inventory.size,
    directEmbedEndpointsWith200: directEmbedChecks.filter((item) => item.endpointStatus === 200 && item.endpointSuccess).length,
    directEmbedPagesReachable: directEmbedChecks.reduce((sum, item) => sum + item.providers.filter((provider) => provider.page?.reachable).length, 0),
    streamChecks: streamResults.length,
    streamEndpointsWith200: streamResults.filter((item) => item.httpStatus === 200 && item.success).length,
    sourceProbesReachable: streamResults.filter((item) => item.sourceProbe?.reachable).length,
    hlsManifests: streamResults.filter((item) => item.sourceProbe?.hlsManifest).length,
  },
}, null, 2));
