import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search as SearchIcon } from 'lucide-react';
import { ApiError, apiGet } from '../lib/api';
import type { MediaPage, MediaQueryType, MediaSummary } from '../lib/media';
import { MediaGrid } from '../components/MediaCard';
import { GridSkeleton, useSentinel } from '../components/MovieCard';
import { MyListProvider } from '../lib/useMyList';
import { normalizeAnimeList, type AnimeTitleLite } from '../lib/animeCatalog';
import '../styles-netflix.css';

type SearchType = MediaQueryType | 'anime';
const SEARCH_TYPES: { id: SearchType; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'movie', label: 'Movies' },
  { id: 'tv', label: 'TV Shows' },
  { id: 'anime', label: 'Anime' },
];

function AnimeSearchGrid({ items }: { items: AnimeTitleLite[] }) {
  return <div className="kairo-anime-grid kairo-search-anime-grid">
    {items.map(item => <Link className="kairo-anime-card" to={'/title/anime/' + encodeURIComponent(item.id)} key={item.id}>
      <span className="kairo-anime-card-poster">{item.coverImage ? <img src={item.coverImage} alt={item.title + ' poster'} loading="lazy" decoding="async"/> : <span>No artwork</span>}
        {item.score !== undefined && <small>★ {Math.round(item.score)}%</small>}
      </span>
      <span className="kairo-anime-card-copy"><strong>{item.title}</strong><small>{[item.format,item.year??item.seasonYear,item.status?.replaceAll('_',' ').toLowerCase()].filter(Boolean).join(' · ')||'Anime'}</small></span>
    </Link>)}
  </div>;
}

