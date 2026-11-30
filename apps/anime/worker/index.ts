import { handleMiruroRequest } from "./miruro";
import { runKitsuProbe } from "./kitsu-probe";

interface AssetsBinding {
  fetch(request: Request): Promise<Response>;
}

interface Env {
  ASSETS: AssetsBinding;
  APP_ENV?: string;
  KITSU_PROBE_KEY?: string;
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
          miruroConfigured: Boolean(env.MIRURO_API),
        },
      });
    }

    if (url.pathname === "/api/_diagnostics/kitsu-live") {
      if (request.method !== "GET") {
        return jsonResponse({
          success: false,
          error: { code: "METHOD_NOT_ALLOWED", message: "Use GET for this diagnostic." },
        }, 405);
      }

      const configuredKey = env.KITSU_PROBE_KEY;
      if (!configuredKey || request.headers.get("Authorization") !== `Bearer ${configuredKey}`) {
        return jsonResponse({
          success: false,
          error: { code: "NOT_FOUND", message: "This endpoint does not exist." },
        }, 404);
      }

      return runKitsuProbe();
    }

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
