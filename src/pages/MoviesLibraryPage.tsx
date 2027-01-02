import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAccountScope } from '../hooks/useAccountScope';
import { apiGet } from '../lib/api';
import { readMovieLibrary, removeMediaFromLibrary } from '../lib/movieLibraryStorage';
import { readMovieProgress, writeMovieProgress } from '../lib/movieProgressStorage';
import { loadTvEpisodeProgress } from '../lib/tvEpisodeProgress';
import type { MovieDetail, MovieWatchProgress } from '../lib/movies';
import type { TvEpisodeProgressEntry } from '../lib/tvEpisodeProgressStorage';
import type { MediaDetail, MediaSummary } from '../lib/media';
import { MyListProvider, useMyList } from '../lib/useMyList';
import { GridSkeleton } from '../components/MovieCard';
import { MediaGrid } from '../components/MediaCard';
import TvEpisodeProgressRail from '../components/TvEpisodeProgressRail';
import { TitleModal } from '../components/TitleDetail';
import '../styles-netflix.css';
import { clearAnimeWatchHistory, readAnimeLocalActivity, removeAnimeLiked, removeAnimeSaved, type AnimeWatchHistoryEntry, type SavedAnimeEntry } from '../lib/animeLocalActivity';

type Filter = 'all' | 'continue' | 'watchlist' | 'watched' | 'liked' | 'history';
type MediaRef = { mediaType?: 'movie' | 'tv'; providerId: string; externalId: string };
type RemoteProgress = MediaRef & {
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
  { id: 'history', label: 'History' },
];

function mediaTypeOf(item: MediaRef): 'movie' | 'tv' {
  return item.mediaType === 'tv' ? 'tv' : 'movie';
}

function identity(item: MediaRef): string {
  return mediaTypeOf(item) + ':' + item.providerId + ':' + item.externalId;
}

function movieSummaryOf(movie: MovieDetail): MediaSummary {
  return {
    mediaType: 'movie',
    providerId: 'tmdb',
    externalId: movie.externalId,
    title: movie.title,
    originalTitle: movie.originalTitle,
    overview: movie.overview,
    releaseDate: movie.releaseDate,
    releaseYear: movie.releaseYear,
    originalLanguage: movie.originalLanguage,
    posterUrl: movie.posterUrl,
    backdropUrl: movie.backdropUrl,
    voteAverage: movie.voteAverage,
    voteCount: movie.voteCount,
    popularity: movie.popularity,
    adult: movie.adult,
  };
}

function tvSummaryOf(show: MediaDetail): MediaSummary {
  return {
    mediaType: 'tv',
    providerId: 'tmdb',
    externalId: show.externalId,
    title: show.title,
    originalTitle: show.originalTitle,
    overview: show.overview,
    releaseDate: show.releaseDate,
    releaseYear: show.releaseYear,
    originalLanguage: show.originalLanguage,
    posterUrl: show.posterUrl,
    backdropUrl: show.backdropUrl,
    voteAverage: show.voteAverage,
    voteCount: show.voteCount,
    popularity: show.popularity,
    adult: show.adult,
  };
}

function progressOf(row: RemoteProgress): MovieWatchProgress | null {
  const currentTime = Number(row.currentTime);
  const duration = Number(row.duration);
  const updatedAt = Number(row.updatedAt);
  if (!Number.isFinite(currentTime) || currentTime < 0 ||
      !Number.isFinite(duration) || duration <= 0 || !Number.isFinite(updatedAt)) return null;
  const completed = row.completed === true || Number(row.completed) === 1;
  return { currentTime: completed ? duration : Math.min(currentTime, duration), duration, completed, updatedAt };
}

