import { describe, expect, it } from 'vitest';
import { mapTmdbTrailers } from './trailers';

describe('shared TMDB trailer mapper', () => {
  it('accepts only valid YouTube trailers and teasers with consistent ranking', () => {
    const trailers = mapTmdbTrailers({ results: [
      { id: 'new-teaser', key: 'Teaser12345', site: 'YouTube', type: 'Teaser', name: 'New teaser', official: false, published_at: '2025-02-01T00:00:00.000Z' },
      { id: 'old-official-teaser', key: 'Official123', site: 'YouTube', type: 'Teaser', name: 'Official teaser', official: true, published_at: '2020-01-01T00:00:00.000Z' },
      { id: 'old-trailer', key: 'Trailer12345', site: 'YouTube', type: 'Trailer', name: 'Older trailer', official: false, published_at: '2023-01-01T00:00:00.000Z' },
      { id: 'new-official-trailer', key: 'OfficialTR1', site: 'YouTube', type: 'Trailer', name: 'Official trailer', official: true, published_at: '2024-01-01T00:00:00.000Z' },
      { id: 'vimeo', key: 'Video123456', site: 'Vimeo', type: 'Trailer', name: 'External host', official: true },
      { id: 'javascript', key: 'javascript:alert(1)', site: 'YouTube', type: 'Trailer', name: 'Unsafe key', official: true },
      { id: 'wrong-type', key: 'Other123456', site: 'YouTube', type: 'Behind the Scenes', name: 'Other video', official: true },
    ] });

    expect(trailers.map(item => item.id)).toEqual([
      'new-official-trailer',
      'old-official-teaser',
      'old-trailer',
      'new-teaser',
    ]);
    expect(trailers[0]).toMatchObject({
      key: 'OfficialTR1',
      official: true,
      type: 'Trailer',
      publishedAt: '2024-01-01',
    });
  });

  it('rejects malformed records and keys, and normalizes missing optional values', () => {
    const trailers = mapTmdbTrailers({ results: [
      null,
      'not an object',
      { site: 'YouTube', type: 'Trailer', key: 'short' },
      { site: 'YouTube', type: 'Trailer', key: 'A'.repeat(21) },
      { site: 'YouTube', type: 'Trailer', key: 'Valid_123', name: '   ', published_at: 'not-a-date' },
      { site: 'YouTube', type: 'Teaser', key: 'Valid-123' },
    ] });

    expect(trailers).toEqual([
      {
        id: 'Valid_123',
        name: 'Official trailer',
        key: 'Valid_123',
        publishedAt: null,
        official: false,
        type: 'Trailer',
      },
      {
        id: 'Valid-123',
        name: 'Teaser',
        key: 'Valid-123',
        publishedAt: null,
        official: false,
        type: 'Teaser',
      },
    ]);
  });

  it('caps results at eight and handles missing video metadata', () => {
    const results = Array.from({ length: 12 }, (_, index) => ({
      id: String(index),
      key: 'Video' + String(index).padStart(6, '0'),
      site: 'YouTube',
      type: 'Trailer',
      name: 'Trailer ' + index,
    }));

    expect(mapTmdbTrailers({ results })).toHaveLength(8);
    expect(mapTmdbTrailers(undefined)).toEqual([]);
    expect(mapTmdbTrailers({})).toEqual([]);
  });
});
