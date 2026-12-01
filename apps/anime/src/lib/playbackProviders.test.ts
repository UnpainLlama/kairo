import { describe, expect, it } from "vitest";
import {
  buildMegavidEmbedUrl,
  defaultPlaybackProvider,
  isValidMalId,
} from "./playbackProviders";

describe("Megavid playback URL", () => {
  it("builds the documented MAL Sub and Dub iframe URLs", () => {
    expect(buildMegavidEmbedUrl("20", 1, "sub")).toBe("https://megavid.buzz/mal/20/1/sub?autoplay=true");
    expect(buildMegavidEmbedUrl("5114", 12, "dub")).toBe("https://megavid.buzz/mal/5114/12/dub?autoplay=true");
  });

  it("rejects malformed IDs and invalid episode numbers", () => {
    expect(isValidMalId("20")).toBe(true);
    expect(isValidMalId("0")).toBe(false);
    expect(isValidMalId("20/../../private")).toBe(false);
    expect(isValidMalId("")).toBe(false);
    expect(buildMegavidEmbedUrl("20", 0, "sub")).toBeNull();
    expect(buildMegavidEmbedUrl("20", 1.5, "sub")).toBeNull();
    expect(buildMegavidEmbedUrl("bad", 1, "dub")).toBeNull();
  });

  it("defaults to Megavid only when AnimeSchedule supplied a usable MAL ID", () => {
    expect(defaultPlaybackProvider("20")).toBe("megavid");
    expect(defaultPlaybackProvider(undefined)).toBe("animeparadise");
    expect(defaultPlaybackProvider("0")).toBe("animeparadise");
  });
});
