/** Shared TMDB trailer mapping keeps Movie and TV validation/ranking identical. */
export type MediaTrailer = {
  id: string;
  name: string;
  key: string;
  publishedAt: string | null;
  official: boolean;
  type: 'Trailer' | 'Teaser';
};

type UnknownRecord = Record<string, unknown>;

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function nonEmptyString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Maps the TMDB videos response to safe, YouTube-only trailer metadata.
 * The embed host is deliberately chosen by the client; provider-supplied URLs
 * are never accepted or returned.
 */
export function mapTmdbTrailers(raw: unknown): MediaTrailer[] {
  const block = isRecord(raw) ? raw : {};
  const results = Array.isArray(block.results) ? block.results : [];

  return results.flatMap((item): MediaTrailer[] => {
    if (!isRecord(item) || item.site !== 'YouTube' ||
        (item.type !== 'Trailer' && item.type !== 'Teaser') ||
        typeof item.key !== 'string' || !/^[A-Za-z0-9_-]{6,20}$/.test(item.key)) {
      return [];
    }

    const published = nonEmptyString(item.published_at);
    const publishedAt = published && Number.isFinite(Date.parse(published))
      ? published.slice(0, 10)
      : null;
    const type = item.type;

    return [{
      id: nonEmptyString(item.id) ?? item.key,
      name: nonEmptyString(item.name) ?? (type === 'Trailer' ? 'Official trailer' : 'Teaser'),
      key: item.key,
      publishedAt,
      official: item.official === true,
      type,
    }];
  }).sort((a, b) =>
    Number(b.official) - Number(a.official) ||
    Number(b.type === 'Trailer') - Number(a.type === 'Trailer') ||
    (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''),
  ).slice(0, 8);
}
