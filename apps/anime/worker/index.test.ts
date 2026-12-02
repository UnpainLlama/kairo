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
    const payload = await response.json() as { data?: { enabled?: boolean; configured?: boolean; tmdbConfigured?: boolean } };
    expect(payload.data).toEqual({ enabled: false, configured: true, tmdbConfigured: false, countryOfOriginProvider: "not-provided-by-animeschedule", countryOfOriginPolicy: "unknown-allowed; exclude-explicit-non-jp-and-donghua-only", latestEpisodesProvider: "animeschedule-sub-dub-timetables", heroArtworkProvider: "tmdb" });
  });

  it("keeps the direct Worker health endpoint available for deployment checks", async () => {
    const response = await worker.fetch(
      new Request("https://anime.unpainllama.workers.dev/api/health"),
      {
        ANIMESCHEDULE_API_TOKEN: "schedule-test-token",
        ANIMESCHEDULE_CATALOGUE_ENABLED: "true",
        TMDB_ACCESS_TOKEN: "tmdb-test-token",
      } as never,
    );

    expect(response.status).toBe(200);
    const payload = await response.json() as { data?: {
      catalogueProvider?: string;
      animeScheduleConfigured?: boolean;
      animeScheduleEnabled?: boolean;
      tmdbConfigured?: boolean;
      countryOfOriginProvider?: string;
      countryOfOriginPolicy?: string;
      latestEpisodesProvider?: string;
      heroArtworkProvider?: string;
      idMappingProvider?: string;
      playbackProvider?: string;
      additionalPlaybackProvider?: string;
      playbackIdNamespace?: string;
      episodeMetadataProvider?: string;
    } };
    expect(payload.data).toMatchObject({
      catalogueProvider: "animeschedule",
      animeScheduleConfigured: true,
      animeScheduleEnabled: true,
      tmdbConfigured: true,
      countryOfOriginProvider: "not-provided-by-animeschedule",
      countryOfOriginPolicy: "unknown-allowed; exclude-explicit-non-jp-and-donghua-only",
      latestEpisodesProvider: "animeschedule-sub-dub-timetables",
      heroArtworkProvider: "tmdb",
      idMappingProvider: "animeschedule-websites",
      playbackProvider: "zokoanime",
      additionalPlaybackProvider: "animeparadise",
      playbackIdNamespace: "animeschedule-mal-id",
      episodeMetadataProvider: "anizip-tenrai-animeschedule-count-fallback",
    });
    expect(JSON.stringify(payload)).not.toContain("schedule-test-token");
    expect(JSON.stringify(payload)).not.toContain("tmdb-test-token");
  });
});
