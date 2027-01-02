import { useEffect, useState } from "react";
export type MoviesTheme = "gray" | "dark" | "amoled" | "dracula" | "silent-blue";
export type MoviesAccent =
  | "violet" | "blue" | "purple" | "green" | "green-apple" | "red"
  | "banana" | "party" | "pink" | "carnation-pink" | "maroon"
  | "dark-green" | "navy-blue" | "grey" | "white" | "brown"
  | "orange" | "dandelion-yellow" | "cool-blue" | "lavender";
export type HomeContentType = "all" | "movie" | "tv";

export type MoviesPreferences = {
  theme: MoviesTheme;
  accent: MoviesAccent;
  homeContentType: HomeContentType;
  resumePlayback: boolean;
  showContinueWatching: boolean;
  showTrailers: boolean;
  showCast: boolean;
};

export const MOVIE_THEME_PRESETS: Record<MoviesTheme, {
  label: string;
  background: string;
  surface: string;
  surface2: string;
  text: string;
  muted: string;
}> = {
  gray: {
    label: "Gray",
    background: "#0f0f11",
    surface: "#16161a",
    surface2: "#1e1e23",
    text: "#f4f4f5",
    muted: "#a1a1aa",
  },
  dark: {
    label: "Dark",
    background: "#111111",
    surface: "#191919",
    surface2: "#242424",
    text: "#f5f5f5",
    muted: "#b3b3b3",
  },
  amoled: {
    label: "AMOLED",
    background: "#000000",
    surface: "#080808",
    surface2: "#111111",
    text: "#f5f5f5",
    muted: "#a3a3a3",
  },
  dracula: {
    label: "Dracula",
    background: "#282a36",
    surface: "#373844",
    surface2: "#44475a",
    text: "#f8f8f2",
    muted: "#bd93f9",
  },
  "silent-blue": {
    label: "Silent Blue",
    background: "#151a30",
    surface: "#282f49",
    surface2: "#3a446a",
    text: "#e0e1f3",
    muted: "#7b83b0",
  },
};

export const MOVIE_ACCENTS: Record<MoviesAccent, { label: string; color: string; soft: string }> = {
  violet: { label: "Violet", color: "#a78bfa", soft: "rgba(167,139,250,.16)" },
  blue: { label: "Blue", color: "#5664b7", soft: "rgba(86,100,183,.18)" },
  purple: { label: "Purple", color: "#6200ea", soft: "rgba(98,0,234,.16)" },
  green: { label: "Green", color: "#00bfa5", soft: "rgba(0,191,165,.16)" },
  "green-apple": { label: "Green Apple", color: "#48e484", soft: "rgba(72,228,132,.16)" },
  red: { label: "Red", color: "#d50000", soft: "rgba(213,0,0,.16)" },
  banana: { label: "Banana", color: "#e4d448", soft: "rgba(228,212,72,.16)" },
  party: { label: "Party", color: "#ea596e", soft: "rgba(234,89,110,.16)" },
  pink: { label: "Pink", color: "#ff1493", soft: "rgba(255,20,147,.16)" },
  "carnation-pink": { label: "Carnation Pink", color: "#bd5da5", soft: "rgba(189,93,165,.16)" },
  maroon: { label: "Maroon", color: "#451010", soft: "rgba(69,16,16,.22)" },
  "dark-green": { label: "Dark Green", color: "#287a45", soft: "rgba(40,122,69,.18)" },
  "navy-blue": { label: "Navy Blue", color: "#000080", soft: "rgba(0,0,128,.22)" },
  grey: { label: "Grey", color: "#85858b", soft: "rgba(133,133,139,.18)" },
  white: { label: "White", color: "#ffffff", soft: "rgba(255,255,255,.16)" },
  brown: { label: "Brown", color: "#8b5a3c", soft: "rgba(139,90,60,.18)" },
  orange: { label: "Orange", color: "#ce8500", soft: "rgba(206,133,0,.18)" },
  "dandelion-yellow": { label: "Dandelion Yellow", color: "#f5bb00", soft: "rgba(245,187,0,.18)" },
  "cool-blue": { label: "Cool Blue", color: "#408cac", soft: "rgba(64,140,172,.18)" },
  lavender: { label: "Lavender", color: "#6f55af", soft: "rgba(111,85,175,.18)" },
};

