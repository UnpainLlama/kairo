import { describe, expect, it } from "vitest";
import {
  ANIME_ACCENTS,
  ANIME_THEMES,
  DEFAULT_ANIME_PREFERENCES,
  resolveAnimeAccent,
  resolveAnimeTheme,
  sanitizeAnimePreferences,
} from "./preferences";

describe("CloudStream-compatible Anime appearance preferences", () => {
  it("exposes all nine CloudStream theme choices", () => {
    expect(Object.keys(ANIME_THEMES)).toEqual([
      "dark", "gray", "amoled", "flashbang", "system", "material-you",
      "dracula", "lavender-dreams", "silent-blue",
    ]);
  });

  it("keeps the original palette values for the named themes", () => {
    expect(ANIME_THEMES.gray).toMatchObject({
      background: "#111111",
      surfaceVariant: "#2B2C30",
      surface: "#1C1C20",
      item: "#161616",
      text: "#E9EAEE",
    });
    expect(ANIME_THEMES.dark.surfaceVariant).toBe("#121212");
    expect(ANIME_THEMES.amoled.surfaceVariant).toBe("#000000");
    expect(ANIME_THEMES.flashbang).toMatchObject({
      background: "#FFFFFF",
      surfaceVariant: "#F1F1F1",
      text: "#202125",
      isLight: true,
    });
    expect(ANIME_THEMES.dracula.background).toBe("#282A36");
    expect(ANIME_THEMES["lavender-dreams"].background).toBe("#FDF0FB");
    expect(ANIME_THEMES["silent-blue"].background).toBe("#151A30");
  });

  it("exposes all twenty fixed accents and both Material You options", () => {
    expect(Object.keys(ANIME_ACCENTS)).toHaveLength(22);
    expect(ANIME_ACCENTS.normal.value).toBe("#3D50FA");
    expect(ANIME_ACCENTS.blue).toMatchObject({ label: "Cool", value: "#5664B7" });
    expect(ANIME_ACCENTS.purple).toMatchObject({ label: "Burple", value: "#6200EA" });
    expect(ANIME_ACCENTS.red).toMatchObject({ label: "Fire", value: "#D50000" });
    expect(ANIME_ACCENTS["green-apple"]).toMatchObject({ label: "Apple", value: "#48E484" });
    expect(ANIME_ACCENTS["material-you"].dynamic).toBe("primary");
    expect(ANIME_ACCENTS["material-you-secondary"].dynamic).toBe("secondary");
  });

  it("resolves System to the light or dark palette based on the device preference", () => {
    expect(resolveAnimeTheme("system", false)).toBe("gray");
    expect(resolveAnimeTheme("system", true)).toBe("flashbang");
    expect(resolveAnimeTheme("material-you", true)).toBe("gray");
    expect(resolveAnimeTheme("dracula", true)).toBe("dracula");
  });

  it("calculates readable text contrast for fixed accent colours", () => {
    expect(resolveAnimeAccent("white").contrast).toBe("#171717");
    expect(resolveAnimeAccent("normal").contrast).toBe("#FFFFFF");
  });

  it("migrates preferences from the previous five-accent setting without losing other choices", () => {
    expect(sanitizeAnimePreferences({
      defaultAudioLanguage: "dub",
      defaultPlaybackProvider: "animeparadise",
      latestEpisodesAirType: "dub",
      scheduleTimeZone: "Africa/Kigali",
      accentColor: "teal",
    })).toMatchObject({
      defaultAudioLanguage: "dub",
      defaultPlaybackProvider: "animeparadise",
      latestEpisodesAirType: "dub",
      scheduleTimeZone: "Africa/Kigali",
      theme: "dark",
      accentColor: "green",
    });
    expect(sanitizeAnimePreferences({ accentColor: "rose" }).accentColor).toBe("party");
    expect(sanitizeAnimePreferences({ accentColor: "amber" }).accentColor).toBe("orange");
    expect(sanitizeAnimePreferences({ accentColor: "violet" }).accentColor).toBe("normal");
  });

  it("accepts every theme and accent and falls back safely for invalid values", () => {
    for (const theme of Object.keys(ANIME_THEMES)) {
      expect(sanitizeAnimePreferences({ theme }).theme).toBe(theme);
    }
    for (const accentColor of Object.keys(ANIME_ACCENTS)) {
      expect(sanitizeAnimePreferences({ accentColor }).accentColor).toBe(accentColor);
    }
    expect(sanitizeAnimePreferences({ theme: "missing", accentColor: "missing" })).toMatchObject({
      theme: DEFAULT_ANIME_PREFERENCES.theme,
      accentColor: DEFAULT_ANIME_PREFERENCES.accentColor,
    });
  });
});
