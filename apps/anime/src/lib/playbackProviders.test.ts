import { describe, expect, it } from "vitest";
import {
  buildZokoAnimeEmbedUrl,
  defaultPlaybackProvider,
  isValidMalId,
} from "./playbackProviders";

describe("ZokoAnime playback URL", () => {
  it("builds MAL Sub, HSub and Dub iframe URLs", () => {
    expect(buildZokoAnimeEmbedUrl("20", 1, "sub")).toBe("https://zokoanime.video/stream/mal/20/1/sub?color=b8aaff&autoplay=true");
    expect(buildZokoAnimeEmbedUrl("5114", 12, "dub")).toBe("https://zokoanime.video/stream/mal/5114/12/dub?color=b8aaff&autoplay=true");
    expect(buildZokoAnimeEmbedUrl("5114", 2, "hsub")).toBe("https://zokoanime.video/stream/mal/5114/2/hsub?color=b8aaff&autoplay=true");
  });

  it("rejects malformed IDs and invalid episode numbers", () => {
    expect(isValidMalId("20")).toBe(true);
    expect(isValidMalId("0")).toBe(false);
    expect(isValidMalId("20/../../private")).toBe(false);
    expect(isValidMalId("")).toBe(false);
    expect(buildZokoAnimeEmbedUrl("20", 0, "sub")).toBeNull();
    expect(buildZokoAnimeEmbedUrl("20", 1.5, "sub")).toBeNull();
    expect(buildZokoAnimeEmbedUrl("bad", 1, "dub")).toBeNull();
  });

  it("defaults to ZokoAnime when a valid MAL ID is available", () => {
    expect(defaultPlaybackProvider("20")).toBe("zokoanime");
    expect(defaultPlaybackProvider(undefined)).toBe("animeparadise");
    expect(defaultPlaybackProvider("0")).toBe("animeparadise");
  });
});
