import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import MoviesBrowsePage from './MoviesBrowsePage';

type JsonRecord = Record<string, unknown>;
type AnimeCardData = {
  id: string;
  title: string;
  nativeTitle?: string;
  poster?: string;
  format?: string;
  status?: string;
  year?: number;
  score?: number;
};

const CATEGORIES = [
  { id: 'trending', label: 'Trending' },
  { id: 'popular', label: 'Popular' },
  { id: 'top-rated', label: 'Top Rated' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'recent', label: 'Recently Updated' },
  { id: 'seasonal', label: 'Seasonal' },
];

function record(value: unknown): JsonRecord | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as JsonRecord
    : null;
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

function number(value: unknown): number | undefined {
  const parsed = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(parsed) ? parsed : undefined;
}

function imageUrl(value: unknown): string | undefined {
  if (typeof value === 'string' && value.startsWith('https://')) return value;
  const item = record(value);
  if (!item) return undefined;
  return [item.extraLarge, item.large, item.medium, item.url].find(value => typeof value === 'string' && value.startsWith('https://')) as string | undefined;
}

function unwrap(payload: unknown): unknown {
  let current = payload;
  for (let index = 0; index < 4; index += 1) {
    const item = record(current);
    if (!item || item.data === undefined) break;
    current = item.data;
  }
  return current;
}

function rowsFrom(payload: unknown): unknown[] {
  const root = unwrap(payload);
  if (Array.isArray(root)) return root;
  const item = record(root);
  for (const key of ['results', 'items', 'media', 'anime', 'entries']) {
    if (Array.isArray(item?.[key])) return item[key] as unknown[];
  }
  return [];
}

function normalizeAnime(value: unknown): AnimeCardData | null {
  const item = record(value);
  if (!item) return null;
  const titleValue = record(item.title);
  const title = text(titleValue?.english)
    ?? text(item.englishTitle)
    ?? text(titleValue?.romaji)
    ?? text(item.romajiTitle)
    ?? text(titleValue?.userPreferred)
    ?? text(item.name)
    ?? text(titleValue?.native)
    ?? text(item.title)
    ?? 'Untitled anime';
  const rawId = item.id ?? item.route ?? item.slug ?? item.malId;
  if (rawId === undefined || rawId === null) return null;
  const startDate = record(item.startDate);
  return {
    id: String(rawId),
    title,
    nativeTitle: text(titleValue?.native) ?? text(item.nativeTitle),
    poster: imageUrl(item.coverImage) ?? imageUrl(item.poster) ?? imageUrl(item.image),
    format: text(item.format),
    status: text(item.status),
    year: number(item.year) ?? number(item.seasonYear) ?? number(startDate?.year),
    score: number(item.averageScore) ?? number(item.meanScore) ?? number(item.score),
  };
}

function currentSeason(): string {
  const month = new Date().getMonth();
  return month < 3 ? 'WINTER' : month < 6 ? 'SPRING' : month < 9 ? 'SUMMER' : 'FALL';
}

function categoryNames(payload: unknown): string[] {
  const root = unwrap(payload);
  const item = record(root);
  const values = Array.isArray(root) ? root : item?.categories ?? item?.items ?? item?.results ?? [];
  return Array.isArray(values) ? values.map(value => {
    if (typeof value === 'string') return value.trim();
    const entry = record(value);
    return text(entry?.name) ?? text(entry?.title) ?? '';
  }).filter(Boolean) : [];
}

