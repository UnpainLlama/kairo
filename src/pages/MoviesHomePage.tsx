import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, Play, Plus } from 'lucide-react';
import { apiGet, ApiError } from '../lib/api';
import { useAccountScope } from '../hooks/useAccountScope';
import { loadMovieProgress } from '../lib/movieProgress';
import type { MovieSummary } from '../lib/movies';
import type { MediaGenre, MediaPage, MediaQueryType, MediaSummary } from '../lib/media';
import { isMediaReleased, mediaHref, uniqueMediaSummaries } from '../lib/media';
import { MovieRail, RowSkeleton } from '../components/MovieCard';
import { MediaRail } from '../components/MediaCard';
import MediaTypeFilter from '../components/MediaTypeFilter';
import TvEpisodeProgressRail from '../components/TvEpisodeProgressRail';
import { loadTvEpisodeProgress, type TvEpisodeProgressEntry } from '../lib/tvEpisodeProgress';
import { TitleModal } from '../components/TitleDetail';
import { MyListProvider, useMyList } from '../lib/useMyList';
import '../styles-netflix.css';

type HomeData = {
  trending: MediaSummary[];
  popular: MediaSummary[];
  topRated: MediaSummary[];
  upcoming: MediaSummary[];
  newShows: MediaSummary[];
  nowPlaying: MediaSummary[];
  genres: MediaGenre[];
  failedSections: number;
};

const EMPTY: HomeData = { trending: [], popular: [], topRated: [], upcoming: [], newShows: [], nowPlaying: [], genres: [], failedSections: 0 };
const GENRE_ROWS = 8;

function mediaFilter(value: string | null): MediaQueryType {
  return value === 'movie' || value === 'tv' ? value : 'all';
}

async function loadHome(signal: AbortSignal, type: MediaQueryType): Promise<HomeData> {
  const params = (kind: string) => new URLSearchParams({ type, kind, page: '1' }).toString();
  const genreRequests = type === 'all'
    ? [
        apiGet<{ items: MediaGenre[] }>('/media/genres?type=movie&language=en-US', signal),
        apiGet<{ items: MediaGenre[] }>('/media/genres?type=tv&language=en-US', signal),
      ]
    : [apiGet<{ items: MediaGenre[] }>('/media/genres?type=' + type + '&language=en-US', signal)];
  const results = await Promise.allSettled([
    apiGet<MediaPage>('/media/discover?' + params('trending_week'), signal),
    apiGet<MediaPage>('/media/discover?' + params('popular'), signal),
    apiGet<MediaPage>('/media/discover?' + params('top_rated'), signal),
    apiGet<MediaPage>('/media/discover?' + params('upcoming'), signal),
    apiGet<MediaPage>('/media/discover?' + params('now_playing'), signal),
    type === 'movie'
      ? Promise.resolve<MediaPage>({ items: [], page: 1, totalPages: 0, totalResults: 0 })
      : apiGet<MediaPage>('/media/discover?type=tv&kind=new_shows&page=1', signal),
    Promise.all(genreRequests),
  ]);
  if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
  const failedSections = results.filter(result => result.status === 'rejected').length;
  if (failedSections === results.length) {
    const firstFailure = results.find(result => result.status === 'rejected');
    throw firstFailure?.status === 'rejected' ? firstFailure.reason : new Error('Could not load titles.');
  }
  const value = <T,>(index: number, fallback: T): T => {
    const result = results[index];
    return result?.status === 'fulfilled' ? result.value as T : fallback;
  };
  const genreGroups = value<{ items: MediaGenre[] }[]>(6, []);
  const movieGenres = genreGroups[0]?.items ?? [];
  const tvGenres = genreGroups[1]?.items ?? [];
  const genres = type === 'all'
    ? Array.from({ length: Math.max(movieGenres.length, tvGenres.length) }, (_, index) => [movieGenres[index], tvGenres[index]])
        .flat()
        .filter((genre): genre is MediaGenre => Boolean(genre))
    : genreGroups.flatMap(group => group.items);
  return {
    trending: uniqueMediaSummaries(value(0, { items: [] }).items),
    popular: uniqueMediaSummaries(value(1, { items: [] }).items),
    topRated: uniqueMediaSummaries(value(2, { items: [] }).items),
    upcoming: uniqueMediaSummaries(value(3, { items: [] }).items),
    newShows: uniqueMediaSummaries(value(5, { items: [] }).items),
    nowPlaying: uniqueMediaSummaries(value(4, { items: [] }).items),
    genres,
    failedSections,
  };
}

