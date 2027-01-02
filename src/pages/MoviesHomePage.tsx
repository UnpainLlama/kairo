import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, ChevronLeft, ChevronRight, Info, Play, Plus } from 'lucide-react';
import { apiGet, ApiError } from '../lib/api';
import { useAccountScope } from '../hooks/useAccountScope';
import { loadMovieProgress } from '../lib/movieProgress';
import type { MovieSummary } from '../lib/movies';
import type { MediaGenre, MediaPage, MediaQueryType, MediaSummary } from '../lib/media';
import { isMediaReleased, mediaHref, mediaYear, uniqueMediaSummaries } from '../lib/media';
import { MovieRail, RowSkeleton } from '../components/MovieCard';
import TvEpisodeProgressRail from '../components/TvEpisodeProgressRail';
import { loadTvEpisodeProgress } from '../lib/tvEpisodeProgress';
import type { TvEpisodeProgressEntry } from '../lib/tvEpisodeProgressStorage';
import { MediaRail } from '../components/MediaCard';
import { TitleModal } from '../components/TitleDetail';
import { MyListProvider, useMyList } from '../lib/useMyList';
import { useMoviesPreferences } from '../lib/moviesPreferences';
import '../styles-netflix.css';

type HomeData = {
  trending: MediaSummary[];
  popular: MediaSummary[];
  topRated: MediaSummary[];
  upcoming: MediaSummary[];
  nowPlaying: MediaSummary[];
  airingToday: MediaSummary[];
  trendingMovies: MediaSummary[];
  trendingTv: MediaSummary[];
  popularMovies: MediaSummary[];
  popularTv: MediaSummary[];
  genres: MediaGenre[];
  failedSections: number;
};

const EMPTY: HomeData = {
  trending: [],
  popular: [],
  topRated: [],
  upcoming: [],
  nowPlaying: [],
  airingToday: [],
  trendingMovies: [],
  trendingTv: [],
  popularMovies: [],
  popularTv: [],
  genres: [],
  failedSections: 0,
};

const GENRE_ROWS = 8;

function mediaFilter(value: string | null): MediaQueryType {
  return value === 'movie' || value === 'tv' ? value : 'all';
}

function onlyType(items: MediaSummary[], type: 'movie' | 'tv'): MediaSummary[] {
  return items.filter(item => item.mediaType === type);
}

