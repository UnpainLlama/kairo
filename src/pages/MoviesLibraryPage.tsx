import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAccountScope } from '../hooks/useAccountScope';
import { apiGet } from '../lib/api';
import { readMovieLibrary, removeMovieFromLibrary } from '../lib/movieLibraryStorage';
import { readMovieProgress, writeMovieProgress } from '../lib/movieProgressStorage';
import type { MovieDetail, MovieProgressEntry, MovieSummary, MovieWatchProgress } from '../lib/movies';
import type { MediaDetail, MediaSummary } from '../lib/media';
import { cacheTvShowSummary, readTvShowLibrary, removeTvShowFromLibrary } from '../lib/tvShowLibraryStorage';
import { mergeMediaLibraryItems } from '../lib/mediaLibrary';
import { useTvMyList } from '../lib/useTvMyList';
import { MyListProvider, useMyList } from '../lib/useMyList';
import MovieCard, { GridSkeleton } from '../components/MovieCard';
import { MediaCard } from '../components/MediaCard';
import { TitleModal } from '../components/TitleDetail';
import '../styles-netflix.css';

type Filter = 'all' | 'continue' | 'watchlist' | 'watched' | 'liked';
type LibraryMovie = MovieSummary & { mediaType: 'movie'; updatedAt: number };
type LibraryTvShow = MediaSummary & { mediaType: 'tv'; updatedAt: number };
type LibraryItem = LibraryMovie | LibraryTvShow;
type RemoteEntry = { providerId: string; externalId: string; updatedAt?: number };
type TvRemoteEntry = { providerId: string; externalId: string; updatedAt?: number };
type RemoteProgress = RemoteEntry & {
  currentTime: number;
  duration: number;
  completed: boolean | number;
  updatedAt: number;
};

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'continue', label: 'Continue Watching' },
  { id: 'watchlist', label: 'My List' },
  { id: 'watched', label: 'Watched' },
  { id: 'liked', label: 'Liked' },
];

function summaryOf(movie: MovieDetail): MovieSummary {
  return {
    providerId: movie.providerId, externalId: movie.externalId, title: movie.title, originalTitle: movie.originalTitle,
    overview: movie.overview, releaseDate: movie.releaseDate, releaseYear: movie.releaseYear, originalLanguage: movie.originalLanguage,
    posterUrl: movie.posterUrl, backdropUrl: movie.backdropUrl, voteAverage: movie.voteAverage, voteCount: movie.voteCount,
    popularity: movie.popularity, adult: movie.adult,
  };
}

function progressOf(row: RemoteProgress): MovieWatchProgress | null {
  const currentTime = Number(row.currentTime);
  const duration = Number(row.duration);
  const updatedAt = Number(row.updatedAt);
  if (!Number.isFinite(currentTime) || currentTime < 0 || !Number.isFinite(duration) || duration <= 0 || !Number.isFinite(updatedAt)) return null;
  const completed = row.completed === true || Number(row.completed) === 1;
  return { currentTime: completed ? duration : Math.min(currentTime, duration), duration, completed, updatedAt };
}

function identity(entry: RemoteEntry): string {
  return entry.providerId + ':' + entry.externalId;
}

async function loadRemoteTvShows(
  items: TvRemoteEntry[],
  signal: AbortSignal,
  cached: MediaSummary[],
): Promise<{ shows: MediaSummary[]; missing: number }> {
  const unique = new Map<string, TvRemoteEntry>();
  items.filter(item => item.providerId === 'tmdb' && /^\d{1,12}$/.test(item.externalId))
    .forEach(item => unique.set(identity(item), item));
  const refs = [...unique.values()].slice(0, 100);
  const cachedById = new Map(cached.map(item => [identity(item), item]));
  const shows: MediaSummary[] = [];
  for (let offset = 0; offset < refs.length; offset += 8) {
    const loaded = await Promise.all(refs.slice(offset, offset + 8).map(async ref => {
      const saved = cachedById.get(identity(ref));
      if (saved) return saved;
      try {
        return await apiGet<MediaDetail>('/media/tv/' + encodeURIComponent(ref.externalId), signal);
      } catch {
        return null;
      }
    }));
    shows.push(...loaded.filter((show): show is MediaSummary => show !== null));
    if (signal.aborted) break;
  }
  return { shows, missing: refs.length - shows.length };
}

