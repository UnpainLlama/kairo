import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ChevronDown } from 'lucide-react';
import { ApiError, apiGet } from '../lib/api';
import { uniqueMediaSummaries, type MediaGenre, type MediaPage, type MediaQueryType, type MediaSummary, type MediaType } from '../lib/media';
import { MediaGrid } from '../components/MediaCard';
import MediaTypeFilter from '../components/MediaTypeFilter';
import { GridSkeleton, useSentinel } from '../components/MovieCard';
import { NotFoundPage } from './StaticPages';
import { MyListProvider } from '../lib/useMyList';
import { useKairoSettings } from '../lib/SettingsProvider';
import '../styles-netflix.css';

const CATEGORIES: Record<string, { title: string; kind: string }> = {
  trending: { title: 'Trending Now', kind: 'trending_week' },
  popular: { title: 'Popular', kind: 'popular' },
  'top-rated': { title: 'Top Rated', kind: 'top_rated' },
  upcoming: { title: 'Coming Soon', kind: 'upcoming' },
  'now-playing': { title: 'New Releases', kind: 'now_playing' },
  'airing-today': { title: 'Airing Today', kind: 'airing_today' },
  'on-the-air': { title: 'Currently Airing', kind: 'on_the_air' },
  'new-and-popular': { title: 'New & Popular', kind: 'trending_week' },
};

function readType(value: string | null): MediaQueryType {
  return value === 'movie' || value === 'tv' ? value : 'all';
}