async function loadHome(signal: AbortSignal, type: MediaQueryType): Promise<HomeData> {
  const params = (kind: string, mediaType = type) =>
    new URLSearchParams({ type: mediaType, kind, page: '1' }).toString();

  const genreRequests = type === 'all'
    ? [
        apiGet<{ items: MediaGenre[] }>('/media/genres?type=movie&language=en-US', signal),
        apiGet<{ items: MediaGenre[] }>('/media/genres?type=tv&language=en-US', signal),
      ]
    : [apiGet<{ items: MediaGenre[] }>('/media/genres?type=' + type + '&language=en-US', signal)];

  const coreRequests = [
    apiGet<MediaPage>('/media/discover?' + params('trending_week'), signal),
    apiGet<MediaPage>('/media/discover?' + params('popular'), signal),
    apiGet<MediaPage>('/media/discover?' + params('top_rated'), signal),
    apiGet<MediaPage>('/media/discover?' + params('upcoming'), signal),
    apiGet<MediaPage>('/media/discover?' + params('now_playing'), signal),
    type === 'movie'
      ? Promise.resolve({ items: [], page: 1, totalPages: 0, totalResults: 0 } satisfies MediaPage)
      : apiGet<MediaPage>('/media/discover?' + params('airing_today', 'tv'), signal),
    Promise.all(genreRequests),
  ];

  // The combined feed is useful for Trending Now, but movie and TV shelves
  // need their own provider queries so neither shelf is starved by the other.
  const splitRequests: Promise<MediaPage>[] = type === 'all'
    ? [
        apiGet<MediaPage>('/media/discover?' + params('trending_week', 'movie'), signal),
        apiGet<MediaPage>('/media/discover?' + params('popular', 'movie'), signal),
        apiGet<MediaPage>('/media/discover?' + params('trending_week', 'tv'), signal),
        apiGet<MediaPage>('/media/discover?' + params('popular', 'tv'), signal),
      ]
    : [];

  const [results, splitResults] = await Promise.all([
    Promise.allSettled(coreRequests),
    Promise.allSettled(splitRequests),
  ]);

  if (signal.aborted) throw new DOMException('Aborted', 'AbortError');

  const failedSections = results.filter(result => result.status === 'rejected').length;
  if (results.every(result => result.status === 'rejected')) {
    const failed = results.find(result => result.status === 'rejected');
    throw failed?.status === 'rejected' ? failed.reason : new Error('Could not load titles.');
  }

  const value = <T,>(index: number, fallback: T): T => {
    const result = results[index];
    return result?.status === 'fulfilled' ? result.value as T : fallback;
  };

  const trending = uniqueMediaSummaries(value<MediaPage>(0, { items: [], page: 1, totalPages: 0, totalResults: 0 }).items);
  const popular = uniqueMediaSummaries(value<MediaPage>(1, { items: [], page: 1, totalPages: 0, totalResults: 0 }).items);
  const topRated = uniqueMediaSummaries(value<MediaPage>(2, { items: [], page: 1, totalPages: 0, totalResults: 0 }).items);
  const upcoming = uniqueMediaSummaries(value<MediaPage>(3, { items: [], page: 1, totalPages: 0, totalResults: 0 }).items);
  const nowPlaying = uniqueMediaSummaries(value<MediaPage>(4, { items: [], page: 1, totalPages: 0, totalResults: 0 }).items);
  const airingToday = uniqueMediaSummaries(value<MediaPage>(5, { items: [], page: 1, totalPages: 0, totalResults: 0 }).items);
  const genreGroups = value<{ items: MediaGenre[] }[]>(6, []);
  const movieGenres = genreGroups[0]?.items ?? [];
  const tvGenres = genreGroups[1]?.items ?? [];
  const genres = type === 'all'
    ? Array.from(
        { length: Math.max(movieGenres.length, tvGenres.length) },
        (_, index) => [movieGenres[index], tvGenres[index]],
      ).flat().filter((genre): genre is MediaGenre => Boolean(genre))
    : genreGroups.flatMap(group => group.items);

  const splitValue = (index: number, fallback: MediaSummary[]): MediaSummary[] => {
    const result = splitResults[index];
    if (result?.status === 'fulfilled' && result.value.items.length > 0) {
      return uniqueMediaSummaries(result.value.items);
    }
    return fallback;
  };

  const trendingMovies = type === 'movie'
    ? trending
    : type === 'all'
      ? splitValue(0, onlyType(trending, 'movie'))
      : onlyType(trending, 'movie');
  const popularMovies = type === 'movie'
    ? popular
    : type === 'all'
      ? splitValue(1, onlyType(popular, 'movie'))
      : onlyType(popular, 'movie');
  const trendingTv = type === 'tv'
    ? trending
    : type === 'all'
      ? splitValue(2, onlyType(trending, 'tv'))
      : onlyType(trending, 'tv');
  const popularTv = type === 'tv'
    ? popular
    : type === 'all'
      ? splitValue(3, onlyType(popular, 'tv'))
      : onlyType(popular, 'tv');

  return {
    trending,
    popular,
    topRated,
    upcoming,
    nowPlaying,
    airingToday,
    trendingMovies,
    trendingTv,
    popularMovies,
    popularTv,
    genres,
    failedSections,
  };
}

