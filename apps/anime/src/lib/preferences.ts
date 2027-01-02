import { useEffect, useState } from "react";
import type { AudioLanguage, PlaybackProvider } from "./playbackProviders";

export type PreferredPlaybackProvider = "auto" | PlaybackProvider;
export type ScheduleTimeZone =
  | "device"
  | "Africa/Kigali"
  | "Africa/Johannesburg"
  | "UTC"
  | "Europe/London"
  | "America/New_York"
  | "Asia/Tokyo";

export type AnimeTheme =
  | "dark"
  | "gray"
  | "amoled"
  | "flashbang"
  | "system"
  | "material-you"
  | "dracula"
  | "lavender-dreams"
  | "silent-blue";

export type AnimeAccentColor =
  | "normal"
  | "dandelion-yellow"
  | "carnation-pink"
  | "orange"
  | "dark-green"
  | "maroon"
  | "navy-blue"
  | "grey"
  | "white"
  | "cool-blue"
  | "brown"
  | "blue"
  | "purple"
  | "red"
  | "green"
  | "green-apple"
  | "banana"
  | "party"
  | "pink"
  | "lavender"
  | "material-you"
  | "material-you-secondary";

export type AnimePreferences = {
  defaultAudioLanguage: AudioLanguage;
  defaultPlaybackProvider: PreferredPlaybackProvider;
  latestEpisodesAirType: "sub" | "dub";
  scheduleTimeZone: ScheduleTimeZone;
  theme: AnimeTheme;
  accentColor: AnimeAccentColor;
};

export type AnimeThemePalette = {
  label: string;
  description: string;
  background: string;
  surface: string;
  surfaceVariant: string;
  item: string;
  text: string;
  muted: string;
  icon: string;
  isLight: boolean;
};

/**
 * Values are taken from CloudStream's Palette.kt and Scheme.kt.
 * "Dark" maps to AmoledLight, "Gray" maps to Black/darkScheme,
 * and "Amoled" maps to the fully-black Amoled scheme.
 */
export const ANIME_THEMES: Record<AnimeTheme, AnimeThemePalette> = {
  dark: {
    label: "Dark",
    description: "Pure black with a subtle near-black panel contrast.",
    background: "#000000",
    surface: "#000000",
    surfaceVariant: "#121212",
    item: "#000000",
    text: "#E9EAEE",
    muted: "#9BA0A4",
    icon: "#9BA0A6",
    isLight: false,
  },
  gray: {
    label: "Gray",
    description: "CloudStream's standard charcoal dark palette.",
    background: "#111111",
    surface: "#1C1C20",
    surfaceVariant: "#2B2C30",
    item: "#161616",
    text: "#E9EAEE",
    muted: "#9BA0A4",
    icon: "#9BA0A6",
    isLight: false,
  },
  amoled: {
    label: "Amoled",
    description: "True black across the main backgrounds and surfaces.",
    background: "#000000",
    surface: "#000000",
    surfaceVariant: "#000000",
    item: "#000000",
    text: "#E9EAEE",
    muted: "#9BA0A4",
    icon: "#9BA0A6",
    isLight: false,
  },
  flashbang: {
    label: "Flashbang",
    description: "CloudStream's light theme with white and soft grey surfaces.",
    background: "#FFFFFF",
    surface: "#EEEEEE",
    surfaceVariant: "#F1F1F1",
    item: "#EEEEEE",
    text: "#202125",
    muted: "#5F6267",
    icon: "#5F6267",
    isLight: true,
  },
  system: {
    label: "System",
    description: "Automatically follows the device's light or dark appearance.",
    background: "#111111",
    surface: "#1C1C20",
    surfaceVariant: "#2B2C30",
    item: "#161616",
    text: "#E9EAEE",
    muted: "#9BA0A4",
    icon: "#9BA0A6",
    isLight: false,
  },
  "material-you": {
    label: "Material You",
    description: "Uses the browser or operating-system accent when available.",
    background: "#111111",
    surface: "#1C1C20",
    surfaceVariant: "#2B2C30",
    item: "#161616",
    text: "#E9EAEE",
    muted: "#9BA0A4",
    icon: "#9BA0A6",
    isLight: false,
  },
  dracula: {
    label: "Dracula",
    description: "A purple-tinted dark palette.",
    background: "#282A36",
    surface: "#44475A",
    surfaceVariant: "#414450",
    item: "#373844",
    text: "#F8F8F2",
    muted: "#6272A4",
    icon: "#6272A4",
    isLight: false,
  },
  "lavender-dreams": {
    label: "Lavender Dreams",
    description: "A light lavender palette with purple surfaces and text.",
    background: "#FDF0FB",
    surface: "#B794F6",
    surfaceVariant: "#F7EEFC",
    item: "#F8F5FF",
    text: "#2D1B47",
    muted: "#9AB3FF",
    icon: "#7C3AED",
    isLight: true,
  },
  "silent-blue": {
    label: "Silent Blue",
    description: "A muted navy and blue palette.",
    background: "#151A30",
    surface: "#3A446A",
    surfaceVariant: "#282F49",
    item: "#3A446A",
    text: "#E0E1F3",
    muted: "#7B83B0",
    icon: "#7B83B0",
    isLight: false,
  },
};

