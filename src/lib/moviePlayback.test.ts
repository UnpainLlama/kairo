import { describe, expect, it } from 'vitest';
import { cinesrcMovieEmbedUrl, cinesrcTvEpisodeEmbedUrl } from './moviePlayback';

describe('cinesrcMovieEmbedUrl', () => {
  it('builds the documented movie URL from a TMDB id', () => {
    expect(cinesrcMovieEmbedUrl(786892)).toBe('https://cinesrc.st/embed/movie/786892?autoplay=true&back=close&color=%23e5e5e5');
  });

  it('adds a direct resume timestamp without a continue prompt', () => {
    const url = new URL(cinesrcMovieEmbedUrl(786892, 125));
    expect(url.searchParams.get('t')).toBe('125');
    expect(url.searchParams.get('continueprompt')).toBe('false');
  });

  it('does not add a resume timestamp for a new playback', () => {
    const url = new URL(cinesrcMovieEmbedUrl(786892, 0));
    expect(url.searchParams.has('t')).toBe(false);
    expect(url.searchParams.has('continueprompt')).toBe(false);
  });

  it('accepts a numeric string id', () => {
    expect(cinesrcMovieEmbedUrl(' 550 ')).toContain('/embed/movie/550?');
  });

  it.each(['', '0', '-1', 'tt0133093', 'movie-123', '1234567890123'])(
    'rejects an invalid TMDB id: %s',
    (id) => expect(() => cinesrcMovieEmbedUrl(id)).toThrow(/numeric TMDB id/),
  );
});

describe('cinesrcTvEpisodeEmbedUrl', () => {
  it('builds a TV embed URL from show, season and episode identifiers', () => {
    const url = new URL(cinesrcTvEpisodeEmbedUrl(1396, 1, 2));
    expect(url.pathname).toBe('/embed/tv/1396');
    expect(url.searchParams.get('s')).toBe('1');
    expect(url.searchParams.get('e')).toBe('2');
    expect(url.searchParams.get('autonext')).toBe('true');
    expect(url.searchParams.get('back')).toBe('close');
  });

  it('supports Specials season zero and episode zero', () => {
    const url = new URL(cinesrcTvEpisodeEmbedUrl(1396, 0, 0));
    expect(url.searchParams.get('s')).toBe('0');
    expect(url.searchParams.get('e')).toBe('0');
  });

  it('adds a direct episode resume timestamp without the continue prompt', () => {
    const url = new URL(cinesrcTvEpisodeEmbedUrl(1396, 1, 2, 125.8));
    expect(url.searchParams.get('t')).toBe('125');
    expect(url.searchParams.get('continueprompt')).toBe('false');
  });

  it.each(['', '0', '-1', 'tt0133093', '1234567890123'])(
    'rejects an invalid show id: %s',
    id => expect(() => cinesrcTvEpisodeEmbedUrl(id, 1, 1)).toThrow(/numeric TMDB show id/),
  );

  it.each([[-1, 1], [1000, 1], [1, -1], [1, 10000]])(
    'rejects invalid season or episode numbers: %s / %s',
    (season, episode) => expect(() => cinesrcTvEpisodeEmbedUrl(1396, season, episode)).toThrow(/season and episode numbers/),
  );
});