function Billboard({ items }: { items: MediaSummary[] }) {
  const [, setParams] = useSearchParams();
  const list = useMyList();
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const active = items[activeIndex % items.length];

  useEffect(() => {
    setActiveIndex(0);
  }, [items.length]);

  useEffect(() => {
    if (items.length < 2 || paused || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return undefined;
    }

    const interval = window.setInterval(() => {
      if (!document.hidden) {
        setActiveIndex(index => (index + 1) % items.length);
      }
    }, 10500);

    return () => window.clearInterval(interval);
  }, [items.length, paused]);

  if (!items.length) return null;

  const isMovie = active.mediaType === 'movie';
  const saved = list.get(active);
  const inList = saved.status === 'watchlist';
  const year = mediaYear(active);
  const rating = active.voteAverage && active.voteAverage > 0
    ? active.voteAverage.toFixed(1) + ' / 10'
    : null;

  const openDetails = () => {
    setParams(current => {
      const next = new URLSearchParams(current);
      next.set(isMovie ? 'mid' : 'tvid', active.externalId);
      return next;
    });
  };

  const onTitleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openDetails();
  };

  return (
    <header
      className="nf-billboard"
      aria-label="Featured titles"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={event => {
        const nextTarget = event.relatedTarget as Node | null;
        if (!nextTarget || !event.currentTarget.contains(nextTarget)) setPaused(false);
      }}
    >
      {active.backdropUrl && (
        <img
          key={active.externalId}
          className="nf-bb-art"
          src={active.backdropUrl}
          alt=""
          fetchPriority="high"
          decoding="async"
          referrerPolicy="no-referrer"
        />
      )}
      <div className="nf-bb-fade" aria-hidden="true" />
      <div className="nf-bb-info" key={active.externalId}>
        <p className="nf-bb-tag"><i aria-hidden="true" />FEATURED {isMovie ? 'MOVIE' : 'SERIES'}</p>
        <h1 className="nf-bb-title">
          <Link to={mediaHref(active)} onClick={onTitleClick}>{active.title}</Link>
        </h1>
        <div className="nf-bb-meta" aria-label="Title information">
          {year && <span>{year}</span>}
          {rating && <span>{rating}</span>}
          <span>{isMovie ? 'Movie' : 'TV series'}</span>
          {active.originalLanguage && <span>{active.originalLanguage.toUpperCase()}</span>}
        </div>
        <div className="nf-bb-buttons">
          {isMovie
            ? <Link to={mediaHref(active) + '/watch'} className="nf-btn play"><Play size={18} fill="currentColor" aria-hidden="true" /> Play</Link>
            : <button type="button" className="nf-btn play" onClick={openDetails}><Info size={18} aria-hidden="true" /> View details</button>}
          <button
            type="button"
            className="nf-btn list"
            aria-pressed={inList}
            aria-busy={!list.ready || list.busy}
            disabled={!list.ready || list.busy}
            onClick={() => void list.update(active, { status: inList ? null : 'watchlist' })}
          >
            {inList ? <Check size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
            {inList ? 'In My List' : 'My List'}
          </button>
        </div>
        {list.error && <p className="nf-detail-note" role="alert">{list.error} <button type="button" onClick={list.retry}>Retry</button></p>}
        {active.overview && <p className="nf-bb-text">{active.overview}</p>}
      </div>

      {items.length > 1 && (
        <>
          <button
            type="button"
            className="nf-bb-arrow prev"
            aria-label="Previous featured title"
            onClick={() => setActiveIndex(index => (index - 1 + items.length) % items.length)}
          >
            <ChevronLeft size={22} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="nf-bb-arrow next"
            aria-label="Next featured title"
            onClick={() => setActiveIndex(index => (index + 1) % items.length)}
          >
            <ChevronRight size={22} aria-hidden="true" />
          </button>
          <div className="nf-bb-dots" role="group" aria-label="Choose featured title">
            {items.map((item, index) => (
              <button
                key={item.mediaType + ':' + item.providerId + ':' + item.externalId}
                type="button"
                className="nf-bb-dot"
                aria-label={'Show featured title ' + item.title}
                aria-pressed={index === activeIndex % items.length}
                onClick={() => setActiveIndex(index)}
              />
            ))}
          </div>
        </>
      )}
    </header>
  );
}

function GenreRow({ genre }: { genre: MediaGenre }) {
  const holder = useRef<HTMLDivElement>(null);
  const [items, setItems] = useState<MediaSummary[] | null>(null);
  const [visible, setVisible] = useState(false);
  const typeLabel = genre.mediaType === 'tv' ? 'TV Shows' : 'Movies';

  useEffect(() => {
    const node = holder.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: '500px 0px' });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    const controller = new AbortController();
    const query = new URLSearchParams({
      type: genre.mediaType,
      kind: 'popular',
      page: '1',
      genres: genre.externalId,
    });
    apiGet<MediaPage>('/media/discover?' + query.toString(), controller.signal)
      .then(page => {
        if (!controller.signal.aborted) setItems(uniqueMediaSummaries(page.items));
      })
      .catch(() => {
        if (!controller.signal.aborted) setItems([]);
      });
    return () => controller.abort();
  }, [visible, genre.externalId, genre.mediaType]);

  return (
    <div ref={holder}>
      {items === null
        ? <RowSkeleton title={genre.name + ' ' + typeLabel} />
        : <MediaRail title={genre.name + ' ' + typeLabel} items={items} to={'/movies/browse/genre-' + genre.mediaType + '-' + genre.externalId} />}
    </div>
  );
}