function SearchContent({ query, type, params, onTypeChange, onFilterChange }: { query: string; type: SearchType; params: URLSearchParams; onTypeChange: (type: SearchType) => void; onFilterChange: (key: string, value: string) => void }) {
  const [mediaItems, setMediaItems] = useState<MediaSummary[]>([]);
  const [animeItems, setAnimeItems] = useState<AnimeTitleLite[]>([]);
  const [page, setPage] = useState(1);
  const [mediaPages, setMediaPages] = useState(1);
  const [animeHasNext, setAnimeHasNext] = useState(false);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [animeLoading, setAnimeLoading] = useState(false);
  const [mediaError, setMediaError] = useState<ApiError | null>(null);
  const [animeError, setAnimeError] = useState('');
  const [retry, setRetry] = useState(0);
  const year = params.get('year') ?? '';
  const language = params.get('language') ?? '';
  const animeGenre = params.get('animeGenre') ?? '';
  const season = params.get('season') ?? '';
  const format = params.get('format') ?? '';
  const status = params.get('status') ?? '';

  useEffect(() => {
    if (!query || type === 'anime') {
      setMediaItems([]);
      setMediaLoading(false);
      setMediaError(null);
      return;
    }
    const controller = new AbortController();
    setMediaLoading(true);
    setMediaError(null);
    const mediaParams = new URLSearchParams({ q: query, type, page: String(page) });
    if (year) mediaParams.set('year', year);
    if (language) mediaParams.set('language', language);
    apiGet<MediaPage>('/media/search?' + mediaParams.toString(), controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        setMediaPages(Math.min(result.totalPages, 500));
        setMediaItems(previous => page === 1 ? result.items : [
          ...previous,
          ...result.items.filter(item => !previous.some(saved => saved.mediaType === item.mediaType && saved.externalId === item.externalId)),
        ]);
      })
      .catch(caught => {
        if (controller.signal.aborted || (caught instanceof DOMException && caught.name === 'AbortError')) return;
        setMediaError(caught instanceof ApiError ? caught : new ApiError(0, 'MEDIA_UNAVAILABLE', 'Movie and TV search is unavailable.'));
      })
      .finally(() => { if (!controller.signal.aborted) setMediaLoading(false); });
    return () => controller.abort();
  }, [query, type, page, retry, year, language]);

  useEffect(() => {
    if (!query || (type !== 'all' && type !== 'anime')) {
      setAnimeItems([]);
      setAnimeLoading(false);
      setAnimeError('');
      return;
    }
    const controller = new AbortController();
    setAnimeLoading(true);
    setAnimeError('');
    const animeParams = new URLSearchParams({ q: query, page: String(page), sort: 'POPULARITY_DESC' });
    if (year) animeParams.set('year', year);
    if (animeGenre) animeParams.set('genre', animeGenre);
    if (season) animeParams.set('season', season);
    if (format) animeParams.set('format', format);
    if (status) animeParams.set('status', status);
    fetch('/api/anime/animeschedule/catalogue?' + animeParams.toString(), {
      credentials: 'same-origin', headers: { Accept: 'application/json' }, cache: 'no-store', signal: controller.signal,
    }).then(async response => {
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) throw new Error(payload?.error?.message ?? 'Anime search is unavailable.');
      return payload;
    }).then(payload => {
      if (controller.signal.aborted) return;
      const result = normalizeAnimeList(payload);
      setAnimeItems(previous => page === 1 ? result.items : [
        ...previous,
        ...result.items.filter(item => !previous.some(saved => saved.id === item.id)),
      ]);
      setAnimeHasNext(result.hasNextPage);
    }).catch(caught => {
      if (!controller.signal.aborted) setAnimeError(caught instanceof Error ? caught.message : 'Anime search is unavailable.');
    }).finally(() => { if (!controller.signal.aborted) setAnimeLoading(false); });
    return () => controller.abort();
  }, [query, type, page, retry, year, animeGenre, season, format, status]);

  const canLoadMore = Boolean(query) && !mediaLoading && !animeLoading && !mediaError && !animeError
    && ((type !== 'anime' && page < mediaPages) || ((type === 'all' || type === 'anime') && animeHasNext));
  const sentinel = useSentinel(() => setPage(current => current + 1), canLoadMore, mediaItems.length + animeItems.length);
  const hasAny = mediaItems.length > 0 || animeItems.length > 0;
  const empty = query && !mediaLoading && !animeLoading && !mediaError && !animeError && !hasAny;

  return <div className="nf nf-bleed nf-page kairo-unified-search">
    <header className="kairo-search-heading">
      <div><span className="kairo-browse-kicker">DISCOVER KAIRO</span><h1>Search</h1><p>Find films, series and anime in one catalogue.</p></div>
      <div className="kairo-search-count">{(mediaItems.length + animeItems.length).toLocaleString()} results loaded</div>
    </header>
    <div className="kairo-search-types" role="group" aria-label="Search category">
      {SEARCH_TYPES.map(item => <button key={item.id} type="button" aria-pressed={type === item.id} className={type === item.id ? 'active' : ''} onClick={() => onTypeChange(item.id)}>{item.label}</button>)}
    </div>
    {query && <div className="kairo-search-filters" aria-label="Search filters">
      <label>Year
        <select value={year} onChange={event => onFilterChange('year', event.target.value)}>
          <option value="">Any year</option>
          {Array.from({length: new Date().getFullYear() - 1949}, (_, index) => String(new Date().getFullYear() - index)).map(value => <option key={value}>{value}</option>)}
        </select>
      </label>
      {(type === 'all' || type === 'movie' || type === 'tv') && <label>Original language
        <select value={language} onChange={event => onFilterChange('language', event.target.value)}>
          <option value="">All languages</option>
          <option value="en-US">English</option><option value="ja-JP">Japanese</option>
          <option value="ko-KR">Korean</option><option value="zh-CN">Chinese</option>
          <option value="fr-FR">French</option><option value="es-ES">Spanish</option>
          <option value="de-DE">German</option><option value="hi-IN">Hindi</option>
        </select>
      </label>}
      {(type === 'all' || type === 'anime') && <>
        <label>Anime genre
          <select value={animeGenre} onChange={event => onFilterChange('animeGenre', event.target.value)}>
            <option value="">All genres</option>
            {['Action','Adventure','Comedy','Drama','Fantasy','Horror','Mystery','Romance','Sci-Fi','Slice of Life','Sports','Supernatural','Thriller'].map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label>Season
          <select value={season} onChange={event => onFilterChange('season', event.target.value)}>
            <option value="">Any season</option>
            {['WINTER','SPRING','SUMMER','FALL'].map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label>Format
          <select value={format} onChange={event => onFilterChange('format', event.target.value)}>
            <option value="">All formats</option>
            {['TV','TV_SHORT','MOVIE','OVA','ONA','SPECIAL','MUSIC'].map(value => <option key={value}>{value}</option>)}
          </select>
        </label>
        <label>Status
          <select value={status} onChange={event => onFilterChange('status', event.target.value)}>
            <option value="">Any status</option><option value="RELEASING">Ongoing</option>
            <option value="FINISHED">Finished</option><option value="NOT_YET_RELEASED">Upcoming</option>
          </select>
        </label>
      </>}
      <button type="button" onClick={() => onFilterChange('clear','')}>Clear filters</button>
    </div>}
    {!query && <div className="kairo-search-empty">
      <span><SearchIcon size={28}/></span><h2>What are you looking for?</h2>
      <p>Search by title, keyword or franchise using the search field in the header.</p>
      <Link to="/browse">Explore the catalogue</Link>
    </div>}
    {query && <p className="nf-search-line">Results for <b>{query}</b></p>}
    {mediaLoading && query && <><div className="kairo-search-section-title">Movies &amp; TV</div><GridSkeleton count={8}/></>}
    {mediaError && <div className="nf-message" role="alert"><h2>Movies &amp; TV search unavailable</h2><p>{mediaError.message}</p><button type="button" className="nf-btn play" onClick={() => setRetry(value => value + 1)}>Try again</button></div>}
    {!mediaLoading && !mediaError && mediaItems.length > 0 && <section className="kairo-search-results-section"><h2 className="kairo-search-section-title">{type === 'movie' ? 'Movies' : type === 'tv' ? 'TV Shows' : 'Movies & TV'}</h2><MediaGrid items={mediaItems}/></section>}
    {animeLoading && query && (type === 'anime' || type === 'all') && <section className="kairo-search-results-section"><h2 className="kairo-search-section-title">Anime</h2><div className="kairo-anime-grid">{Array.from({length:8},(_,index)=><div className="kairo-anime-skeleton" key={index}/>)}</div></section>}
    {animeError && <div className="kairo-search-feed-error" role="alert"><span>{animeError}</span><button type="button" onClick={() => setRetry(value => value + 1)}>Retry</button></div>}
    {!animeLoading && !animeError && animeItems.length > 0 && <section className="kairo-search-results-section"><h2 className="kairo-search-section-title">Anime</h2><AnimeSearchGrid items={animeItems}/></section>}
    {empty && <div className="nf-message nf-nomatch"><h2>No matches found for “{query}”</h2><p>Try a different title or remove a category filter.</p><Link to="/browse" className="nf-btn play">Browse catalogue</Link></div>}
    {(mediaLoading || animeLoading) && page > 1 && <GridSkeleton count={4}/>}
    <div ref={sentinel} className="nf-sentinel"/>
  </div>;
}

export default function MoviesSearchPage() {
  const [params, setParams] = useSearchParams();
  const query = (params.get('q') ?? '').trim().slice(0, 200);
  const rawType = params.get('type');
  const type: SearchType = rawType === 'movie' || rawType === 'tv' || rawType === 'anime' ? rawType : 'all';
  const onTypeChange = (nextType: SearchType) => {
    const next = new URLSearchParams(params);
    if (nextType === 'all') next.delete('type'); else next.set('type', nextType);
    next.delete('page');
    setParams(next);
  };
  const onFilterChange = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (key === 'clear') {
      ['year','language','animeGenre','season','format','status','page'].forEach(name => next.delete(name));
    } else {
      if (value) next.set(key, value); else next.delete(key);
      next.delete('page');
    }
    setParams(next);
  };
  return <MyListProvider><SearchContent key={params.toString()} query={query} type={type} params={params} onTypeChange={onTypeChange} onFilterChange={onFilterChange}/></MyListProvider>;
}
