import { handleMiruroRequest } from "./miruro";
import { handleKitsuRequest } from "./kitsu";
import { handleAnimeParadiseRequest } from "./animeparadise";

interface AssetsBinding {
  fetch(request: Request): Promise<Response>;
}

interface Env {
  ASSETS: AssetsBinding;
  APP_ENV?: string;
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
          catalogueProvider: "kitsu",
          idMappingProvider: "kitsu+arm-fallback",
          playbackProvider: "animeparadise+miruro-fallback",
          playbackIdNamespace: "kitsu-primary+anilist-compatibility-fallback",
          miruroConfigured: Boolean(env.MIRURO_API),
        },
      });
    }

    const kitsuResponse = await handleKitsuRequest(request);
    if (kitsuResponse) return kitsuResponse;

    const independentPlaybackResponse = await handleAnimeParadiseRequest(request);
    if (independentPlaybackResponse) return independentPlaybackResponse;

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
