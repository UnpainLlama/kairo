import { describe, expect, it } from "vitest";
import worker from "./index";

describe("Anime Worker canonical-host redirect", () => {
  it("redirects the former standalone UI origin to the main Kairo /anime route", async () => {
    const response = await worker.fetch(
      new Request("https://anime.unpainllama.workers.dev/"),
      {} as never,
    );

    expect(response.status).toBe(308);
    expect(response.headers.get("Location")).toBe("https://kairo.unpainllama.workers.dev/anime");
  });

  it("routes the same-origin AnimeSchedule status endpoint through the Anime Worker", async () => {
    const response = await worker.fetch(
      new Request("https://kairo.unpainllama.workers.dev/api/anime/animeschedule/status"),
      {
        ANIMESCHEDULE_API_TOKEN: "test-application-token",
        ANIMESCHEDULE_CATALOGUE_ENABLED: "false",
      } as never,
    );

    expect(response.status).toBe(200);
    const payload = await response.json() as { data?: { enabled?: boolean; configured?: boolean } };
    expect(payload.data).toEqual({ enabled: false, configured: true });
  });

  it("keeps the direct Worker health endpoint available for deployment checks", async () => {
    const response = await worker.fetch(
      new Request("https://anime.unpainllama.workers.dev/api/health"),
      {} as never,
    );

    expect(response.status).toBe(200);
    const payload = await response.json() as { data?: { playbackProvider?: string } };
    expect(payload.data?.playbackProvider).toBe("animeparadise");
  });
});
