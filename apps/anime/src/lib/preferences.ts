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
export type AnimeAccentColor = "violet" | "blue" | "teal" | "rose" | "amber";

export type AnimePreferences = {
  defaultAudioLanguage: AudioLanguage;
  defaultPlaybackProvider: PreferredPlaybackProvider;
  latestEpisodesAirType: "sub" | "dub";
  scheduleTimeZone: ScheduleTimeZone;
  accentColor: AnimeAccentColor;
};

export const ANIME_ACCENTS: Record<AnimeAccentColor, { label: string; value: string; soft: string }> = {
  violet: { label: "Violet", value: "#b6a7ff", soft: "rgba(182,167,255,.13)" },
  blue: { label: "Blue", value: "#8dbbff", soft: "rgba(141,187,255,.13)" },
  teal: { label: "Teal", value: "#78d8c8", soft: "rgba(120,216,200,.13)" },
  rose: { label: "Rose", value: "#f0a5c8", soft: "rgba(240,165,200,.13)" },
  amber: { label: "Amber", value: "#e7bd78", soft: "rgba(231,189,120,.13)" },
};

const STORAGE_KEY = "kairo.anime.preferences.v1";
const CHANGE_EVENT = "kairo-anime-preferences-change";

export const DEFAULT_ANIME_PREFERENCES: AnimePreferences = {
  defaultAudioLanguage: "sub",
  defaultPlaybackProvider: "auto",
  latestEpisodesAirType: "sub",
  scheduleTimeZone: "device",
  accentColor: "violet",
};

function isOneOf<T extends string>(value: unknown, options: readonly T[]): value is T {
  return typeof value === "string" && options.includes(value as T);
}

function sanitizePreferences(value: unknown): AnimePreferences {
  const stored = typeof value === "object" && value !== null
    ? value as Partial<AnimePreferences>
    : {};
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
    accentColor: isOneOf(stored.accentColor, ["violet", "blue", "teal", "rose", "amber"])
      ? stored.accentColor : DEFAULT_ANIME_PREFERENCES.accentColor,
  };
}

export function getAnimePreferences(): AnimePreferences {
  if (typeof window === "undefined") return { ...DEFAULT_ANIME_PREFERENCES };
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
    return sanitizePreferences(stored);
  } catch {
    return { ...DEFAULT_ANIME_PREFERENCES };
  }
}

export function saveAnimePreferences(update: Partial<AnimePreferences>): AnimePreferences {
  const next = sanitizePreferences({ ...getAnimePreferences(), ...update });
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Preferences remain usable for this page even if browser storage is unavailable.
    }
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

export function applyAnimeAccent(value: AnimeAccentColor): void {
  if (typeof document === "undefined") return;
  const accent = ANIME_ACCENTS[value] ?? ANIME_ACCENTS.violet;
  document.documentElement.style.setProperty("--anime-accent", accent.value);
  document.documentElement.style.setProperty("--anime-accent-soft", accent.soft);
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