/** A genre row that only loads once it scrolls near the viewport. */
function GenreRow({ genre }: { genre: MediaGenre }) {
  const holder = useRef<HTMLDivElement>(null);
  const [items, setItems] = useState<MediaSummary[] | null>(null);
  const [visible, setVisible] = useState(false);
  const typeLabel = genre.mediaType === 'tv' ? 'TV Shows' : 'Movies';

  useEffect(() => {
    const node = holder.current;
    if (!node || typeof IntersectionObserver === 'undefined') { setVisible(true); return; }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setVisible(true); observer.disconnect(); }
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
      .then(page => { if (!controller.signal.aborted) setItems(uniqueMediaSummaries(page.items)); })
      .catch(() => { if (!controller.signal.aborted) setItems([]); });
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

function Billboard({ media }: { media: MediaSummary }) {
  const list = useMyList();
  const isMovie = media.mediaType === 'movie';
  const inList = isMovie && list.get(media).status === 'watchlist';
  return (
    <header className="nf-billboard">
      {media.backdropUrl && <img className="nf-bb-art" src={media.backdropUrl} alt="" fetchPriority="high" referrerPolicy="no-referrer" />}
      <div className="nf-bb-fade" />
      <div className="nf-bb-info">
        <p className="nf-bb-tag"><i aria-hidden="true" />{isMovie ? 'MOVIE' : 'TV SHOW'}</p>
        <h1 className="nf-bb-title"><Link to={mediaHref(media)}>{media.title}</Link></h1>
        <div className="nf-bb-buttons">
          {isMovie
            ? <Link to={mediaHref(media) + '/watch'} className="nf-btn play"><Play size={18} fill="currentColor" aria-hidden="true" /> Play</Link>
            : <Link to={mediaHref(media)} className="nf-btn play">View details</Link>}
          {isMovie && (
            <button type="button" className="nf-btn list" aria-pressed={inList} aria-busy={!list.ready || list.busy} disabled={!list.ready || list.busy} onClick={() => void list.update(media, { status: inList ? null : 'watchlist' })}>
              {inList ? <Check size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />} My List
            </button>
          )}
        </div>
        {isMovie && list.error && <p className="nf-detail-note" role="alert">{list.error} <button type="button" onClick={list.retry}>Retry</button></p>}
        {media.overview && <p className="nf-bb-text">{media.overview}</p>}
      </div>
    </header>
  );
}

function HomeContent() {
  const [params] = useSearchParams();
  const type = mediaFilter(params.get('type'));
  const [data, setData] = useState<HomeData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [refresh, setRefresh] = useState(0);
  const { accountId, resolved: accountResolved, error: accountError, retry: retryAccount } = useAccountScope();
  const [continueWatching, setContinueWatching] = useState<MovieSummary[]>([]);
  const [progressLoading, setProgressLoading] = useState(true);
  const [progressError, setProgressError] = useState('');
  const [progressRetry, setProgressRetry] = useState(0);
  const [tvContinueWatching, setTvContinueWatching] = useState<TvEpisodeProgressEntry[]>([]);
  const [tvProgressLoading, setTvProgressLoading] = useState(true);
  const [tvProgressError, setTvProgressError] = useState('');
  const [tvProgressRetry, setTvProgressRetry] = useState(0);

  const load = useCallback((signal: AbortSignal) => {
    setLoading(true);
    setError(null);
    loadHome(signal, type)
      .then(result => { if (!signal.aborted) setData(result); })
      .catch(caught => {
        if (signal.aborted || (caught instanceof DOMException && caught.name === 'AbortError')) return;
        setError(caught instanceof ApiError ? caught : new ApiError(0, 'MEDIA_UNAVAILABLE', 'Could not load titles.'));
        setData(EMPTY);
      })
      .finally(() => { if (!signal.aborted) setLoading(false); });
  }, [type]);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load, refresh]);

  useEffect(() => {
    if (!accountResolved) return;
    const controller = new AbortController();
    setProgressLoading(true);
    setProgressError('');
    if (accountError || type === 'tv') {
      setContinueWatching([]);
      if (accountError) setProgressError('Account status could not be verified, so synced playback progress is unavailable.');
      setProgressLoading(false);
      return () => controller.abort();
    }
    loadMovieProgress(accountId, controller.signal, 24, true)
      .then(entries => {
        if (controller.signal.aborted) return;
        setContinueWatching(entries.map(entry => ({ ...entry, watchProgress: entry.watchProgress })));
      })
      .catch(caught => {
        if (!controller.signal.aborted) setProgressError(caught instanceof Error ? caught.message : 'Could not load Continue Watching.');
      })
      .finally(() => { if (!controller.signal.aborted) setProgressLoading(false); });
    return () => controller.abort();
  }, [accountId, accountResolved, accountError, progressRetry, type]);

  useEffect(() => {
    if (!accountResolved) return;
    const controller = new AbortController();
    setTvProgressLoading(true);
    setTvProgressError('');
    if (accountError || type === 'movie') {
      setTvContinueWatching([]);
      if (accountError) setTvProgressError('Account status could not be verified, so synced TV episode progress is unavailable.');
      setTvProgressLoading(false);
      return () => controller.abort();
    }
    loadTvEpisodeProgress(accountId, controller.signal, 24, true)
      .then(entries => {
        if (!controller.signal.aborted) setTvContinueWatching(entries);
      })
      .catch(caught => {
        if (!controller.signal.aborted) {
          setTvProgressError(caught instanceof Error ? caught.message : 'Could not load Continue Watching episodes.');
        }
      })
      .finally(() => { if (!controller.signal.aborted) setTvProgressLoading(false); });
    return () => controller.abort();
  }, [accountId, accountResolved, accountError, tvProgressRetry, type]);

  const featured = data.trending.find(media => media.backdropUrl) ?? data.popular.find(media => media.backdropUrl) ?? null;
  const disabled = error?.code === 'MOVIES_DISABLED';
  const typeLabel = type === 'tv' ? 'TV Shows' : type === 'movie' ? 'Movies' : 'Titles';
  const nowPlayingLabel = type === 'tv' ? 'Currently Airing' : type === 'movie' ? 'New Releases' : 'New Releases & Airing';
  const browseHref = (category: string) => '/movies/browse/' + category + (type === 'all' ? '' : '?type=' + type);
  const topTenLabel = type === 'tv' ? 'Top 10 TV Shows This Week' : type === 'movie' ? 'Top 10 Movies This Week' : 'Top 10 This Week';
  const topTenItems = uniqueMediaSummaries(data.trending.filter(media => isMediaReleased(media))).slice(0, 10);

  return (
    <div className="nf nf-bleed nf-home">
      <div className="nf-home-filter"><MediaTypeFilter /></div>
      {featured ? <Billboard media={featured} /> : loading ? <div className="nf-billboard nf-skel" role="status" aria-label="Loading" /> : <div className="nf-top-space" />}

      {error && (
        <div className="nf-message" role="alert">
          <h2>{disabled ? 'Movies are not available yet' : 'Something went wrong'}</h2>
          <p>{disabled ? 'Please check back soon.' : error.message}</p>
          {!disabled && <button type="button" className="nf-btn play" onClick={() => setRefresh(value => value + 1)}>Try again</button>}
        </div>
      )}

      <div className="nf-rows">
        {data.failedSections > 0 && !loading && <p className="nf-detail-note" role="status">{data.failedSections} Movies/TV sections could not load. Other sections remain available.</p>}
        {type !== 'tv' && progressLoading && <RowSkeleton title="Continue Watching" />}
        {type !== 'tv' && !progressLoading && continueWatching.length > 0 && <MovieRail title="Continue Watching" items={continueWatching} to="/movies/library" />}
        {type !== 'movie' && tvProgressLoading && <RowSkeleton title="Continue Watching Episodes" />}
        {type !== 'movie' && !tvProgressLoading && tvContinueWatching.length > 0 && <TvEpisodeProgressRail items={tvContinueWatching} accountId={accountId} />}
        {type !== 'movie' && tvProgressError && <p className="nf-detail-note" role="status">{tvProgressError} <button type="button" onClick={() => accountError ? retryAccount() : setTvProgressRetry(value => value + 1)}>Retry</button></p>}
        {type !== 'tv' && progressError && <p className="nf-detail-note" role="status">{progressError} <button type="button" onClick={() => accountError ? retryAccount() : setProgressRetry(value => value + 1)}>Retry</button></p>}
        {loading && [topTenLabel, 'Popular ' + typeLabel, 'Top Rated ' + typeLabel, ...(type !== 'movie' ? ['New TV Shows'] : [])].map(label => <RowSkeleton key={label} title={label} />)}
        {!loading && (
          <>
            <MediaRail title={topTenLabel} items={topTenItems} to={browseHref("trending")} topTen />
            <MediaRail title={'Popular ' + typeLabel} items={data.popular} to={browseHref('popular')} />
            <MediaRail title={'Trending ' + typeLabel} items={data.trending.slice(10)} to={browseHref('trending')} />
            <MediaRail title={'Top Rated ' + typeLabel} items={data.topRated} to={browseHref('top-rated')} />
            {type !== 'movie' && <MediaRail title="New TV Shows" items={data.newShows} to="/movies/browse/new-shows?type=tv" />}
            <MediaRail title={nowPlayingLabel} items={data.nowPlaying} to={browseHref(type === 'tv' ? 'on-the-air' : 'now-playing')} />
            <MediaRail title="Coming Soon" items={data.upcoming} to={browseHref("upcoming")} />
            {data.genres.slice(0, GENRE_ROWS).map(genre => <GenreRow key={genre.mediaType + ':' + genre.externalId} genre={genre} />)}
          </>
        )}
        {!loading && !error && !featured && (
          <div className="nf-message">
            <h2>No {type === 'all' ? 'titles' : typeLabel.toLowerCase()} available right now.</h2>
            <p>Search for a title or try again later.</p>
            <Link to="/movies/search" className="nf-btn play">Search</Link>
          </div>
        )}
      </div>
    </div>
  );
}

export default function MoviesHomePage() {
  return (
    <MyListProvider>
      <HomeContent />
      <TitleModal />
    </MyListProvider>
  );
}