function HomeContent() {
  const [params] = useSearchParams();
  const preferences = useMoviesPreferences();
  const type = params.has('type') ? mediaFilter(params.get('type')) : preferences.homeContentType;
  const [data, setData] = useState<HomeData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [refresh, setRefresh] = useState(0);
  const { accountId, mediaScopeId, resolved: accountResolved, error: accountError, retry: retryAccount } = useAccountScope();
  const [continueWatching, setContinueWatching] = useState<MovieSummary[]>([]);
  const [progressLoading, setProgressLoading] = useState(true);
  const [progressError, setProgressError] = useState('');
  const [progressRetry, setProgressRetry] = useState(0);
  const [continueTv, setContinueTv] = useState<TvEpisodeProgressEntry[]>([]);
  const [tvProgressLoading, setTvProgressLoading] = useState(true);
  const [tvProgressError, setTvProgressError] = useState('');
  const [tvProgressRetry, setTvProgressRetry] = useState(0);

  const load = useCallback((signal: AbortSignal) => {
    setLoading(true);
    setError(null);
    loadHome(signal, type)
      .then(result => {
        if (!signal.aborted) setData(result);
      })
      .catch(caught => {
        if (signal.aborted || (caught instanceof DOMException && caught.name === 'AbortError')) return;
        setError(caught instanceof ApiError ? caught : new ApiError(0, 'MEDIA_UNAVAILABLE', 'Could not load titles.'));
        setData(EMPTY);
      })
      .finally(() => {
        if (!signal.aborted) setLoading(false);
      });
  }, [type]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load, refresh]);

  useEffect(() => {
    if (!preferences.showContinueWatching || !accountResolved || type === 'tv') {
      setContinueWatching([]);
      setProgressLoading(false);
      return;
    }
    const controller = new AbortController();
    setProgressLoading(true);
    setProgressError('');
    if (accountError) {
      setContinueWatching([]);
      setProgressError('Account status could not be verified, so synced Movie progress is unavailable.');
      setProgressLoading(false);
      return () => controller.abort();
    }
    loadMovieProgress(mediaScopeId, controller.signal, 24, true)
      .then(entries => {
        if (!controller.signal.aborted) setContinueWatching(entries.map(entry => ({ ...entry, watchProgress: entry.watchProgress })));
      })
      .catch(caught => {
        if (!controller.signal.aborted) setProgressError(caught instanceof Error ? caught.message : 'Could not load Continue Watching.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setProgressLoading(false);
      });
    return () => controller.abort();
  }, [accountId, mediaScopeId, accountResolved, accountError, progressRetry, type, preferences.showContinueWatching]);

  useEffect(() => {
    if (!preferences.showContinueWatching || !accountResolved || type === 'movie') {
      setContinueTv([]);
      setTvProgressLoading(false);
      return;
    }
    const controller = new AbortController();
    setTvProgressLoading(true);
    setTvProgressError('');
    if (accountError) {
      setContinueTv([]);
      setTvProgressError('Account status could not be verified, so synced TV progress is unavailable.');
      setTvProgressLoading(false);
      return () => controller.abort();
    }
    loadTvEpisodeProgress(mediaScopeId, controller.signal, 24, true)
      .then(entries => {
        if (!controller.signal.aborted) setContinueTv(entries);
      })
      .catch(caught => {
        if (!controller.signal.aborted) setTvProgressError(caught instanceof Error ? caught.message : 'Could not load Continue Watching TV episodes.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setTvProgressLoading(false);
      });
    return () => controller.abort();
  }, [accountId, mediaScopeId, accountResolved, accountError, tvProgressRetry, type, preferences.showContinueWatching]);

  const featuredItems = uniqueMediaSummaries([
    ...data.trending.slice(0, 6),
    ...data.popular.slice(0, 4),
  ]).filter(item => Boolean(item.backdropUrl)).slice(0, 5);

  const disabled = error?.code === 'MOVIES_DISABLED';
  const typeLabel = type === 'tv' ? 'TV Shows' : type === 'movie' ? 'Movies' : 'Titles';
  const nowLabel = type === 'tv' ? 'Currently Airing' : 'New Releases';
  const browseHref = (category: string, mediaType = type) =>
    '/movies/browse/' + category + (mediaType === 'all' ? '' : '?type=' + mediaType);

  const topTenMovies = data.trendingMovies.filter(item => isMediaReleased(item)).slice(0, 10);
  const topTenTv = data.trendingTv.filter(item => isMediaReleased(item)).slice(0, 10);
  const trendingBeyondTopTen = data.trending.length > 10 ? data.trending.slice(10) : data.trending;

  return (
    <div className="nf nf-bleed nf-home">
      {featuredItems.length > 0
        ? <Billboard items={featuredItems} />
        : loading
          ? <div className="nf-billboard nf-skel" role="status" aria-label="Loading featured titles" />
          : <div className="nf-top-space" />}

      {error && (
        <div className="nf-message" role="alert">
          <h2>{disabled ? 'Movies are not available yet' : 'Something went wrong'}</h2>
          <p>{disabled ? 'Please check back soon.' : error.message}</p>
          {!disabled && <button type="button" className="nf-btn play" onClick={() => setRefresh(value => value + 1)}>Try again</button>}
        </div>
      )}

      <div className="nf-rows">
        {data.failedSections > 0 && !loading && (
          <p className="nf-detail-note" role="status">
            {data.failedSections} catalogue sections could not load. Other sections remain available.
          </p>
        )}

        {preferences.showContinueWatching && type !== 'tv' && progressLoading && <RowSkeleton title={type === 'all' ? 'Continue Watching Movies' : 'Continue Watching'} />}
        {preferences.showContinueWatching && type !== 'tv' && !progressLoading && continueWatching.length > 0 && (
          <MovieRail title="Continue Watching" items={continueWatching} to="/my-list" />
        )}
        {preferences.showContinueWatching && type !== 'tv' && progressError && (
          <p className="nf-detail-note" role="status">
            {progressError} <button type="button" onClick={() => accountError ? retryAccount() : setProgressRetry(value => value + 1)}>Retry</button>
          </p>
        )}

        {preferences.showContinueWatching && type !== 'movie' && tvProgressLoading && <RowSkeleton title={type === 'all' ? 'Continue Watching TV' : 'Continue Watching'} />}
        {preferences.showContinueWatching && type !== 'movie' && !tvProgressLoading && continueTv.length > 0 && (
          <TvEpisodeProgressRail title="Continue Watching TV" items={continueTv} />
        )}
        {preferences.showContinueWatching && type !== 'movie' && tvProgressError && (
          <p className="nf-detail-note" role="status">
            {tvProgressError} <button type="button" onClick={() => accountError ? retryAccount() : setTvProgressRetry(value => value + 1)}>Retry</button>
          </p>
        )}

        {loading && [
          type === 'tv' ? 'Top 10 TV Shows This Week' : 'Top 10 Movies This Week',
          'Popular ' + typeLabel,
          'Top Rated ' + typeLabel,
        ].map(label => <RowSkeleton key={label} title={label} />)}

        {!loading && (
          <>
            {type !== 'tv' && (
              <MediaRail
                title="Top 10 Movies This Week"
                items={topTenMovies}
                to={browseHref('trending', 'movie')}
                topTen
              />
            )}
            {type !== 'movie' && (
              <MediaRail
                title="Top 10 TV Shows This Week"
                items={topTenTv}
                to={browseHref('trending', 'tv')}
                topTen
              />
            )}

            <MediaRail
              title="Trending Now"
              items={trendingBeyondTopTen}
              to={browseHref('trending')}
            />

            {type !== 'tv' && (
              <MediaRail
                title="Popular Movies"
                items={type === 'all' ? data.popularMovies : data.popular}
                to={browseHref('popular', 'movie')}
              />
            )}
            {type !== 'movie' && (
              <MediaRail
                title="Popular TV Shows"
                items={type === 'all' ? data.popularTv : data.popular}
                to={browseHref('popular', 'tv')}
              />
            )}

            <MediaRail
              title={'Top Rated ' + typeLabel}
              items={data.topRated}
              to={browseHref('top-rated')}
            />
            <MediaRail
              title={nowLabel}
              items={type === 'tv' ? data.airingToday : data.nowPlaying}
              to={browseHref(type === 'tv' ? 'airing-today' : 'now-playing')}
            />
            {type === 'all' && (
              <MediaRail
                title="Airing Today"
                items={data.airingToday}
                to={browseHref('airing-today', 'tv')}
              />
            )}
            <MediaRail
              title="Coming Soon"
              items={data.upcoming}
              to={browseHref('upcoming')}
            />
            {data.genres.slice(0, GENRE_ROWS).map(genre => (
              <GenreRow key={genre.mediaType + ':' + genre.externalId} genre={genre} />
            ))}
            <MediaRail title="New & Popular" items={data.trending} to="/new-and-popular" />
          </>
        )}
      </div>

      {!loading && !error && !featuredItems.length && (
        <div className="nf-message">
          <h2>No {type === 'all' ? 'titles' : typeLabel.toLowerCase()} available right now.</h2>
          <p>Search for a title or try again later.</p>
          <Link to="/movies/search" className="nf-btn play">Search</Link>
        </div>
      )}
    </div>
  );
}

export default function MoviesHomePage() {
  return <MyListProvider><HomeContent /><TitleModal /></MyListProvider>;
}
