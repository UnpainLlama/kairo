/**
 * Official CineSrc movie embed URL builder.
 *
 * CineSrc identifies movies by their numeric TMDB ID. The documented iframe embed needs no
 * API key or proxy: https://cinesrc.st/docs
 */
export const CINESRC_ORIGIN = 'https://cinesrc.st';

/**
 * Build the documented movie URL.
 * - back=close makes the player's own back button post `cinesrc:close` to this page.
 * - color sets the player accent (grayscale to match the Movies section).
 */
export function cinesrcMovieEmbedUrl(tmdbId: string | number, startTime = 0): string {
  const id = String(tmdbId).trim();
  if (!/^[1-9]\d{0,11}$/.test(id)) {
    throw new Error('CineSrc movie embeds require a positive numeric TMDB id.');
  }
  const params = new URLSearchParams({ autoplay: 'true', back: 'close', color: '#e5e5e5' });
  if (Number.isFinite(startTime) && startTime >= 1) {
    params.set('t', String(Math.floor(startTime)));
    params.set('continueprompt', 'false');
  }
  return `${CINESRC_ORIGIN}/embed/movie/${id}?${params.toString()}`;
}

/** Build a TV episode embed URL using TMDB show, season and episode numbering. */
export function cinesrcTvEpisodeEmbedUrl(
  tmdbShowId: string | number,
  seasonNumber: number,
  episodeNumber: number,
  startTime = 0,
): string {
  const id = String(tmdbShowId).trim();
  if (!/^[1-9]\\d{0,11}$/.test(id)) {
    throw new Error('CineSrc TV embeds require a positive numeric TMDB show id.');
  }
  if (!Number.isInteger(seasonNumber) || seasonNumber < 0 || seasonNumber > 999 ||
      !Number.isInteger(episodeNumber) || episodeNumber < 0 || episodeNumber > 9999) {
    throw new Error('CineSrc TV embeds require valid non-negative season and episode numbers.');
  }
  const params = new URLSearchParams({
    autoplay: 'true',
    back: 'close',
    color: '#e5e5e5',
    autonext: 'true',
  });
  params.set('s', String(seasonNumber));
  params.set('e', String(episodeNumber));
  if (Number.isFinite(startTime) && startTime >= 1) {
    params.set('t', String(Math.floor(startTime)));
    params.set('continueprompt', 'false');
  }
  return `${CINESRC_ORIGIN}/embed/tv/${id}?${params.toString()}`;
}