async function loadRemoteMovies(items: RemoteEntry[], signal: AbortSignal, cached: MovieProgressEntry[]): Promise<{ movies: MovieSummary[]; missing: number }> {
  const unique = new Map<string, RemoteEntry>();
  items.filter(item => item.providerId === 'tmdb' && /^\d{1,12}$/.test(item.externalId)).forEach(item => unique.set(identity(item), item));
  const refs = [...unique.values()].slice(0, 100);
  const cachedById = new Map(cached.map(item => [identity(item), item]));
  const movies: MovieSummary[] = [];
  for (let offset = 0; offset < refs.length; offset += 8) {
    const loaded = await Promise.all(refs.slice(offset, offset + 8).map(async ref => {
      const saved = cachedById.get(identity(ref));
      if (saved) return saved;
      try {
        return summaryOf(await apiGet<MovieDetail>('/movies/' + encodeURIComponent(ref.externalId), signal));
      } catch {
        return null;
      }
    }));
    movies.push(...loaded.filter((movie): movie is MovieSummary => movie !== null));
    if (signal.aborted) break;
  }
  return { movies, missing: refs.length - movies.length };
}

function LibraryGrid({
  items,
  onRemoveMovie,
  onRemoveTvShow,
}: {
  items: LibraryItem[];
  onRemoveMovie: (movie: LibraryMovie) => void;
  onRemoveTvShow: (show: LibraryTvShow) => void;
}) {
  return (
    <div className="nf-grid" role="list">
      {items.map(item => (
        <div role="listitem" className="nf-gcell" key={item.mediaType + ':' + item.providerId + ':' + item.externalId}>
          {item.mediaType === 'movie'
            ? <MovieCard movie={item} onRemove={() => onRemoveMovie(item)} />
            : <MediaCard media={item} onRemove={() => onRemoveTvShow(item)} />}
        </div>
      ))}
    </div>
  );
}

