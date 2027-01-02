import { describe, expect, it } from 'vitest';
import {
  buildZokoAnimeEmbedUrl,
  defaultAnimePlaybackProvider,
  isValidMalId,
  normalizeAnimeEpisodeNumber,
  shouldAutoAdvanceZokoEpisode,
} from './animePlayback';

describe('Anime playback provider contract', () => {
  it('uses ZokoAnime by default only when a valid MAL ID is available', () => {
    expect(defaultAnimePlaybackProvider('12345')).toBe('zokoanime');
    expect(defaultAnimePlaybackProvider(undefined)).toBe('animeparadise');
    expect(defaultAnimePlaybackProvider('0')).toBe('animeparadise');
    expect(defaultAnimePlaybackProvider('invalid')).toBe('animeparadise');
  });

  it('validates MAL IDs before building provider embed URLs', () => {
    expect(isValidMalId('123456')).toBe(true);
    expect(isValidMalId('0')).toBe(false);
    expect(isValidMalId('123/456')).toBe(false);
    expect(isValidMalId(123456)).toBe(false);
    expect(buildZokoAnimeEmbedUrl('123456', 4, 'sub')).toBe(
      'https://zokoanime.video/stream/mal/123456/4/sub?color=b8aaff&autoplay=true&autonext=1&asi=0',
    );
    const resumed = new URL(buildZokoAnimeEmbedUrl('123456', 4, 'dub', {
      autoNext: false, skipIntros: true, resumePlayback: false,
    })!);
    expect(resumed.searchParams.get('autonext')).toBe('0');
    expect(resumed.searchParams.get('asi')).toBe('1');
    expect(resumed.searchParams.get('resume')).toBe('0');
    expect(buildZokoAnimeEmbedUrl('not-a-mal-id', 4, 'sub')).toBeNull();
    expect(buildZokoAnimeEmbedUrl('123456', 0, 'sub')).toBeNull();
    expect(buildZokoAnimeEmbedUrl('123456', 4, 'invalid' as never)).toBeNull();
  });

  it('normalizes episode route values to safe bounded integers', () => {
    expect(normalizeAnimeEpisodeNumber('12')).toBe(12);
    expect(normalizeAnimeEpisodeNumber('0012')).toBe(12);
    expect(normalizeAnimeEpisodeNumber('0')).toBe(1);
    expect(normalizeAnimeEpisodeNumber('-2')).toBe(1);
    expect(normalizeAnimeEpisodeNumber('2.5')).toBe(1);
    expect(normalizeAnimeEpisodeNumber('not-a-number')).toBe(1);
    expect(normalizeAnimeEpisodeNumber('100001')).toBe(100000);
  });

  it('honours documented ZokoAnime completion and guarded ended signals', () => {
    expect(shouldAutoAdvanceZokoEpisode('complete', undefined, true, true)).toBe(true);
    expect(shouldAutoAdvanceZokoEpisode('ended', true, true, true)).toBe(true);
    expect(shouldAutoAdvanceZokoEpisode('ended', '1', true, true)).toBe(true);
    expect(shouldAutoAdvanceZokoEpisode('ended', false, true, true)).toBe(false);
    expect(shouldAutoAdvanceZokoEpisode('complete', undefined, false, true)).toBe(false);
    expect(shouldAutoAdvanceZokoEpisode('complete', undefined, true, false)).toBe(false);
    expect(shouldAutoAdvanceZokoEpisode('progress', true, true, true)).toBe(false);
  });
});
