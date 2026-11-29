import { useEffect, useState } from "react";
import { animeApiGet, AnimeApiError } from "../lib/api";

export type AnimeRequestState<T> = { data: T | null; loading: boolean; error: string | null };

export function useAnimeData<T>(path: string | null): AnimeRequestState<T> {
  const [state, setState] = useState<AnimeRequestState<T>>({ data: null, loading: Boolean(path), error: null });
  useEffect(() => {
    if (!path) { setState({ data: null, loading: false, error: null }); return; }
    const controller = new AbortController();
    setState((current) => ({ ...current, loading: true, error: null }));
    animeApiGet<T>(path, controller.signal).then((data) => setState({ data, loading: false, error: null })).catch((cause: unknown) => {
      if (controller.signal.aborted) return;
      setState((current) => ({ ...current, loading: false, error: cause instanceof AnimeApiError ? cause.message : "Unable to load anime data right now." }));
    });
    return () => controller.abort();
  }, [path]);
  return state;
}
