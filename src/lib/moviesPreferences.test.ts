import { describe, expect, it } from "vitest";
import {
  DEFAULT_MOVIES_PREFERENCES,
  sanitizeMoviesPreferences,
  resolveMovieAccentContrast,
} from "./moviesPreferences";

describe("Movies preferences", () => {
  it("uses safe defaults when stored preferences are missing or malformed", () => {
    expect(sanitizeMoviesPreferences(null)).toEqual(DEFAULT_MOVIES_PREFERENCES);
    expect(sanitizeMoviesPreferences({ theme: "untrusted", accent: "bad", resumePlayback: "yes" }))
      .toEqual(DEFAULT_MOVIES_PREFERENCES);
  });

  it("preserves supported theme, accent and playback preferences", () => {
    expect(sanitizeMoviesPreferences({
      theme: "dracula",
      accent: "cool-blue",
      homeContentType: "tv",
      resumePlayback: false,
      showContinueWatching: false,
      showTrailers: true,
      showCast: false,
    })).toEqual({
      theme: "dracula",
      accent: "cool-blue",
      homeContentType: "tv",
      resumePlayback: false,
      showContinueWatching: false,
      showTrailers: true,
      showCast: false,
    });
  });

  it("chooses readable text for light and dark accent swatches", () => {
    expect(resolveMovieAccentContrast("white")).toBe("#171717");
    expect(resolveMovieAccentContrast("violet")).toBe("#171717");
    expect(resolveMovieAccentContrast("maroon")).toBe("#FFFFFF");
    expect(resolveMovieAccentContrast("navy-blue")).toBe("#FFFFFF");
  });

  it("repairs individual invalid values without discarding valid preferences", () => {
    expect(sanitizeMoviesPreferences({ theme: "not-a-theme", accent: "green", homeContentType: "movie" }))
      .toMatchObject({ theme: DEFAULT_MOVIES_PREFERENCES.theme, accent: "green", homeContentType: "movie" });
  });
});
