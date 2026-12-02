import { handleMiruroRequest } from "./miruro";
import { handleKitsuRequest } from "./kitsu";
import { handleAnimeParadiseRequest } from "./animeparadise";
import { handleAnimeScheduleRequest } from "./animeschedule";

interface AssetsBinding {
  fetch(request: Request): Promise<Response>;
}

interface Env {
  ASSETS: AssetsBinding;
  APP_ENV?: string;
  ANIMESCHEDULE_API_TOKEN?: string;
  ANIMESCHEDULE_CATALOGUE_ENABLED?: string;
  TMDB_ACCESS_TOKEN?: string;
  MIRURO_API?: {
    fetch(request: Request): Promise<Response>;
  };
}

function jsonResponse(body: unknown, status = 200): Response {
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

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Redirect the former standalone UI hostname to Kairo's canonical /anime route.
    // Service Binding requests use the main Kairo hostname and bypass this redirect.
    if (url.hostname === "anime.unpainllama.workers.dev" && !url.pathname.startsWith("/api/")) {
      const destination = new URL(request.url);
      destination.hostname = "kairo.unpainllama.workers.dev";
      destination.pathname = url.pathname === "/"
        ? "/anime"
        : url.pathname === "/anime" || url.pathname.startsWith("/anime/")
          ? url.pathname
          : "/anime" + url.pathname;
      return Response.redirect(destination.toString(), 308);
    }

    if (url.pathname === "/api/health") {
      if (request.method !== "GET") {
        return jsonResponse({
          success: false,
          error: { code: "METHOD_NOT_ALLOWED", message: "Use GET for the health check." },
        }, 405);
      }

      return jsonResponse({
        success: true,
        data: {
          service: "kairo-anime",
          status: "ok",
          environment: env.APP_ENV ?? "unknown",
          catalogueProvider: env.ANIMESCHEDULE_CATALOGUE_ENABLED === "true" ? "animeschedule" : "kitsu",
          animeScheduleConfigured: Boolean(env.ANIMESCHEDULE_API_TOKEN?.trim()),
          animeScheduleEnabled: env.ANIMESCHEDULE_CATALOGUE_ENABLED === "true",
          tmdbConfigured: Boolean(env.TMDB_ACCESS_TOKEN?.trim()),
          countryOfOriginProvider: "not-provided-by-animeschedule",
          countryOfOriginPolicy: "unknown-allowed; exclude-explicit-non-jp-and-donghua-only",
          latestEpisodesProvider: "animeschedule-sub-dub-timetables",
          heroArtworkProvider: "tmdb",
          idMappingProvider: "animeschedule-websites",
          playbackProvider: "zokoanime",
          additionalPlaybackProvider: "animeparadise",
          playbackIdNamespace: "animeschedule-mal-id",
          episodeMetadataProvider: "anizip-tenrai-animeschedule-count-fallback",
          legacyCatalogueProvider: "kitsu",
          legacyPlaybackProvider: "miruro",
          miruroConfigured: Boolean(env.MIRURO_API),
        },
      });
    }

    const animeScheduleResponse = await handleAnimeScheduleRequest(request, env);
    if (animeScheduleResponse) return animeScheduleResponse;

    const kitsuResponse = await handleKitsuRequest(request);
    if (kitsuResponse) return kitsuResponse;

    const providerResponse = await handleAnimeParadiseRequest(request, env);
    if (providerResponse) return providerResponse;

    const animeResponse = await handleMiruroRequest(request, env);
    if (animeResponse) return animeResponse;

    if (url.pathname.startsWith("/api/")) {
      return jsonResponse({
        success: false,
        error: { code: "API_ROUTE_NOT_FOUND", message: "This API endpoint does not exist." },
      }, 404);
    }

    return env.ASSETS.fetch(request);
  },
};