export type AnimeAccent = {
  label: string;
  value: string;
  dynamic?: "primary" | "secondary";
};

/** All 20 fixed CloudStream accents, plus both Android Material You accents. */
export const ANIME_ACCENTS: Record<AnimeAccentColor, AnimeAccent> = {
  normal: { label: "Normal", value: "#3D50FA" },
  "dandelion-yellow": { label: "Dandelion Yellow", value: "#F5BB00" },
  "carnation-pink": { label: "Carnation Pink", value: "#BD5DA5" },
  orange: { label: "Orange", value: "#CE8500" },
  "dark-green": { label: "Dark Green", value: "#004500" },
  maroon: { label: "Maroon", value: "#451010" },
  "navy-blue": { label: "Navy Blue", value: "#000080" },
  grey: { label: "Grey", value: "#515151" },
  white: { label: "White", value: "#FFFFFF" },
  "cool-blue": { label: "Cool Blue", value: "#408CAC" },
  brown: { label: "Brown", value: "#622C00" },
  blue: { label: "Cool", value: "#5664B7" },
  purple: { label: "Burple", value: "#6200EA" },
  red: { label: "Fire", value: "#D50000" },
  green: { label: "Green", value: "#00BFA5" },
  "green-apple": { label: "Apple", value: "#48E484" },
  banana: { label: "Banana", value: "#E4D448" },
  party: { label: "Party", value: "#EA596E" },
  pink: { label: "Pink Pain", value: "#FF1493" },
  lavender: { label: "Lavender", value: "#6F55AF" },
  "material-you": { label: "Material You", value: "#3D50FA", dynamic: "primary" },
  "material-you-secondary": { label: "Material You (Secondary)", value: "#5664B7", dynamic: "secondary" },
};

export const DEFAULT_ANIME_PREFERENCES: AnimePreferences = {
  defaultAudioLanguage: "sub",
  defaultPlaybackProvider: "auto",
  latestEpisodesAirType: "sub",
  scheduleTimeZone: "device",
  theme: "dark",
  accentColor: "normal",
};

const STORAGE_KEY = "kairo.anime.preferences.v1";
const CHANGE_EVENT = "kairo-anime-preferences-change";

const LEGACY_ACCENTS: Record<string, AnimeAccentColor> = {
  violet: "normal",
  blue: "blue",
  teal: "green",
  rose: "party",
  amber: "orange",
};

function isOneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === "string" && options.includes(value as T);
}

