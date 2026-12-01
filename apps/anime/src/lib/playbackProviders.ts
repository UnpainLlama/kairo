export type PlaybackProvider = "megavid" | "animeparadise";
export type AudioLanguage = "sub" | "dub";

const MEGAVID_ORIGIN = "https://megavid.buzz";

export function isValidMalId(value: unknown): value is string {
  return typeof value === "string" && /^[1-9][0-9]{0,9}$/.test(value);
}

export function defaultPlaybackProvider(malId: unknown): PlaybackProvider {
  return isValidMalId(malId) ? "megavid" : "animeparadise";
}

export function buildMegavidEmbedUrl(
  malId: unknown,
  episode: number,
  language: AudioLanguage,
): string | null {
  if (!isValidMalId(malId) || !Number.isSafeInteger(episode) || episode < 1 || episode > 9999) {
    return null;
  }
  if (language !== "sub" && language !== "dub") return null;

  const url = new URL(
    `/mal/${malId}/${episode}/${language}`,
    MEGAVID_ORIGIN,
  );
  url.searchParams.set("autoplay", "true");
  return url.toString();
}
