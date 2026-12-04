export type LiveTvChannel = {
  id: string;
  name: string;
  regionCode: string;
  region: string;
  enabled: boolean;
  resolver?: string;
  route?: string;
  group?: string;
  xmltvId?: string;
  options?: string[];
};

export type LiveTvRegion = {
  id: string;
  name: string;
  order: number;
  total: number;
  enabled: number;
  disabled: number;
};

export type LiveTvHealth = {
  service: string;
  status: string;
  environment: string;
  total: number;
  enabled: number;
  disabled: number;
  regions: number;
  televisionTotal: number;
  televisionEnabled: number;
  excludedRadioEntries: number;
  portedResolverCallbacks: number;
  televisionEnabledWithPortedAdapters: number;
};

export type LiveTvAdapter = {
  resolver: string;
  provider: string;
  channelsUsingResolver: number;
};

type ApiEnvelope<T> = {
  success: boolean;
  data?: T;
  error?: { code?: string; message?: string };
  meta?: Record<string, unknown>;
};

export class LiveTvApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code = "LIVE_TV_API_ERROR",
  ) {
    super(message);
    this.name = "LiveTvApiError";
  }
}

async function get<T>(path: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: "GET",
      credentials: "same-origin",
      headers: { Accept: "application/json" },
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new LiveTvApiError("Live TV could not reach Kairo. Check your connection and retry.", 0, "NETWORK_ERROR");
  }

  let payload: ApiEnvelope<T> | null = null;
  try {
    payload = (await response.json()) as ApiEnvelope<T>;
  } catch {
    payload = null;
  }

  if (!response.ok || !payload?.success || payload.data === undefined) {
    throw new LiveTvApiError(
      payload?.error?.message ?? `Live TV request failed (${response.status}).`,
      response.status,
      payload?.error?.code ?? "INVALID_RESPONSE",
    );
  }

  return payload.data;
}

export const liveTvApi = {
  health: (signal?: AbortSignal) => get<LiveTvHealth>("/api/live-tv/health", signal),
  regions: (signal?: AbortSignal) => get<LiveTvRegion[]>("/api/live-tv/regions", signal),
  channels: (signal?: AbortSignal) => get<LiveTvChannel[]>("/api/live-tv/channels?enabled=true&limit=500", signal),
  adapters: (signal?: AbortSignal) => get<{ supported: LiveTvAdapter[]; inventory: LiveTvAdapter[] }>("/api/live-tv/adapters", signal),
};

export function channelKey(regionCode: string, channelId: string): string {
  return `${regionCode.toLowerCase()}:${channelId}`;
}
