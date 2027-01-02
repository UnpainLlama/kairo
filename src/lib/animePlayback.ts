export type AnimePlaybackProvider = 'zokoanime' | 'animeparadise';
export type AnimeAudioLanguage = 'sub' | 'hsub' | 'dub';
export type ZokoAnimeEmbedOptions = {
  autoplay?: boolean;
  autoNext?: boolean;
  skipIntros?: boolean;
  resumePlayback?: boolean;
  startTime?: number;
};

const ZOKOANIME_ORIGIN = 'https://zokoanime.video';
const ZOKOANIME_ACCENT = 'b8aaff';

export function normalizeAnimeEpisodeNumber(value: unknown): number {
  const raw = typeof value === 'number' ? value : typeof value === 'string' && /^\d+$/.test(value.trim())
    ? Number(value.trim())
    : NaN;
  if (!Number.isSafeInteger(raw) || raw < 1) return 1;
  return Math.min(raw, 100_000);
}

export function shouldAutoAdvanceZokoEpisode(
  eventName: unknown,
  autoNextSignal: unknown,
  autoplayEnabled: boolean,
  hasNextEpisode: boolean,
): boolean {
  if (!autoplayEnabled || !hasNextEpisode || typeof eventName !== 'string') return false;
  const name = eventName.toLowerCase();
  // ZokoAnime's player page documents "complete"; its autonext parameter
  // contract also documents the echoed auto_next flag on "ended".
  if (name === 'complete') return true;
  if (name !== 'ended') return false;
  return autoNextSignal === true || autoNextSignal === 1 ||
    autoNextSignal === '1' || autoNextSignal === 'true';
}

export function isValidMalId(value: unknown): value is string {
  return typeof value === 'string' && /^[1-9][0-9]{0,9}$/.test(value);
}

export function defaultAnimePlaybackProvider(malId: unknown): AnimePlaybackProvider {
  return isValidMalId(malId) ? 'zokoanime' : 'animeparadise';
}

export function buildZokoAnimeEmbedUrl(
  malId: unknown,
  episode: number,
  language: AnimeAudioLanguage,
  options: ZokoAnimeEmbedOptions = {},
): string | null {
  if (!isValidMalId(malId) || !Number.isSafeInteger(episode) || episode < 1 || episode > 100_000) return null;
  if (language !== 'sub' && language !== 'hsub' && language !== 'dub') return null;
  const url = new URL('/stream/mal/' + encodeURIComponent(malId) + '/' + episode + '/' + language, ZOKOANIME_ORIGIN);
  url.searchParams.set('color', ZOKOANIME_ACCENT);
  url.searchParams.set('autoplay', options.autoplay === false ? '0' : 'true');
  url.searchParams.set('autonext', options.autoNext === false ? '0' : '1');
  url.searchParams.set('asi', options.skipIntros === true ? '1' : '0');
  if (options.resumePlayback === false) url.searchParams.set('resume', '0');
  if (options.resumePlayback !== false && Number.isFinite(options.startTime) && (options.startTime ?? 0) > 0) {
    url.searchParams.set('time', String(Math.floor(options.startTime!)));
  }
  return url.toString();
}

export const ZOKOANIME_MESSAGE_ORIGIN = ZOKOANIME_ORIGIN;