export function sanitizeAnimePreferences(value: unknown): AnimePreferences {
  const stored = typeof value === "object" && value !== null
    ? value as Partial<AnimePreferences> & { accentColor?: unknown }
    : {};
  const storedAccent = stored.accentColor;
  const migratedAccent = typeof storedAccent === "string"
    ? LEGACY_ACCENTS[storedAccent] ?? storedAccent
    : storedAccent;

  return {
    defaultAudioLanguage: isOneOf(stored.defaultAudioLanguage, ["sub", "hsub", "dub"])
      ? stored.defaultAudioLanguage : DEFAULT_ANIME_PREFERENCES.defaultAudioLanguage,
    defaultPlaybackProvider: isOneOf(stored.defaultPlaybackProvider, ["auto", "zokoanime", "animeparadise"])
      ? stored.defaultPlaybackProvider : DEFAULT_ANIME_PREFERENCES.defaultPlaybackProvider,
    latestEpisodesAirType: isOneOf(stored.latestEpisodesAirType, ["sub", "dub"])
      ? stored.latestEpisodesAirType : DEFAULT_ANIME_PREFERENCES.latestEpisodesAirType,
    scheduleTimeZone: isOneOf(stored.scheduleTimeZone, [
      "device", "Africa/Kigali", "Africa/Johannesburg", "UTC",
      "Europe/London", "America/New_York", "Asia/Tokyo",
    ]) ? stored.scheduleTimeZone : DEFAULT_ANIME_PREFERENCES.scheduleTimeZone,
    theme: isOneOf(stored.theme, [
      "dark", "gray", "amoled", "flashbang", "system", "material-you",
      "dracula", "lavender-dreams", "silent-blue",
    ]) ? stored.theme : DEFAULT_ANIME_PREFERENCES.theme,
    accentColor: isOneOf(migratedAccent, [
      "normal", "dandelion-yellow", "carnation-pink", "orange", "dark-green",
      "maroon", "navy-blue", "grey", "white", "cool-blue", "brown", "blue",
      "purple", "red", "green", "green-apple", "banana", "party", "pink",
      "lavender", "material-you", "material-you-secondary",
    ]) ? migratedAccent : DEFAULT_ANIME_PREFERENCES.accentColor,
  };
}

export function getAnimePreferences(): AnimePreferences {
  if (typeof window === "undefined") return { ...DEFAULT_ANIME_PREFERENCES };
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
    return sanitizeAnimePreferences(stored);
  } catch {
    return { ...DEFAULT_ANIME_PREFERENCES };
  }
}

export function saveAnimePreferences(update: Partial<AnimePreferences>): AnimePreferences {
  const next = sanitizeAnimePreferences({ ...getAnimePreferences(), ...update });
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Preferences remain usable for this page even if browser storage is unavailable.
    }
    // Apply synchronously instead of waiting for the settings component to re-render.
    applyAnimeTheme(next.theme, next.accentColor);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }
  return next;
}

export function resetAnimePreferences(): AnimePreferences {
  return saveAnimePreferences(DEFAULT_ANIME_PREFERENCES);
}

export function resolveScheduleTimeZone(value: ScheduleTimeZone): string {
  const candidate = value === "device"
    ? Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC"
    : value;
  try {
    new Intl.DateTimeFormat("en", { timeZone: candidate });
    return candidate;
  } catch {
    return "UTC";
  }
}

export function resolveAnimeTheme(theme: AnimeTheme, prefersLight = false): Exclude<AnimeTheme, "system" | "material-you"> {
  if (theme === "system") return prefersLight ? "flashbang" : "gray";
  if (theme === "material-you") return "gray";
  return theme;
}

