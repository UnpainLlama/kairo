/**
 * Official CineSrc embed URL builders.
 *
 * CineSrc identifies Movies and TV shows by their numeric TMDB ID. The documented iframe
 * embeds require no API key or proxy: https://cinesrc.st/docs
 */
export const CINESRC_ORIGIN = 'https://cinesrc.st';

function validatedTmdbId(value: string | number, contentType: 'movie' | 'TV'): string {
  const id = String(value).trim();
  if (!/^[1-9]\d{0,11}$/.test(id)) {
    throw new Error(`CineSrc ${contentType} embeds require a positive numeric TMDB id.`);
  }
  return id;
}

/**
 * Build the documented movie URL.
 * - back=close makes the player's back button post cinesrc:close to this page.
 * - color sets the player accent to Kairo's grayscale palette.
 */
export function cinesrcMovieEmbedUrl(tmdbId: string | number, startTime = 0): string {
  const id = validatedTmdbId(tmdbId, 'movie');
  const params = new URLSearchParams({ autoplay: 'true', back: 'close', color: '#e5e5e5' });
  if (Number.isFinite(startTime) && startTime >= 1) {
    params.set('t', String(Math.floor(startTime)));
    params.set('continueprompt', 'false');
  }
  return `${CINESRC_ORIGIN}/embed/movie/${id}?${params.toString()}`;
}

/**
 * Build the documented TV episode URL.
 * Season zero is valid for TMDB specials; episode numbers are bounded non-negative integers.
 */
export function cinesrcTvEpisodeEmbedUrl(
  tmdbId: string | number,
  seasonNumber: number,
  episodeNumber: number,
  startTime = 0,
): string {
  const id = validatedTmdbId(tmdbId, 'TV');
  if (!Number.isInteger(seasonNumber) || seasonNumber < 0 || seasonNumber > 999) {
    throw new Error('CineSrc TV embeds require a valid season number.');
  }
  if (!Number.isInteger(episodeNumber) || episodeNumber < 0 || episodeNumber > 9999) {
    throw new Error('CineSrc TV embeds require a valid episode number.');
  }
  const params = new URLSearchParams({
    s: String(seasonNumber),
    e: String(episodeNumber),
    autoplay: 'true',
    back: 'close',
    color: '#e5e5e5',
  });
  if (Number.isFinite(startTime) && startTime >= 1) {
    params.set('t', String(Math.floor(startTime)));
    params.set('continueprompt', 'false');
  }
  return `${CINESRC_ORIGIN}/embed/tv/${id}?${params.toString()}`;
}