function LibraryContent() {
  const { accountId, resolved, error, retry } = useAccountScope();
  const list = useMyList();
  const tvList = useTvMyList();
  const [movies, setMovies] = useState<LibraryMovie[]>([]);
  const [tvShows, setTvShows] = useState<LibraryTvShow[]>([]);
  const [tvLoading, setTvLoading] = useState(true);
  const [tvLoadError, setTvLoadError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    if (!resolved || error) return;
    const controller = new AbortController();
    setMovies([]);
    setLoading(true);
    setLoadError('');

    const load = async () => {
      try {
        if (!accountId) {
          const saved = readMovieLibrary(null);
          const progress = readMovieProgress(null);
          const merged = new Map<string, LibraryMovie>();
          saved.forEach(movie => merged.set(identity(movie), {
            ...movie,
            mediaType: 'movie',
            updatedAt: movie.updatedAt,
          }));
          progress.forEach(entry => {
            const previous = merged.get(identity(entry));
            merged.set(identity(entry), {
              ...(previous ?? { ...entry, mediaType: 'movie' as const, updatedAt: 0 }),
              watchProgress: entry.watchProgress,
              updatedAt: Math.max(previous?.updatedAt ?? 0, entry.watchProgress.updatedAt),
            });
          });
          if (!controller.signal.aborted) setMovies([...merged.values()]);
          return;
        }

        const [libraryResponse, progressResponse] = await Promise.all([
          fetch('/api/v1/me/movies/library', { credentials: 'same-origin', headers: { Accept: 'application/json' }, cache: 'no-store', signal: controller.signal }).catch(() => null),
          fetch('/api/v1/me/movies/progress', { credentials: 'same-origin', headers: { Accept: 'application/json' }, cache: 'no-store', signal: controller.signal }).catch(() => null),
        ]);
        let libraryRefs: RemoteEntry[] = [];
        let libraryError = '';
        if (libraryResponse?.ok) {
          const libraryPayload = await libraryResponse.json().catch(() => null);
          if (libraryPayload?.success && Array.isArray(libraryPayload?.data?.items)) {
            libraryRefs = libraryPayload.data.items as RemoteEntry[];
          } else {
            libraryError = libraryPayload?.error?.message ?? 'Your saved Movies list could not be refreshed.';
          }
        } else {
          libraryError = 'Your saved Movies list could not be reached. Playback history is still shown when available.';
        }

        const localProgress = readMovieProgress(accountId);
        let progressRows: RemoteProgress[] = [];
        let partialProgressError = '';
        if (progressResponse?.ok) {
          const payload = await progressResponse.json().catch(() => null);
          if (payload?.success && Array.isArray(payload?.data?.items)) {
            progressRows = (payload.data.items as RemoteProgress[]).filter(row => row.providerId === 'tmdb' && /^\d{1,12}$/.test(row.externalId));
          } else {
            partialProgressError = 'Playback progress could not be refreshed. Showing locally cached progress.';
          }
        } else {
          partialProgressError = 'Playback progress could not be refreshed. Showing locally cached progress.';
        }

        const updatedAtById = new Map<string, number>();
        libraryRefs.forEach(row => updatedAtById.set(identity(row), Number(row.updatedAt) || 0));
        const progressById = new Map(localProgress.map(entry => [identity(entry), entry.watchProgress]));
        localProgress.forEach(entry => updatedAtById.set(identity(entry), Math.max(updatedAtById.get(identity(entry)) ?? 0, entry.watchProgress.updatedAt)));
        progressRows.forEach(row => {
          const id = identity(row);
          const progress = progressOf(row);
          if (!progress) return;
          const previous = progressById.get(id);
          updatedAtById.set(id, Math.max(updatedAtById.get(id) ?? 0, progress.updatedAt));
          if (!previous || previous.updatedAt <= progress.updatedAt) {
            progressById.set(id, progress);
            const cached = localProgress.find(entry => identity(entry) === id);
            if (cached) writeMovieProgress(accountId, cached, progress);
          }
        });
        const refs = [
          ...libraryRefs,
          ...progressRows,
          ...localProgress,
        ];
        const result = await loadRemoteMovies(refs, controller.signal, localProgress);
        if (controller.signal.aborted) return;
        const enriched: LibraryMovie[] = result.movies.map(movie => {
          const progress = progressById.get(identity(movie));
          return {
            ...movie,
            mediaType: 'movie',
            updatedAt: Math.max(updatedAtById.get(identity(movie)) ?? 0, progress?.updatedAt ?? 0),
            ...(progress ? { watchProgress: progress } : {}),
          };
        });
        enriched.forEach(movie => {
          if (movie.watchProgress) writeMovieProgress(accountId, movie, movie.watchProgress);
        });
        setMovies(enriched);
        const messages = [
          libraryError,
          result.missing > 0 ? result.missing + ' saved or watched title(s) could not be loaded right now.' : '',
          partialProgressError,
        ].filter(Boolean);
        if (messages.length) setLoadError(messages.join(' '));
      } catch (caught) {
        if (!controller.signal.aborted) setLoadError(caught instanceof Error ? caught.message : 'Could not load your Movies list.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, [accountId, resolved, error]);

  useEffect(() => {
    if (!resolved || error) return;
    const controller = new AbortController();
    setTvShows([]);
    setTvLoading(true);
    setTvLoadError('');
    const load = async () => {
      const cached = readTvShowLibrary(accountId);
      let refs: TvRemoteEntry[] = cached.map(show => ({ providerId: show.providerId, externalId: show.externalId, updatedAt: show.updatedAt }));
      let sourceError = '';
      if (accountId) {
        const response = await fetch('/api/v1/me/tv/library', {
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
          cache: 'no-store',
          signal: controller.signal,
        }).catch(() => null);
        if (response?.ok) {
          const payload = await response.json().catch(() => null);
          if (payload?.success && Array.isArray(payload?.data?.items)) {
            refs = payload.data.items as TvRemoteEntry[];
          } else {
            sourceError = payload?.error?.message ?? 'Your saved TV list could not be refreshed.';
          }
        } else {
          sourceError = 'Your saved TV list could not be reached. Showing locally cached titles when available.';
        }
        if (sourceError) refs = cached.map(show => ({ providerId: show.providerId, externalId: show.externalId, updatedAt: show.updatedAt }));
      }
      const result = await loadRemoteTvShows(refs, controller.signal, cached);
      if (controller.signal.aborted) return;
      const cachedById = new Map(cached.map(show => [identity(show), show]));
      const updatedAtById = new Map(refs.map(show => [identity(show), Number(show.updatedAt) || 0]));
      const enriched: LibraryTvShow[] = result.shows.map(show => ({
        ...show,
        mediaType: 'tv',
        updatedAt: Math.max(updatedAtById.get(identity(show)) ?? 0, cachedById.get(identity(show))?.updatedAt ?? 0),
      }));
      enriched.forEach(show => cacheTvShowSummary(accountId, show));
      setTvShows(enriched);
      const messages = [
        sourceError,
        result.missing > 0 ? result.missing + ' saved TV show(s) could not be loaded right now.' : '',
      ].filter(Boolean);
      if (messages.length) setTvLoadError(messages.join(' '));
    };
    void load()
      .catch(caught => {
        if (!controller.signal.aborted) setTvLoadError(caught instanceof Error ? caught.message : 'Could not load your TV list.');
      })
      .finally(() => { if (!controller.signal.aborted) setTvLoading(false); });
    return () => controller.abort();
  }, [accountId, resolved, error]);

  const removeTvShow = async (show: LibraryTvShow) => {
    setTvLoadError('');
    try {
      if (accountId) {
        const response = await fetch('/api/v1/me/tv/library/tmdb/' + encodeURIComponent(show.externalId), {
          method: 'DELETE', credentials: 'same-origin', headers: { Accept: 'application/json' },
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload?.success) {
          throw new Error(payload?.error?.message ?? 'Could not remove this TV show from your list.');
        }
      }
      removeTvShowFromLibrary(accountId, show.externalId);
      setTvShows(current => current.filter(item => identity(item) !== identity(show)));
    } catch (caught) {
      setTvLoadError(caught instanceof Error ? caught.message : 'Could not remove this TV show.');
    }
  };

  const removeMovie = async (movie: LibraryMovie) => {
    setLoadError('');
    try {
      if (accountId) {
        const libraryResponse = await fetch('/api/v1/me/movies/library/tmdb/' + encodeURIComponent(movie.externalId), {
          method: 'DELETE', credentials: 'same-origin', headers: { Accept: 'application/json' },
        });
        const libraryPayload = await libraryResponse.json().catch(() => null);
        if (!libraryResponse.ok || !libraryPayload?.success) {
          throw new Error(libraryPayload?.error?.message ?? 'Could not remove this movie from your list.');
        }
      }
      // Removing a title from My List must not erase its independent playback history.
      removeMovieFromLibrary(accountId, movie.providerId, movie.externalId);
      setMovies(current => current.filter(item => identity(item) !== identity(movie) || Boolean(item.watchProgress)));
    } catch (caught) {
      setLoadError(caught instanceof Error ? caught.message : 'Could not remove this movie.');
    }
  };

  const saved = useMemo(() => movies.filter(movie => {
    const state = list.get(movie);
    return state.status !== null || state.isFavorite || Boolean(movie.watchProgress);
  }), [movies, list]);
  const visible = useMemo(() => saved.filter(movie => {
    const state = list.get(movie);
    const progress = movie.watchProgress;
    if (filter === 'watchlist') return state.status === 'watchlist';
    if (filter === 'watched') return state.status === 'watched' || progress?.completed === true;
    if (filter === 'liked') return state.isFavorite;
    if (filter === 'continue') return Boolean(progress && !progress.completed && progress.currentTime >= 5);
    return true;
  }), [saved, filter, list]);
  const tvSaved = useMemo(() => tvShows.filter(show => {
    const state = tvList.get(show);
    return state.status !== null || state.isFavorite;
  }), [tvShows, tvList]);
  const tvVisible = useMemo(() => tvSaved.filter(show => {
    const state = tvList.get(show);
    if (filter === 'watchlist') return state.status === 'watchlist';
    if (filter === 'watched') return state.status === 'watched';
    if (filter === 'liked') return state.isFavorite;
    if (filter === 'continue') return false;
    return true;
  }), [tvSaved, filter, tvList]);
  const visibleItems = useMemo(() => mergeMediaLibraryItems([...visible, ...tvVisible]), [visible, tvVisible]);

  return (
    <div className="nf nf-bleed nf-page">
      <header className="nf-page-head">
        <h1>My List</h1>
        <div className="nf-chips" role="group" aria-label="Filter your titles">
          {FILTERS.map(item => <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => setFilter(item.id)}>{item.label}</button>)}
        </div>
      </header>

      {error && (
        <div className="nf-message" role="alert">
          <h2>Something went wrong</h2>
          <p>We could not verify your account, so your list is locked.</p>
          <button type="button" className="nf-btn play" onClick={retry}>Try again</button>
        </div>
      )}
      {(!resolved && !error) || ((loading || tvLoading) && !error) ? <GridSkeleton count={12} /> : null}
      {list.error && <p className="nf-detail-note" role="alert">{list.error} <button type="button" onClick={list.retry}>Retry</button></p>}
      {loadError && <p className="nf-detail-note" role="alert">{loadError}</p>}
      {tvLoadError && <p className="nf-detail-note" role="alert">{tvLoadError}</p>}
      {tvList.error && <p className="nf-detail-note" role="alert">{tvList.error} <button type="button" onClick={tvList.retry}>Retry</button></p>}

      {resolved && !error && !loading && !tvLoading && visibleItems.length > 0 && (
        <LibraryGrid
          items={visibleItems}
          onRemoveMovie={movie => void removeMovie(movie)}
          onRemoveTvShow={show => void removeTvShow(show)}
        />
      )}
      {resolved && !error && !loading && !tvLoading && !loadError && !tvLoadError && visible.length === 0 && tvVisible.length === 0 && (
        <div className="nf-message">
          <h2>{saved.length === 0 && tvSaved.length === 0 ? "You haven't added or watched any titles yet." : 'Nothing here yet.'}</h2>
          <p>{saved.length === 0 && tvSaved.length === 0 ? 'Add titles to My List or start watching to keep them here.' : 'Pick another filter, or browse more titles.'}</p>
          <Link to="/movies" className="nf-btn play">Browse titles</Link>
        </div>
      )}
    </div>
  );
}

export default function MoviesLibraryPage() {
  return (
    <MyListProvider>
      <LibraryContent />
      <TitleModal />
    </MyListProvider>
  );
}