function readSystemColor(name: "AccentColor" | "Highlight", fallback: string): string {
  if (typeof document === "undefined" || typeof window === "undefined") return fallback;
  const probe = document.createElement("span");
  probe.style.color = name;
  if (!probe.style.color) return fallback;
  probe.setAttribute("aria-hidden", "true");
  probe.style.position = "absolute";
  probe.style.visibility = "hidden";
  document.documentElement.appendChild(probe);
  const resolved = window.getComputedStyle(probe).color;
  probe.remove();
  return /^rgba?\(/.test(resolved) ? resolved : fallback;
}

function parseRgb(value: string): [number, number, number] | null {
  const hex = value.match(/^#([\da-f]{3}|[\da-f]{6})$/i);
  if (hex) {
    const raw = hex[1].length === 3
      ? hex[1].split("").map((part) => part + part).join("")
      : hex[1];
    return [
      Number.parseInt(raw.slice(0, 2), 16),
      Number.parseInt(raw.slice(2, 4), 16),
      Number.parseInt(raw.slice(4, 6), 16),
    ];
  }
  const rgb = value.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
  if (!rgb) return null;
  return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
}

function rgba(value: string, alpha: number): string {
  const channels = parseRgb(value);
  if (channels) {
    return "rgba(" + channels[0] + ", " + channels[1] + ", " + channels[2] + ", " + alpha + ")";
  }
  return "color-mix(in srgb, " + value + " " + Math.round(alpha * 100) + "%, transparent)";
}

function contrastText(value: string): string {
  const channels = parseRgb(value);
  if (!channels) return "#FFFFFF";
  const [r, g, b] = channels.map((channel) => {
    const normalized = channel / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.42 ? "#171717" : "#FFFFFF";
}

export function resolveAnimeAccent(value: AnimeAccentColor): { value: string; soft: string; contrast: string } {
  const accent = ANIME_ACCENTS[value] ?? ANIME_ACCENTS.normal;
  const resolved = accent.dynamic === "primary"
    ? readSystemColor("AccentColor", accent.value)
    : accent.dynamic === "secondary"
      ? readSystemColor("Highlight", accent.value)
      : accent.value;
  return {
    value: resolved,
    soft: rgba(resolved, 0.15),
    contrast: contrastText(resolved),
  };
}

export function applyAnimeTheme(themeName: AnimeTheme, accentName: AnimeAccentColor): void {
  if (typeof document === "undefined") return;
  const prefersLight = typeof window !== "undefined"
    && window.matchMedia?.("(prefers-color-scheme: light)").matches === true;
  const resolvedTheme = resolveAnimeTheme(themeName, prefersLight);
  const theme = ANIME_THEMES[resolvedTheme] ?? ANIME_THEMES.dark;
  const accent = resolveAnimeAccent(accentName);
  const root = document.documentElement;

  root.dataset.animeTheme = themeName;
  root.dataset.animeThemeResolved = resolvedTheme;
  root.style.colorScheme = theme.isLight ? "light" : "dark";
  root.style.setProperty("--anime-bg", theme.background);
  root.style.setProperty("--anime-surface", theme.surface);
  root.style.setProperty("--anime-surface-2", theme.surfaceVariant);
  root.style.setProperty("--anime-surface-3", theme.item);
  root.style.setProperty("--anime-text", theme.text);
  root.style.setProperty("--anime-muted", theme.muted);
  root.style.setProperty("--anime-dim", rgba(theme.muted, theme.isLight ? 0.88 : 0.78));
  root.style.setProperty("--anime-icon", theme.icon);
  root.style.setProperty("--anime-line", theme.isLight ? "rgba(32,33,37,.14)" : "rgba(255,255,255,.10)");
  root.style.setProperty("--anime-line-strong", theme.isLight ? "rgba(32,33,37,.24)" : "rgba(255,255,255,.18)");
  root.style.setProperty("--anime-header-bg", rgba(theme.background, 0.94));
  root.style.setProperty("--anime-control-bg", theme.item);
  root.style.setProperty("--anime-hover", theme.isLight ? "rgba(32,33,37,.06)" : "rgba(255,255,255,.07)");
  root.style.setProperty("--anime-accent", accent.value);
  root.style.setProperty("--anime-accent-soft", accent.soft);
  root.style.setProperty("--anime-accent-contrast", accent.contrast);
  root.style.setProperty("--anime-accent-border", rgba(accent.value, 0.45));
}

export function useAnimePreferences(): AnimePreferences {
  const [preferences, setPreferences] = useState<AnimePreferences>(() => getAnimePreferences());
  useEffect(() => {
    const refresh = () => setPreferences(getAnimePreferences());
    window.addEventListener("storage", refresh);
    window.addEventListener(CHANGE_EVENT, refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener(CHANGE_EVENT, refresh);
    };
  }, []);
  return preferences;
}