function GenreMenu({ genres, activeId }: { genres: MediaGenre[]; activeId: string | null }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => { if (!ref.current?.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); window.removeEventListener('keydown', onKey); };
  }, [open]);
  if (!genres.length) return null;
  return (
    <div className="nf-genre" ref={ref}>
      <button type="button" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(value => !value)}>
        Genres <ChevronDown size={16} aria-hidden="true" />
      </button>
      {open && (
        <div className="nf-genre-menu" role="menu">
          <Link role="menuitem" to="/movies/browse/popular" className={!activeId ? 'on' : ''} onClick={() => setOpen(false)}>All Genres</Link>
          {genres.map(genre => {
            const id = genre.mediaType + ':' + genre.externalId;
            return (
              <Link role="menuitem" key={id} to={'/movies/browse/genre-' + genre.mediaType + '-' + genre.externalId} className={id === activeId ? 'on' : ''} onClick={() => setOpen(false)}>
                {genre.name} <small>{genre.mediaType === 'tv' ? 'TV' : 'Movie'}</small>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}


const LANGUAGES = [
  { code: '', label: 'All languages' }, { code: 'en', label: 'English' }, { code: 'ja', label: 'Japanese' },
  { code: 'ko', label: 'Korean' }, { code: 'zh', label: 'Chinese' }, { code: 'fr', label: 'French' },
  { code: 'es', label: 'Spanish' }, { code: 'de', label: 'German' }, { code: 'it', label: 'Italian' },
  { code: 'hi', label: 'Hindi' }, { code: 'pt', label: 'Portuguese' }, { code: 'ar', label: 'Arabic' },
  { code: 'th', label: 'Thai' }, { code: 'ru', label: 'Russian' }, { code: 'tr', label: 'Turkish' },
  { code: 'nl', label: 'Dutch' }, { code: 'sv', label: 'Swedish' }, { code: 'pl', label: 'Polish' },
  { code: 'id', label: 'Indonesian' }, { code: 'ms', label: 'Malay' }, { code: 'tl', label: 'Filipino' },
  { code: 'vi', label: 'Vietnamese' }, { code: 'da', label: 'Danish' }, { code: 'fi', label: 'Finnish' },
  { code: 'no', label: 'Norwegian' }, { code: 'el', label: 'Greek' }, { code: 'he', label: 'Hebrew' },
  { code: 'fa', label: 'Persian' }, { code: 'bn', label: 'Bengali' }, { code: 'ta', label: 'Tamil' },
  { code: 'te', label: 'Telugu' },
];

function LanguageMenu({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const selected = LANGUAGES.find(item => item.code === value) ?? LANGUAGES[0]!;
  return (
    <div className="nf-genre nf-language-menu">
      <button type="button" aria-haspopup="true" aria-expanded={open} onClick={() => setOpen(current => !current)}>
        <span>Language</span><b>{selected.label}</b><ChevronDown size={15} aria-hidden="true"/>
      </button>
      {open && <div className="nf-genre-menu nf-language-options" role="menu" aria-label="Original language">
        {LANGUAGES.map(item => <button key={item.code || 'all'} type="button" role="menuitemradio" aria-checked={value === item.code} className={value === item.code ? 'on' : ''} onClick={() => {onChange(item.code);setOpen(false);}}>
          <span>{item.label}</span>{value === item.code && <small>Selected</small>}
        </button>)}
      </div>}
    </div>
  );
}

function BrowseContent({ category, defaultType, showTypeFilter }: { category: string; defaultType: MediaQueryType; showTypeFilter: boolean }) {
  const { profile: preferences } = useKairoSettings();
  const [params, setParams] = useSearchParams();
  const language = params.get('language') ?? '';
  const selectedType = params.get('type') === null ? defaultType : readType(params.get('type'));
  const genreMatch = category.match(/^genre-(movie|tv)-(\d{1,8})$/);
  const legacyGenre = category.match(/^genre-(\d{1,8})$/);
  const genreId = genreMatch?.[2] ?? legacyGenre?.[1] ?? null;
  const genreType: MediaType | null = genreMatch ? genreMatch[1] as MediaType : legacyGenre ? 'movie' : null;
  const invalidGenre = category.startsWith('genre-') && !genreId;
  const config = CATEGORIES[category];
  const activeConfig = config ?? { title: 'Popular', kind: 'popular' };
  const mediaType: MediaQueryType = genreType && selectedType === 'all' ? genreType : selectedType;
  const [items, setItems] = useState<MediaSummary[]>([]);
  const [genres, setGenres] = useState<MediaGenre[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [more, setMore] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    setPage(1);
    setItems([]);
    setTotalPages(1);
  }, [category, mediaType, language]);

  useEffect(() => {
    const controller = new AbortController();
    const requests = mediaType === 'all'
      ? [apiGet<{ items: MediaGenre[] }>('/media/genres?type=movie&language=en-US', controller.signal),
         apiGet<{ items: MediaGenre[] }>('/media/genres?type=tv&language=en-US', controller.signal)]
      : [apiGet<{ items: MediaGenre[] }>('/media/genres?type=' + mediaType + '&language=en-US', controller.signal)];
    Promise.allSettled(requests).then(results => {
      if (controller.signal.aborted) return;
      setGenres(results.flatMap(result => result.status === 'fulfilled' ? result.value.items : []));
    });
    return () => controller.abort();
  }, [mediaType]);

  useEffect(() => {
    if (invalidGenre || (!config && !genreId)) return;
    const controller = new AbortController();
    if (page === 1) setLoading(true); else setMore(true);
    setError(null);
    const kind = category === 'now-playing' && mediaType === 'tv' ? 'on_the_air' : activeConfig.kind;
    const query = new URLSearchParams({ type: mediaType, kind, page: String(page), include_adult: String(preferences.includeAdultContent) });
    if (genreId) query.set('genres', genreId);
    if (language) query.set('language', language);
    apiGet<MediaPage>('/media/discover?' + query.toString(), controller.signal)
      .then(result => {
        if (controller.signal.aborted) return;
        setTotalPages(Math.min(result.totalPages, 500));
        setItems(previous => uniqueMediaSummaries(page === 1 ? result.items : [...previous, ...result.items]));
      })
      .catch(caught => {
        if (controller.signal.aborted || (caught instanceof DOMException && caught.name === 'AbortError')) return;
        setError(caught instanceof ApiError ? caught : new ApiError(0, 'MEDIA_UNAVAILABLE', 'Could not load these titles.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) { setLoading(false); setMore(false); }
      });
    return () => controller.abort();
  }, [activeConfig.kind, category, config, genreId, invalidGenre, language, mediaType, page, retry, preferences.includeAdultContent]);

  const genreName = useMemo(() => genres.find(genre => genre.externalId === genreId && genre.mediaType === (genreType ?? mediaType))?.name, [genres, genreId, genreType, mediaType]);
  const title = genreId ? (genreName ? genreName + (genreType === 'tv' ? ' TV Shows' : ' Movies') : 'Titles') : category === 'now-playing' && mediaType === 'tv' ? 'Currently Airing' : activeConfig.title;
  const sentinel = useSentinel(() => setPage(current => current + 1), !loading && !more && !error && page < totalPages && items.length > 0, items.length);
  if (invalidGenre || (!config && !genreId)) return <NotFoundPage />;

  return (
    <div className="nf nf-bleed nf-page">
      <header className="nf-page-head">
        <h1>{title}</h1>
        {showTypeFilter && <MediaTypeFilter />}
        <GenreMenu genres={genres} activeId={genreId ? (genreType ?? 'movie') + ':' + genreId : null} />
        <LanguageMenu value={language} onChange={value => {const next=new URLSearchParams(params);if(value)next.set('language',value);else next.delete('language');next.delete('page');setParams(next);}} />
      </header>

      {error && (
        <div className="nf-message" role="alert">
          <h2>{error.code === 'MOVIES_DISABLED' ? 'Movies are not available yet' : 'Something went wrong'}</h2>
          <p>{error.message}</p>
          <button type="button" className="nf-btn play" onClick={() => setRetry(value => value + 1)}>Try again</button>
        </div>
      )}
      {loading && <GridSkeleton />}
      {!loading && items.length > 0 && <MediaGrid items={items} />}
      {!loading && !error && items.length === 0 && (
        <div className="nf-message"><h2>No titles found here.</h2><p>Try another genre or search for a title.</p><Link to="/movies/search" className="nf-btn play">Search</Link></div>
      )}
      {more && <GridSkeleton count={6} />}
      <div ref={sentinel} className="nf-sentinel" />
    </div>
  );
}

export default function MoviesBrowsePage({ defaultType = 'all', categoryOverride, showTypeFilter }: { defaultType?: MediaQueryType; categoryOverride?: string; showTypeFilter?: boolean } = {}) {
  const { category: routeCategory = 'popular' } = useParams();
  const category = categoryOverride ?? routeCategory;
  return <MyListProvider><BrowseContent key={category + ':' + defaultType} category={category} defaultType={defaultType} showTypeFilter={showTypeFilter ?? defaultType === 'all'} /></MyListProvider>;
}
