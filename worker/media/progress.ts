export type TvEpisodeProgressInput = {
  providerId: 'tmdb';
  externalId: string;
  seasonNumber: number;
  episodeNumber: number;
  currentTime: number;
  duration: number;
  completed: boolean;
  updatedAt: number;
};

/** Validate untrusted TV episode progress before it reaches the account-scoped D1 table. */
export function parseTvEpisodeProgressInput(value: unknown, now = Date.now()): TvEpisodeProgressInput | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const providerId = typeof row.providerId === 'string' ? row.providerId.trim().toLowerCase() : '';
  const externalId = typeof row.externalId === 'string' ? row.externalId.trim() : '';
  const seasonNumber = row.seasonNumber;
  const episodeNumber = row.episodeNumber;
  const currentTime = row.currentTime;
  const duration = row.duration;
  const completed = row.completed;
  const updatedAt = row.updatedAt === undefined ? now : row.updatedAt;

  if (
    providerId !== 'tmdb' ||
    !/^[1-9]\d{0,11}$/.test(externalId) ||
    typeof seasonNumber !== 'number' || !Number.isInteger(seasonNumber) || seasonNumber < 0 || seasonNumber > 999 ||
    typeof episodeNumber !== 'number' || !Number.isInteger(episodeNumber) || episodeNumber < 0 || episodeNumber > 9999 ||
    typeof currentTime !== 'number' || !Number.isFinite(currentTime) || currentTime < 0 ||
    typeof duration !== 'number' || !Number.isFinite(duration) || duration <= 0 || duration > 108000 ||
    (completed !== undefined && typeof completed !== 'boolean') ||
    typeof updatedAt !== 'number' || !Number.isSafeInteger(updatedAt) || updatedAt <= 0 || updatedAt > now + 30000 ||
    currentTime > duration + 30
  ) return null;

  return {
    providerId: 'tmdb',
    externalId,
    seasonNumber,
    episodeNumber,
    currentTime: completed === true ? duration : Math.min(currentTime, duration),
    duration,
    completed: completed === true,
    updatedAt,
  };
}
