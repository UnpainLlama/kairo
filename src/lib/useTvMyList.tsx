import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAccountScope } from '../hooks/useAccountScope';
import type { MediaSummary } from './media';
import {
  readTvShowLibrary,
  updateTvShowLibraryEntry,
  TV_SHOW_LIBRARY_CHANGE,
  type TvShowLibraryPatch,
  type TvShowLibraryStatus,
} from './tvShowLibraryStorage';

type SavedTvShow = { status: TvShowLibraryStatus | null; isFavorite: boolean };
type RemoteRow = { providerId: string; externalId: string; status: TvShowLibraryStatus | null; isFavorite: boolean | number };

export type TvMyListApi = {
  ready: boolean;
  busy: boolean;
  error: string;
  retry: () => void;
  get: (show: Pick<MediaSummary, 'mediaType' | 'providerId' | 'externalId'>) => SavedTvShow;
  update: (show: MediaSummary, patch: TvShowLibraryPatch) => Promise<void>;
};

const NONE: SavedTvShow = { status: null, isFavorite: false };
const key = (show: Pick<MediaSummary, 'mediaType' | 'providerId' | 'externalId'>) =>
  show.mediaType + ':' + show.providerId + ':' + show.externalId;

const Ctx = createContext<TvMyListApi>({
  ready: false, busy: false, error: '', retry: () => undefined,
  get: () => NONE, update: async () => undefined,
});

export const useTvMyList = () => useContext(Ctx);

/** Account-scoped TV show watchlist, isolated from movie IDs and movie-library storage. */
export function TvMyListProvider({ children }: { children: ReactNode }) {
  const { accountId, resolved, error: accountError, retry } = useAccountScope();
  const [saved, setSaved] = useState<Map<string, SavedTvShow>>(new Map());
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!resolved || accountError) { setReady(false); return; }
    let active = true;
    setReady(false);
    setError('');
    const fromLocal = () => {
      const map = new Map<string, SavedTvShow>();
      readTvShowLibrary(accountId).forEach(entry => map.set(key(entry), {
        status: entry.status, isFavorite: entry.isFavorite,
      }));
      return map;
    };
    const onChange = () => {
      if (!active) return;
      const local = fromLocal();
      setSaved(previous => {
        const next = new Map(previous);
        local.forEach((entry, id) => {
          if (entry.status !== null || entry.isFavorite) next.set(id, entry);
        });
        return next;
      });
    };
    window.addEventListener(TV_SHOW_LIBRARY_CHANGE, onChange);

    if (!accountId) {
      setSaved(fromLocal());
      setReady(true);
      return () => { active = false; window.removeEventListener(TV_SHOW_LIBRARY_CHANGE, onChange); };
    }

    fetch('/api/v1/me/tv/library', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    })
      .then(async response => {
        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload?.success || !Array.isArray(payload?.data?.items)) {
          throw new Error(payload?.error?.message ?? 'Could not load your TV list.');
        }
        if (!active) return;
        const map = new Map<string, SavedTvShow>();
        (payload.data.items as RemoteRow[])
          .filter(row => row.providerId === 'tmdb' && /^\d{1,12}$/.test(row.externalId))
          .forEach(row => map.set('tv:' + row.providerId + ':' + row.externalId, {
            status: row.status, isFavorite: row.isFavorite === true || Number(row.isFavorite) === 1,
          }));
        setSaved(map);
        setReady(true);
      })
      .catch(caught => {
        if (active) {
          setSaved(fromLocal());
          setError(caught instanceof Error ? caught.message : 'Could not load your TV list.');
          setReady(true);
        }
      });
    return () => { active = false; window.removeEventListener(TV_SHOW_LIBRARY_CHANGE, onChange); };
  }, [accountId, resolved, accountError, reload]);

  const get = useCallback((show: Pick<MediaSummary, 'mediaType' | 'providerId' | 'externalId'>) =>
    show.mediaType === 'tv' ? saved.get(key(show)) ?? NONE : NONE, [saved]);

  const update = useCallback(async (show: MediaSummary, patch: TvShowLibraryPatch) => {
    if (show.mediaType !== 'tv' || !resolved || accountError || !ready || busy) return;
    const current = saved.get(key(show)) ?? NONE;
    const status = patch.status === undefined ? current.status : patch.status;
    const isFavorite = patch.isFavorite === undefined ? current.isFavorite : patch.isFavorite;
    setBusy(true);
    setError('');
    try {
      if (accountId) {
        const response = await fetch('/api/v1/me/tv/library', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
          body: JSON.stringify({ providerId: show.providerId, externalId: show.externalId, status, isFavorite }),
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload?.success) throw new Error(payload?.error?.message ?? 'Could not save this TV show.');
      }
      updateTvShowLibraryEntry(accountId, show, { status, isFavorite });
      setSaved(previous => {
        const next = new Map(previous);
        const id = key(show);
        if (status === null && !isFavorite) next.delete(id);
        else next.set(id, { status, isFavorite });
        return next;
      });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not save this TV show.');
    } finally {
      setBusy(false);
    }
  }, [accountId, accountError, busy, ready, resolved, saved]);

  const value = useMemo<TvMyListApi>(() => ({
    ready: ready && !accountError && !error,
    busy,
    error,
    retry: () => { retry(); setReload(value => value + 1); },
    get,
    update,
  }), [accountError, busy, error, get, ready, retry, update]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
