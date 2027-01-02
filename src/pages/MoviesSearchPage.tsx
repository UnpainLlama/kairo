import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Search as SearchIcon } from 'lucide-react';
import { ApiError, apiGet } from '../lib/api';
import type { MediaPage, MediaQueryType, MediaSummary } from '../lib/media';
import { MediaGrid } from '../components/MediaCard';
import { GridSkeleton, useSentinel } from '../components/MovieCard';
import { MyListProvider } from '../lib/useMyList';
import { useKairoSettings } from '../lib/SettingsProvider';
import { normalizeAnimeList, type AnimeTitleLite } from '../lib/animeCatalog';
import { clearRecentSearches, getRecentSearches, KAIRO_SEARCH_HISTORY_EVENT, rememberSearch } from '../lib/searchHistory';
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
  const { profile: preferences } = useKairoSettings();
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
  const animeStudio = params.get('studio') ?? '';
  const animeSource = params.get('source') ?? '';
  const duration = params.get('duration') ?? '';
  const episodeCount = params.get('episodes') ?? '';
  const sort = params.get('sort') ?? 'POPULARITY_DESC';

  useEffect(() => {
    if (!query || type === 'anime') {
      setMediaItems([]);
      setMediaLoading(false);
      setMediaError(null);
      return;
    }
    if (page > mediaPages) {
      setMediaLoading(false);
      return;
    }
    const controller = new AbortController();
    setMediaLoading(true);
    setMediaError(null);
    const mediaParams = new URLSearchParams({ q: query, type, page: String(page), include_adult: String(preferences.includeAdultContent) });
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
  }, [query, type, page, retry, year, language, mediaPages, preferences.includeAdultContent]);

  useEffect(() => {
    if (!query || (type !== 'all' && type !== 'anime')) {
      setAnimeItems([]);
      setAnimeLoading(false);
      setAnimeError('');
      return;
    }
    if (page > 1 && !animeHasNext) {
      setAnimeLoading(false);
      return;
    }
    const controller = new AbortController();
    setAnimeLoading(true);
    setAnimeError('');
    const animeParams = new URLSearchParams({ q: query, page: String(page), sort });
    if (year) animeParams.set('year', year);
    if (animeGenre) animeParams.set('genre', animeGenre);
    if (season) animeParams.set('season', season);
    if (format) animeParams.set('format', format);
    if (status) animeParams.set('status', status);
    if (animeStudio) animeParams.set('studio', animeStudio);
    if (animeSource) animeParams.set('source', animeSource);
    if (duration) animeParams.set('duration', duration);
    if (episodeCount) animeParams.set('episodes', episodeCount);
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
  }, [query, type, page, retry, year, animeGenre, season, format, status, animeStudio, animeSource, duration, episodeCount, sort, animeHasNext]);

  const mediaCanLoadMore = type !== 'anime' && !mediaError && page < mediaPages;
  const animeCanLoadMore = (type === 'all' || type === 'anime') && !animeError && animeHasNext;
  const canLoadMore = Boolean(query) && !mediaLoading && !animeLoading && (mediaCanLoadMore || animeCanLoadMore);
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
        <label>Studio
          <input type="search" value={animeStudio} placeholder="Studio name" onChange={event => onFilterChange('studio', event.target.value)}/>
        </label>
        <label>Source
          <input type="search" value={animeSource} placeholder="Manga, novel, game…" onChange={event => onFilterChange('source', event.target.value)}/>
        </label>
        <label>Episode length
          <select value={duration} onChange={event => onFilterChange('duration', event.target.value)}>
            <option value="">Any length</option><option value="0-24">Under 25 min</option>
            <option value="25-45">25–45 min</option><option value="46-90">46–90 min</option><option value="91-240">Over 90 min</option>
          </select>
        </label>
        <label>Episode count
          <select value={episodeCount} onChange={event => onFilterChange('episodes', event.target.value)}>
            <option value="">Any count</option><option value="1-12">1–12</option><option value="13-24">13–24</option>
            <option value="25-50">25–50</option><option value="51-100">51–100</option><option value="101-9999">101+</option>
          </select>
        </label>
        <label>Sort
          <select value={sort} onChange={event => onFilterChange('sort', event.target.value)}>
            <option value="POPULARITY_DESC">Most popular</option><option value="SCORE_DESC">Highest rated</option>
            <option value="START_DATE_DESC">Release date</option><option value="TITLE_ROMAJI">Title</option>
          </select>
        </label>
      </>}
      <button type="button" onClick={() => onFilterChange('clear','')}>Clear filters</button>
    </div>}
    {!query && <RecentSearchPanel/>}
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

function RecentSearchPanel() {
  const [recent, setRecent] = useState(() => getRecentSearches());
  useEffect(() => {
    const refresh = () => setRecent(getRecentSearches());
    window.addEventListener('storage', refresh);
    window.addEventListener(KAIRO_SEARCH_HISTORY_EVENT, refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener(KAIRO_SEARCH_HISTORY_EVENT, refresh);
    };
  }, []);
  return <div className="kairo-search-empty kairo-search-recent">
    <span><SearchIcon size={28}/></span>
    <h2>What are you looking for?</h2>
    <p>Search by title, keyword or franchise using the field in the header.</p>
    {recent.length > 0 && <section aria-labelledby="kairo-recent-searches-heading">
      <div><h3 id="kairo-recent-searches-heading">Recent searches</h3>
        <button type="button" onClick={() => {clearRecentSearches();setRecent([]);}}>Clear history</button>
      </div>
      <ul>{recent.map(item => <li key={item.query.toLowerCase()}><Link to={'/search?q='+encodeURIComponent(item.query)}>{item.query}</Link></li>)}</ul>
    </section>}
    <Link to="/browse">Explore the catalogue</Link>
  </div>;
}

export default function MoviesSearchPage() {
  const [params, setParams] = useSearchParams();
  const query = (params.get('q') ?? '').trim().slice(0, 200);
  useEffect(() => { if (query.length >= 2) rememberSearch(query); }, [query]);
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
      ['year','language','animeGenre','season','format','status','studio','source','duration','episodes','sort','page'].forEach(name => next.delete(name));
    } else {
      if (value) next.set(key, value); else next.delete(key);
      next.delete('page');
    }
    setParams(next);
  };
  return <MyListProvider><SearchContent key={params.toString()} query={query} type={type} params={params} onTypeChange={onTypeChange} onFilterChange={onFilterChange}/></MyListProvider>;
}
