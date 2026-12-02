export type PlaybackProvider = "zokoanime" | "animeparadise";
export type AudioLanguage = "sub" | "hsub" | "dub";

const ZOKOANIME_ORIGIN = "https://zokoanime.video";
const ZOKOANIME_ACCENT = "b8aaff";

export function isValidMalId(value: unknown): value is string {
  return typeof value === "string" && /^[1-9][0-9]{0,9}$/.test(value);
}

export function defaultPlaybackProvider(malId: unknown): PlaybackProvider {
  return isValidMalId(malId) ? "zokoanime" : "animeparadise";
}

export function buildZokoAnimeEmbedUrl(
  malId: unknown,
  episode: number,
  language: AudioLanguage,
): string | null {
  if (!isValidMalId(malId) || !Number.isSafeInteger(episode) || episode < 1 || episode > 100_000) {
    return null;
  }
  if (language !== "sub" && language !== "hsub" && language !== "dub") return null;

  const url = new URL(
    `/stream/mal/${malId}/${episode}/${language}`,
    ZOKOANIME_ORIGIN,
  );
  url.searchParams.set("color", ZOKOANIME_ACCENT);
  url.searchParams.set("autoplay", "true");
  return url.toString();
}
