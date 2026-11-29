export type AnimeApiEnvelope<T> = {
  success: boolean;
  data?: T;
  error?: {
    code?: string;
    message?: string;
  };
};

export class AnimeApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'AnimeApiError';
  }
}

/**
 * Calls only the same-origin Anime API boundary.
 * Provider URLs and Miruro response details stay inside the Anime Worker adapter.
 */
export async function animeApiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const response = await fetch(`/api/anime${normalizedPath}`, {
    method: 'GET',
    credentials: 'same-origin',
    headers: { Accept: 'application/json' },
    cache: 'no-store',
    signal,
  });

  const payload = await response.json().catch(() => null) as AnimeApiEnvelope<T> | null;
  if (!response.ok || !payload?.success || payload.data === undefined) {
    throw new AnimeApiError(
      response.status,
      payload?.error?.code ?? 'ANIME_API_ERROR',
      payload?.error?.message ?? `Anime request failed (${response.status}).`,
    );
  }

  return payload.data;
}
