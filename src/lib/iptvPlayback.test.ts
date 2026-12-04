import { describe, expect, it } from "vitest";
import { isHlsStreamUrl } from "./iptvPlayback";

describe("HLS stream URL detection", () => {
  it("recognises an HLS manifest with query parameters", () => {
    expect(isHlsStreamUrl("https://cdn.example/live/index.m3u8?token=abc")).toBe(true);
  });

  it("recognises an uppercase HLS extension", () => {
    expect(isHlsStreamUrl("https://cdn.example/LIVE.M3U8")).toBe(true);
  });

  it("does not treat an unrelated query string as an HLS manifest", () => {
    expect(isHlsStreamUrl("https://cdn.example/live?format=m3u8")).toBe(false);
  });

  it("leaves non-HLS streams on native video playback", () => {
    expect(isHlsStreamUrl("https://cdn.example/live/video.mp4")).toBe(false);
  });
});