async function loadRemoteMedia(
  items: MediaRef[],
  signal: AbortSignal,
  cached: MediaSummary[],
): Promise<{ items: MediaSummary[]; missing: number }> {
  const unique = new Map<string, MediaRef>();
  items.filter(item => item.providerId === 'tmdb' && /^[1-9][0-9]{0,11}$/.test(item.externalId))
    .forEach(item => unique.set(identity(item), { ...item, mediaType: mediaTypeOf(item) }));
  const refs = [...unique.values()].slice(0, 200);
  const cachedById = new Map(cached.map(item => [identity(item), item]));
  const itemsLoaded: MediaSummary[] = [];
  for (let offset = 0; offset < refs.length; offset += 8) {
    const loaded = await Promise.all(refs.slice(offset, offset + 8).map(async ref => {
      const saved = cachedById.get(identity(ref));
      if (saved) return saved;
      try {
        return mediaTypeOf(ref) === 'tv'
          ? tvSummaryOf(await apiGet<MediaDetail>('/media/tv/' + encodeURIComponent(ref.externalId), signal))
          : movieSummaryOf(await apiGet<MovieDetail>('/movies/' + encodeURIComponent(ref.externalId), signal));
      } catch {
        return null;
      }
    }));
    itemsLoaded.push(...loaded.filter((item): item is MediaSummary => item !== null));
    if (signal.aborted) break;
  }
  return { items: itemsLoaded, missing: refs.length - itemsLoaded.length };
}