export function resolveMovieAccentContrast(accentName: MoviesAccent): "#171717" | "#FFFFFF" {
  const value = MOVIE_ACCENTS[accentName]?.color ?? MOVIE_ACCENTS.violet.color;
  const match = value.match(/^#([0-9a-f]{6})$/i);
  if (!match) return "#FFFFFF";
  const hex = match[1];
  const channels = [0, 2, 4].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16) / 255);
  const [r, g, b] = channels.map((channel) => channel <= 0.04045
    ? channel / 12.92
    : ((channel + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.42 ? "#171717" : "#FFFFFF";
}

export const DEFAULT_MOVIES_PREFERENCES: MoviesPreferences = {
  theme: "gray",
  accent: "violet",
  homeContentType: "all",
  resumePlayback: true,
  showContinueWatching: true,
  showTrailers: true,
  showCast: true,
};

const STORAGE_KEY = "kairo.movies.preferences.v1";
const CHANGE_EVENT = "kairo-movies-preferences-change";

function isOneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === "string" && options.includes(value as T);
}

export function sanitizeMoviesPreferences(value: unknown): MoviesPreferences {
  const stored = typeof value === "object" && value !== null
    ? value as Partial<MoviesPreferences>
    : {};
  return {
    theme: isOneOf(stored.theme, ["gray", "dark", "amoled", "dracula", "silent-blue"])
      ? stored.theme : DEFAULT_MOVIES_PREFERENCES.theme,
    accent: isOneOf(stored.accent, [
      "violet", "blue", "purple", "green", "green-apple", "red", "banana", "party",
      "pink", "carnation-pink", "maroon", "dark-green", "navy-blue", "grey", "white",
      "brown", "orange", "dandelion-yellow", "cool-blue", "lavender",
    ]) ? stored.accent : DEFAULT_MOVIES_PREFERENCES.accent,
    homeContentType: isOneOf(stored.homeContentType, ["all", "movie", "tv"])
      ? stored.homeContentType : DEFAULT_MOVIES_PREFERENCES.homeContentType,
    resumePlayback: typeof stored.resumePlayback === "boolean"
      ? stored.resumePlayback : DEFAULT_MOVIES_PREFERENCES.resumePlayback,
    showContinueWatching: typeof stored.showContinueWatching === "boolean"
      ? stored.showContinueWatching : DEFAULT_MOVIES_PREFERENCES.showContinueWatching,
    showTrailers: typeof stored.showTrailers === "boolean"
      ? stored.showTrailers : DEFAULT_MOVIES_PREFERENCES.showTrailers,
    showCast: typeof stored.showCast === "boolean"
      ? stored.showCast : DEFAULT_MOVIES_PREFERENCES.showCast,
  };
}

export function getMoviesPreferences(): MoviesPreferences {
  if (typeof window === "undefined") return { ...DEFAULT_MOVIES_PREFERENCES };
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
    return sanitizeMoviesPreferences(stored);
  } catch {
    return { ...DEFAULT_MOVIES_PREFERENCES };
  }
}

export function saveMoviesPreferences(update: Partial<MoviesPreferences>): MoviesPreferences {
  const next = sanitizeMoviesPreferences({ ...getMoviesPreferences(), ...update });
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Settings remain usable during this session if browser storage is unavailable.
    }
    // Apply synchronously so the current page updates even before React processes the preference event.
    applyMoviesPreferences(next);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }
  return next;
}

export function resetMoviesPreferences(): MoviesPreferences {
  return saveMoviesPreferences(DEFAULT_MOVIES_PREFERENCES);
}

export function applyMoviesPreferences(preferences: MoviesPreferences): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const theme = MOVIE_THEME_PRESETS[preferences.theme] ?? MOVIE_THEME_PRESETS.gray;
  const accent = MOVIE_ACCENTS[preferences.accent] ?? MOVIE_ACCENTS.violet;
  root.dataset.moviesTheme = preferences.theme;
  root.dataset.moviesAccent = preferences.accent;
  root.style.colorScheme = "dark";
  root.style.setProperty("--nf-bg", theme.background);
  root.style.setProperty("--nf-surface", theme.surface);
  root.style.setProperty("--nf-surface-2", theme.surface2);
  root.style.setProperty("--nf-text", theme.text);
  root.style.setProperty("--nf-muted", theme.muted);
  root.style.setProperty("--nf-accent", accent.color);
  root.style.setProperty("--nf-accent-bg", accent.soft);
  root.style.setProperty("--nf-accent-contrast", resolveMovieAccentContrast(preferences.accent));
  root.style.setProperty("--accent-contrast", resolveMovieAccentContrast(preferences.accent));
  root.style.setProperty("--surface-3", theme.surface2);
  root.style.setProperty("--line", "color-mix(in srgb, " + theme.text + " 12%, transparent)");
  root.style.setProperty("--line-2", "color-mix(in srgb, " + theme.text + " 20%, transparent)");
  root.style.setProperty("--bg", theme.background);
  root.style.setProperty("--surface", theme.surface);
  root.style.setProperty("--surface-2", theme.surface2);
  root.style.setProperty("--text", theme.text);
  root.style.setProperty("--muted", theme.muted);
  root.style.setProperty("--dim", theme.muted);
  root.style.setProperty("--accent", accent.color);
  root.style.setProperty("--accent-bg", accent.soft);
}

export function useMoviesPreferences(): MoviesPreferences {
  // This hook is kept dependency-free so the Movies app can use preferences outside a provider.
  const [preferences, setPreferences] = useState<MoviesPreferences>(() => getMoviesPreferences());
  useEffect(() => {
    const refresh = () => setPreferences(getMoviesPreferences());
    window.addEventListener("storage", refresh);
    window.addEventListener(CHANGE_EVENT, refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener(CHANGE_EVENT, refresh);
    };
  }, []);
  return preferences;
}