function AnimeBrowseContent({ category, params, setParams }: {
  category: string;
  params: URLSearchParams;
  setParams: (next: URLSearchParams) => void;
}) {
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1);
  const [items, setItems] = useState<AnimeCardData[]>([]);
  const [genres, setGenres] = useState<string[]>([]);
  const [studios, setStudios] = useState<string[]>([]);
  const [sources, setSources] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [hasNextPage, setHasNextPage] = useState(false);
  const [retry, setRetry] = useState(0);

  const seasonalPreset = category === 'seasonal' || category === 'trending';
  const effectiveSeason = params.get('season') ?? (seasonalPreset ? currentSeason() : '');
  const effectiveYear = params.get('year') ?? (seasonalPreset ? String(new Date().getFullYear()) : '');

  const query = useMemo(() => {
    const value = new URLSearchParams({ page: String(page) });
    const sort = params.get('sort')
      ?? (category === 'top-rated' ? 'SCORE_DESC' : category === 'recent' || category === 'upcoming' ? 'START_DATE_DESC' : 'POPULARITY_DESC');
    value.set('sort', sort);
    const genre = params.get('animeGenre');
    const studio = params.get('studio');
    const source = params.get('source');
    const format = params.get('format');
    const status = params.get('status');
    const duration = params.get('duration');
    const episodes = params.get('episodes');
    if (genre) value.set('genre', genre);
    if (studio) value.set('studio', studio);
    if (source) value.set('source', source);
    if (effectiveYear) value.set('year', effectiveYear);
    if (effectiveSeason) value.set('season', effectiveSeason);
    if (format) value.set('format', format);
    if (duration) value.set('duration', duration);
    if (episodes) value.set('episodes', episodes);
    if (status) value.set('status', status);
    if (category === 'upcoming') value.set('status', 'NOT_YET_RELEASED');
    return value.toString();
  }, [category, effectiveSeason, effectiveYear, page, params]);

  useEffect(() => {
    const controller = new AbortController();
    const loadCategories = async (name: 'genres' | 'studios' | 'sources') => {
      try {
        const response = await fetch('/api/anime/animeschedule/categories/' + name, {
          credentials: 'same-origin',
          headers: { Accept: 'application/json' },
          cache: 'no-store',
          signal: controller.signal,
        });
        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload?.success) return [];
        return categoryNames(payload);
      } catch {
        return [];
      }
    };
    Promise.all([
      loadCategories('genres'),
      loadCategories('studios'),
      loadCategories('sources'),
    ]).then(([genreNames, studioNames, sourceNames]) => {
      if (controller.signal.aborted) return;
      setGenres(genreNames);
      setStudios(studioNames);
      setSources(sourceNames);
    }).catch(() => {
      // Filter metadata is optional; catalogue results remain usable when a list is unavailable.
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    fetch('/api/anime/animeschedule/catalogue?' + query, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    }).then(async response => {
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) {
        throw new Error(payload?.error?.message ?? 'Anime catalogue is temporarily unavailable.');
      }
      return payload.data ?? payload;
    }).then(payload => {
      if (controller.signal.aborted) return;
      const root = record(unwrap(payload));
      const normalized = rowsFrom(payload).map(normalizeAnime).filter((item): item is AnimeCardData => item !== null);
      setItems(normalized);
      const total = number(root?.total) ?? number(root?.totalCount);
      const perPage = number(root?.perPage) ?? number(root?.per_page) ?? 20;
      setHasNextPage(typeof root?.hasNextPage === 'boolean'
        ? root.hasNextPage
        : typeof root?.hasNext === 'boolean'
          ? root.hasNext
          : total !== undefined ? page * perPage < total : normalized.length >= perPage);
    }).catch(caught => {
      if (!controller.signal.aborted) setError(caught instanceof Error ? caught.message : 'Anime catalogue is temporarily unavailable.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [page, query, retry]);

  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setParams(next);
  }

  function resetFilters() {
    setParams(new URLSearchParams({ genre: 'anime', category }));
  }

  const title = CATEGORIES.find(item => item.id === category)?.label ?? 'Anime';

  return (
    <section className="kairo-browse-results" aria-labelledby="kairo-anime-browse-heading">
      <div className="kairo-browse-title-row">
        <div>
          <span className="kairo-browse-kicker">KAIRO CATALOGUE</span>
          <h1 id="kairo-anime-browse-heading">{title} Anime</h1>
          <p>Discover and refine anime from the AnimeSchedule catalogue.</p>
        </div>
        <span className="kairo-browse-source">AnimeSchedule</span>
      </div>
      <div className="kairo-browse-category-row" role="group" aria-label="Anime category">
        {CATEGORIES.map(item => (
          <button key={item.id} type="button" aria-pressed={category === item.id} onClick={() => update('category', item.id)}>
            {item.label}
          </button>
        ))}
      </div>
      <div className="kairo-anime-filters kairo-anime-filters-expanded">
        <label>Genre
          <select value={params.get('animeGenre') ?? ''} onChange={event => update('animeGenre', event.target.value)}>
            <option value="">All genres</option>
            {genres.map(genre => <option key={genre} value={genre}>{genre}</option>)}
          </select>
        </label>
        <label>Studio
          <select value={params.get('studio') ?? ''} onChange={event => update('studio', event.target.value)}>
            <option value="">All studios</option>
            {studios.map(studio => <option key={studio} value={studio}>{studio}</option>)}
          </select>
        </label>
        <label>Source
          <select value={params.get('source') ?? ''} onChange={event => update('source', event.target.value)}>
            <option value="">All sources</option>
            {sources.map(source => <option key={source} value={source}>{source}</option>)}
          </select>
        </label>
        <label>Year
          <select value={effectiveYear} onChange={event => update('year', event.target.value)}>
            <option value="">Any year</option>
            {Array.from({ length: new Date().getFullYear() - 1959 }, (_, index) => String(new Date().getFullYear() - index)).map(year => <option key={year}>{year}</option>)}
          </select>
        </label>
        <label>Season
          <select value={effectiveSeason} onChange={event => update('season', event.target.value)}>
            <option value="">Any season</option>
            {['WINTER', 'SPRING', 'SUMMER', 'FALL'].map(season => <option key={season}>{season}</option>)}
          </select>
        </label>
        <label>Format
          <select value={params.get('format') ?? ''} onChange={event => update('format', event.target.value)}>
            <option value="">All formats</option>
            {['TV', 'TV_SHORT', 'MOVIE', 'OVA', 'ONA', 'SPECIAL', 'MUSIC'].map(format => <option key={format}>{format}</option>)}
          </select>
        </label>
        <label>Status
          <select value={params.get('status') ?? ''} onChange={event => update('status', event.target.value)}>
            <option value="">Any status</option>
            <option value="RELEASING">Ongoing</option>
            <option value="FINISHED">Finished</option>
            <option value="NOT_YET_RELEASED">Upcoming</option>
          </select>
        </label>
        <label>Episode length
          <select value={params.get('duration') ?? ''} onChange={event => update('duration', event.target.value)}>
            <option value="">Any length</option>
            <option value="0-24">Under 25 min</option>
            <option value="25-45">25–45 min</option>
            <option value="46-90">46–90 min</option>
            <option value="91-240">Over 90 min</option>
          </select>
        </label>
        <label>Episode count
          <select value={params.get('episodes') ?? ''} onChange={event => update('episodes', event.target.value)}>
            <option value="">Any count</option>
            <option value="1-12">1–12</option>
            <option value="13-24">13–24</option>
            <option value="25-50">25–50</option>
            <option value="51-100">51–100</option>
            <option value="101-9999">101+</option>
          </select>
        </label>
        <label>Sort
          <select value={params.get('sort') ?? ''} onChange={event => update('sort', event.target.value)}>
            <option value="">Recommended</option>
            <option value="POPULARITY_DESC">Most popular</option>
            <option value="SCORE_DESC">Highest rated</option>
            <option value="START_DATE_DESC">Release date</option>
            <option value="TITLE_ROMAJI">Title</option>
          </select>
        </label>
        <button type="button" className="kairo-browse-reset" onClick={resetFilters}>Reset filters</button>
      </div>

      <div className="kairo-browse-result-meta">
        <span>{loading ? 'Loading Anime…' : items.length + ' titles on this page'}</span>
        <span>Page {page}</span>
      </div>
      {error && <div className="kairo-browse-state" role="alert"><p>{error}</p><button type="button" onClick={() => setRetry(value => value + 1)}>Try again</button></div>}
      {loading && <div className="kairo-anime-grid" aria-label="Loading anime" role="status">{Array.from({ length: 12 }, (_, index) => <div className="kairo-anime-skeleton" key={index} />)}</div>}
      {!loading && !error && items.length === 0 && <div className="kairo-browse-state"><h2>No Anime found</h2><p>Try another category or remove one of the filters.</p></div>}
      {!loading && !error && items.length > 0 && (
        <div className="kairo-anime-grid">
          {items.map(item => (
            <Link className="kairo-anime-card" to={'/title/anime/' + encodeURIComponent(item.id)} key={item.id}>
              <span className="kairo-anime-card-poster">
                {item.poster ? <img src={item.poster} alt={item.title + ' poster'} loading="lazy" decoding="async" /> : <span>No artwork</span>}
                {item.score !== undefined && <small>★ {Math.round(item.score)}%</small>}
              </span>
              <span className="kairo-anime-card-copy">
                <strong>{item.title}</strong>
                <small>{[item.format, item.year, item.status?.replaceAll('_', ' ').toLowerCase()].filter(Boolean).join(' · ') || 'Anime'}</small>
              </span>
            </Link>
          ))}
        </div>
      )}
      {!loading && items.length > 0 && (
        <div className="kairo-browse-pagination">
          <button type="button" disabled={page <= 1} onClick={() => update('page', String(page - 1))}>Previous</button>
          <span>Page {page}</span>
          <button type="button" disabled={!hasNextPage} onClick={() => update('page', String(page + 1))}>Next</button>
        </div>
      )}
    </section>
  );
}

export default function BrowsePage() {
  const { category: routeCategory } = useParams();
  const [params, setParams] = useSearchParams();
  const isAnime = params.get('genre') === 'anime' || routeCategory === 'anime' || routeCategory === 'seasonal';
  const category = params.get('category') ?? routeCategory ?? 'trending';
  const selectedType = params.get('type') === 'movie' || params.get('type') === 'tv' ? params.get('type') : 'all';

  function selectCategory(value: string) {
    const next = new URLSearchParams(params);
    next.set('category', value);
    next.delete('page');
    setParams(next);
  }

  function selectTab(value: 'all' | 'movie' | 'tv' | 'anime') {
    const next = new URLSearchParams(params);
    if (value === 'anime') {
      next.set('genre', 'anime');
      next.delete('type');
      next.delete('category');
    } else {
      next.delete('genre');
      if (value === 'all') next.delete('type');
      else next.set('type', value);
    }
    next.delete('page');
    setParams(next);
  }

  return (
    <main className="kairo-browse-page">
      <header className="kairo-browse-global-head">
        <div>
          <span className="kairo-browse-kicker">DISCOVER KAIRO</span>
          <h1>Browse</h1>
        </div>
        <nav className="kairo-browse-tabs" aria-label="Browse media type">
          <button type="button" aria-pressed={!isAnime && selectedType === 'all'} onClick={() => selectTab('all')}>All</button>
          <button type="button" aria-pressed={!isAnime && selectedType === 'movie'} onClick={() => selectTab('movie')}>Movies</button>
          <button type="button" aria-pressed={!isAnime && selectedType === 'tv'} onClick={() => selectTab('tv')}>TV Shows</button>
          <button type="button" aria-pressed={isAnime} onClick={() => selectTab('anime')}>Anime</button>
        </nav>
      </header>
      {!isAnime && <div className="kairo-browse-category-row" role="group" aria-label="Browse category">
        {[
          { id: 'trending', label: 'Trending' },
          { id: 'popular', label: 'Popular' },
          { id: 'top-rated', label: 'Top Rated' },
          { id: 'upcoming', label: 'Coming Soon' },
          { id: 'now-playing', label: 'New Releases' },
          ...(selectedType === 'movie' ? [] : [{ id: 'airing-today', label: 'Airing Today' }]),
        ].map(item => <button key={item.id} type="button" aria-pressed={category === item.id} onClick={() => selectCategory(item.id)}>{item.label}</button>)}
      </div>}
      {isAnime
        ? <AnimeBrowseContent category={category} params={params} setParams={setParams} />
        : <MoviesBrowsePage defaultType="all" categoryOverride={category} showTypeFilter={false} />}
    </main>
  );
}
