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
  it('builds the documented TV episode URL with a numeric TMDB id', () => {
    const url = new URL(cinesrcTvEpisodeEmbedUrl(1396, 2, 5));
    expect(url.origin).toBe('https://cinesrc.st');
    expect(url.pathname).toBe('/embed/tv/1396');
    expect(url.searchParams.get('s')).toBe('2');
    expect(url.searchParams.get('e')).toBe('5');
    expect(url.searchParams.get('autoplay')).toBe('true');
    expect(url.searchParams.get('back')).toBe('close');
    expect(url.searchParams.get('color')).toBe('#e5e5e5');
  });

  it('supports TMDB special season zero', () => {
    const url = new URL(cinesrcTvEpisodeEmbedUrl('1396', 0, 1));
    expect(url.searchParams.get('s')).toBe('0');
    expect(url.searchParams.get('e')).toBe('1');
  });

  it('adds a direct resume timestamp for a TV episode without a continue prompt', () => {
    const url = new URL(cinesrcTvEpisodeEmbedUrl('1396', 2, 5, 125.9));
    expect(url.searchParams.get('t')).toBe('125');
    expect(url.searchParams.get('continueprompt')).toBe('false');
  });

  it.each(['', '0', '-1', 'tt0944947', 'show-123', '1234567890123'])(
    'rejects an invalid TV TMDB id: %s',
    id => expect(() => cinesrcTvEpisodeEmbedUrl(id, 1, 1)).toThrow(/numeric TMDB id/),
  );

  it.each([-1, 1.5, 1000])('rejects invalid season number %s', season => {
    expect(() => cinesrcTvEpisodeEmbedUrl(1396, season, 1)).toThrow(/season number/);
  });

  it.each([-1, 1.5, 10000])('rejects invalid episode number %s', episode => {
    expect(() => cinesrcTvEpisodeEmbedUrl(1396, 1, episode)).toThrow(/episode number/);
  });
});