function LibraryContent() {
  const { accountId, mediaScopeId, resolved, error, retry } = useAccountScope();
  const list = useMyList();
  const [items, setItems] = useState<MediaSummary[]>([]);
  const [tvProgress, setTvProgress] = useState<TvEpisodeProgressEntry[]>([]);
  const [animeSaved, setAnimeSaved] = useState<SavedAnimeEntry[]>([]);
  const [animeHistory, setAnimeHistory] = useState<AnimeWatchHistoryEntry[]>([]);
  const [animeLiked, setAnimeLiked] = useState<SavedAnimeEntry[]>([]);
  const [params, setParams] = useSearchParams();
  const queryFilter = params.get('filter');
  const [filter, setFilter] = useState<Filter>(() => FILTERS.some(item => item.id === queryFilter) ? queryFilter as Filter : 'all');
  useEffect(() => {
    const value = params.get('filter');
    setFilter(FILTERS.some(item => item.id === value) ? value as Filter : 'all');
  }, [params]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const refreshAnimeActivity = () => {
      const activity = readAnimeLocalActivity();
      setAnimeSaved(activity.saved);
      setAnimeHistory(activity.history);
      setAnimeLiked(activity.liked);
    };
    refreshAnimeActivity();
    window.addEventListener('storage', refreshAnimeActivity);
    window.addEventListener('focus', refreshAnimeActivity);
    window.addEventListener('kairo:anime-activity-change', refreshAnimeActivity);
    return () => {
      window.removeEventListener('storage', refreshAnimeActivity);
      window.removeEventListener('focus', refreshAnimeActivity);
      window.removeEventListener('kairo:anime-activity-change', refreshAnimeActivity);
    };
  }, []);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    if (!resolved || error) return;
    const controller = new AbortController();
    setItems([]);
    setLoading(true);
    setLoadError('');

    const load = async () => {
      try {
        const localLibrary = readMovieLibrary(mediaScopeId);
        const localProgress = readMovieProgress(mediaScopeId);
        let libraryRefs: MediaRef[] = localLibrary.map(item => ({
          mediaType: item.mediaType,
          providerId: item.providerId,
          externalId: item.externalId,
        }));
        let progressRows: RemoteProgress[] = [];
        let partialErrors: string[] = [];

        if (accountId) {
          const [libraryResponse, progressResponse] = await Promise.all([
            fetch('/api/v1/me/media/library', {
              credentials: 'same-origin', headers: { Accept: 'application/json' }, cache: 'no-store', signal: controller.signal,
            }).catch(() => null),
            fetch('/api/v1/me/movies/progress', {
              credentials: 'same-origin', headers: { Accept: 'application/json' }, cache: 'no-store', signal: controller.signal,
            }).catch(() => null),
          ]);

          if (libraryResponse?.ok) {
            const payload = await libraryResponse.json().catch(() => null);
            if (payload?.success && Array.isArray(payload?.data?.items)) {
              libraryRefs = (payload.data.items as MediaRef[]).filter(item =>
                (item.mediaType === 'movie' || item.mediaType === 'tv') &&
                item.providerId === 'tmdb' && /^[1-9][0-9]{0,11}$/.test(item.externalId)
              );
            } else {
              partialErrors.push(payload?.error?.message ?? 'Your saved Movies and TV list could not be refreshed.');
            }
          } else {
            partialErrors.push('Your saved Movies and TV list could not be reached. Showing locally cached entries.');
          }

          if (progressResponse?.ok) {
            const payload = await progressResponse.json().catch(() => null);
            if (payload?.success && Array.isArray(payload?.data?.items)) {
              progressRows = (payload.data.items as RemoteProgress[]).filter(row =>
                row.providerId === 'tmdb' && /^[1-9][0-9]{0,11}$/.test(row.externalId)
              ).map(row => ({ ...row, mediaType: 'movie' }));
            } else {
              partialErrors.push('Movie playback progress could not be refreshed. Showing locally cached progress.');
            }
          } else {
            partialErrors.push('Movie playback progress could not be refreshed. Showing locally cached progress.');
          }
        }

        const progressById = new Map(localProgress.map(entry => [identity({ ...entry, mediaType: 'movie' }), entry.watchProgress]));
        progressRows.forEach(row => {
          const id = identity({ ...row, mediaType: 'movie' });
          const progress = progressOf(row);
          if (!progress) return;
          const previous = progressById.get(id);
          if (!previous || previous.updatedAt <= progress.updatedAt) {
            progressById.set(id, progress);
            const cached = localProgress.find(entry => identity({ ...entry, mediaType: 'movie' }) === id);
            if (cached) writeMovieProgress(mediaScopeId, cached, progress);
          }
        });

        const refs = [
          ...libraryRefs,
          ...progressRows.map(row => ({ ...row, mediaType: 'movie' as const })),
          ...localProgress.map(entry => ({ ...entry, mediaType: 'movie' as const })),
        ];
        const cachedMedia: MediaSummary[] = localLibrary.map(entry => ({
          mediaType: entry.mediaType,
          providerId: 'tmdb',
          externalId: entry.externalId,
          title: entry.title,
          originalTitle: entry.originalTitle,
          overview: entry.overview,
          releaseDate: entry.releaseDate,
          releaseYear: entry.releaseYear,
          originalLanguage: entry.originalLanguage,
          posterUrl: entry.posterUrl,
          backdropUrl: entry.backdropUrl,
          voteAverage: entry.voteAverage,
          voteCount: entry.voteCount,
          popularity: entry.popularity,
          adult: entry.adult,
        }));
        const result = await loadRemoteMedia(refs, controller.signal, cachedMedia);
        if (controller.signal.aborted) return;

        const enriched = result.items.map(media => {
          if (media.mediaType !== 'movie') return media;
          const progress = progressById.get(identity(media));
          return progress ? { ...media, watchProgress: progress } : media;
        });
        enriched.forEach(media => {
          if (media.mediaType === 'movie' && media.watchProgress) {
            const cached = localProgress.find(entry => entry.providerId === media.providerId && entry.externalId === media.externalId);
            if (cached) writeMovieProgress(accountId, cached, media.watchProgress);
          }
        });
        setItems(enriched);

        if (result.missing > 0) partialErrors.push(result.missing + ' saved or watched title(s) could not be loaded right now.');
        if (partialErrors.length) setLoadError([...new Set(partialErrors)].join(' '));
      } catch (caught) {
        if (!controller.signal.aborted) setLoadError(caught instanceof Error ? caught.message : 'Could not load your media library.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, [accountId, mediaScopeId, resolved, error]);

  useEffect(() => {
    const includeEpisodeHistory = filter === 'continue' || filter === 'history' || filter === 'watched';
    if (!resolved || error || !includeEpisodeHistory) { setTvProgress([]); return; }
    const controller = new AbortController();
    setLoadError('');
    const continueOnly = filter === 'continue';
    const limit = filter === 'history' ? 60 : 40;
    loadTvEpisodeProgress(mediaScopeId, controller.signal, limit, continueOnly)
      .then(entries => { if (!controller.signal.aborted) setTvProgress(entries); })
      .catch(caught => {
        if (!controller.signal.aborted) {
          setLoadError(current => [current, caught instanceof Error ? caught.message : 'TV episode progress could not be refreshed.'].filter(Boolean).join(' '));
        }
      });
    return () => controller.abort();
  }, [accountId, mediaScopeId, resolved, error, filter]);

  const removeMedia = async (media: MediaSummary) => {
    setLoadError('');
    try {
      if (accountId) {
        const response = await fetch(
          '/api/v1/me/media/library/' + encodeURIComponent(media.mediaType) + '/' +
          encodeURIComponent(media.providerId) + '/' + encodeURIComponent(media.externalId),
          { method: 'DELETE', credentials: 'same-origin', headers: { Accept: 'application/json' } },
        );
        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload?.success) {
          throw new Error(payload?.error?.message ?? 'Could not remove this title from your list.');
        }
      }
      // Removing a title from My List does not erase its independent playback history.
      removeMediaFromLibrary(mediaScopeId, media.mediaType, media.providerId, media.externalId);
      setItems(current => current.filter(item => identity(item) !== identity(media) || Boolean(item.watchProgress)));
    } catch (caught) {
      setLoadError(caught instanceof Error ? caught.message : 'Could not remove this title.');
    }
  };

  const saved = useMemo(() => items.filter(media => {
    const state = list.get(media);
    return state.status !== null || state.isFavorite || Boolean(media.watchProgress);
  }), [items, list]);
  const visible = useMemo(() => saved.filter(media => {
    const state = list.get(media);
    const progress = media.watchProgress;
    if (filter === 'watchlist') return state.status === 'watchlist';
    if (filter === 'watched') return state.status === 'watched' || progress?.completed === true;
    if (filter === 'liked') return state.isFavorite;
    if (filter === 'history') return Boolean(progress);
    if (filter === 'continue') return media.mediaType === 'movie' && Boolean(progress && !progress.completed && progress.currentTime >= 5);
    return true;
  }), [saved, filter, list]);
  const visibleAnimeSaved = filter === 'all' || filter === 'watchlist' ? animeSaved : [];
  const visibleAnimeLiked = filter === 'all' || filter === 'liked' ? animeLiked : [];
  const visibleAnimeHistory = animeHistory.filter(entry => {
    if (filter === 'all' || filter === 'history') return true;
    if (filter === 'continue') return Number(entry.progressPercent) < 98;
    if (filter === 'watched') return Number(entry.progressPercent) >= 98;
    return false;
  });
  const visibleTvProgress = tvProgress.filter(entry => {
    if (filter === 'continue') return !entry.watchProgress.completed && entry.watchProgress.currentTime >= 5;
    if (filter === 'watched') return entry.watchProgress.completed;
    if (filter === 'history') return true;
    return false;
  });
  const hasContent = visible.length > 0 || visibleTvProgress.length > 0 || visibleAnimeSaved.length > 0 || visibleAnimeLiked.length > 0 || visibleAnimeHistory.length > 0;
  const pageTitle = filter === 'watchlist' ? 'My List' : filter === 'continue' ? 'Continue Watching' : filter === 'watched' ? 'Watched' : filter === 'liked' ? 'Liked' : filter === 'history' ? 'Viewing History' : 'Library';
  const selectFilter = (nextFilter: Filter) => {
    setFilter(nextFilter);
    const next = new URLSearchParams(params);
    if (nextFilter === 'all') next.delete('filter');
    else next.set('filter', nextFilter);
    setParams(next);
  };

  return (
    <div className="nf nf-bleed nf-page">
      <header className="nf-page-head">
        <h1>{pageTitle}</h1>
        <div className="nf-chips" role="group" aria-label="Filter your titles">
          {FILTERS.map(item => <button key={item.id} type="button" aria-pressed={filter === item.id} onClick={() => selectFilter(item.id)}>{item.label}</button>)}
        </div>
      </header>

      {error && (
        <div className="nf-message" role="alert">
          <h2>Something went wrong</h2>
          <p>We could not verify your account, so your list is locked.</p>
          <button type="button" className="nf-btn play" onClick={retry}>Try again</button>
        </div>
      )}
      {(!resolved && !error) || (loading && !error) ? <GridSkeleton count={12} /> : null}
      {list.error && <p className="nf-detail-note" role="alert">{list.error} <button type="button" onClick={list.retry}>Retry</button></p>}
      {loadError && <p className="nf-detail-note" role="alert">{loadError}</p>}

      {visibleTvProgress.length > 0 && resolved && !error && !loading && (
        <TvEpisodeProgressRail
          title={filter === 'continue' ? 'Continue Watching TV' : filter === 'watched' ? 'Watched TV Episodes' : 'TV Watch History'}
          actionLabel={filter === 'continue' ? 'Continue watching' : filter === 'watched' ? 'Rewatch' : 'Open history for'}
          items={visibleTvProgress}
        />
      )}
      {resolved && !error && !loading && visible.length > 0 && <MediaGrid items={visible} onRemove={media => void removeMedia(media)} />}
      {resolved && !error && !loading && visibleAnimeSaved.length > 0 && <section className="kairo-library-anime-section"><div className="kairo-library-section-head"><h2>Anime · My List</h2><span>Saved on this device</span></div><div className="kairo-library-anime-grid">{visibleAnimeSaved.map(item => <article className="kairo-library-anime-card" key={item.id}><Link to={'/title/anime/' + encodeURIComponent(item.id)}><span>{item.coverImage ? <img src={item.coverImage} alt="" loading="lazy"/> : <i/>}</span><strong>{item.title}</strong><small>{[item.format,item.year].filter(Boolean).join(' · ') || 'Anime'}</small></Link><button type="button" onClick={() => {removeAnimeSaved(item.id);const activity=readAnimeLocalActivity();setAnimeSaved(activity.saved);setAnimeHistory(activity.history);setAnimeLiked(activity.liked);}} aria-label={'Remove ' + item.title + ' from Anime My List'}>Remove</button></article>)}</div></section>}
      {resolved && !error && !loading && visibleAnimeLiked.length > 0 && <section className="kairo-library-anime-section"><div className="kairo-library-section-head"><h2>Anime · Liked</h2><span>Saved on this device</span></div><div className="kairo-library-anime-grid">{visibleAnimeLiked.map(item => <article className="kairo-library-anime-card" key={item.id}><Link to={'/title/anime/' + encodeURIComponent(item.id)}><span>{item.coverImage ? <img src={item.coverImage} alt="" loading="lazy"/> : <i/>}</span><strong>{item.title}</strong><small>{[item.format,item.year].filter(Boolean).join(' · ') || 'Anime'}</small></Link><button type="button" onClick={() => {removeAnimeLiked(item.id);const activity=readAnimeLocalActivity();setAnimeSaved(activity.saved);setAnimeHistory(activity.history);setAnimeLiked(activity.liked);}} aria-label={'Remove ' + item.title + ' from Anime Liked'}>Remove</button></article>)}</div></section>}
      {resolved && !error && !loading && visibleAnimeHistory.length > 0 && <section className="kairo-library-anime-section"><div className="kairo-library-section-head"><h2>Anime · Watch History</h2><button type="button" onClick={() => {clearAnimeWatchHistory();const activity=readAnimeLocalActivity();setAnimeSaved(activity.saved);setAnimeHistory(activity.history);}}>Clear history</button></div><div className="kairo-library-history-list">{visibleAnimeHistory.map((entry,index) => <Link className="kairo-library-history-item" to={'/watch/anime/' + encodeURIComponent(entry.animeId) + '/' + entry.episodeNumber} key={entry.animeId + ':' + entry.episodeNumber + ':' + index}><span className="kairo-library-history-poster">{entry.coverImage ? <img src={entry.coverImage} alt="" loading="lazy"/> : <i/>}</span><span className="kairo-library-history-copy"><strong>{entry.animeTitle}</strong><small>{entry.episodeTitle || 'Episode ' + entry.episodeNumber}</small><span className="kairo-library-progress"><i style={{width:Math.max(0,Math.min(100,Number(entry.progressPercent)||0))+'%'}}/></span><small>{Math.round(Number(entry.progressPercent)||0)}% watched</small></span></Link>)}</div></section>}
      {resolved && !error && !loading && !hasContent && !loadError && (
        <div className="nf-message">
          <h2>{saved.length === 0 && !animeSaved.length && !animeHistory.length && !animeLiked.length ? "You haven't added or watched any titles yet." : 'Nothing here yet.'}</h2>
          <p>{saved.length === 0 && !animeSaved.length && !animeHistory.length && !animeLiked.length ? 'Add a title to My List or start watching to build your library.' : 'Pick another filter, or browse more titles.'}</p>
          <Link to="/browse" className="nf-btn play">Browse titles</Link>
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
