import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, History, Search, X } from 'lucide-react';
import { apiGetWithMeta, isAbort } from '../lib/api';
import { buildYouTubeSearchSuggestions, normalizeRecentYouTubeSearches, YOUTUBE_RECENT_SEARCHES_KEY } from '../lib/youtubeSearchSuggestions';
import { mediaHref, type MediaPage, type MediaSummary } from '../lib/media';
import { normalizeAnimeList, type AnimeTitleLite } from '../lib/animeCatalog';
import { clearRecentSearches, getRecentSearches, KAIRO_SEARCH_HISTORY_EVENT, rememberSearch, type RecentSearch } from '../lib/searchHistory';

type MediaSuggestionState =
  | { q: string; status: 'ok'; items: MediaSummary[]; total: number }
  | { q: string; status: 'error' };
type AnimeSuggestionState =
  | { q: string; status: 'ok'; items: AnimeTitleLite[] }
  | { q: string; status: 'error' };

export default function SearchBar({ mode = 'movies' }: { mode?: 'movies' | 'youtube' }) {
  const isYouTube = mode === 'youtube';
  const navigate = useNavigate();
  const location = useLocation();
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [mediaResult, setMediaResult] = useState<MediaSuggestionState | null>(null);
  const [animeResult, setAnimeResult] = useState<AnimeSuggestionState | null>(null);
  const [recentSearches, setRecentSearches] = useState<RecentSearch[]>([]);
  const [recentYouTubeQueries, setRecentYouTubeQueries] = useState<string[]>([]);
  const query = text.trim();
  const maxLength = isYouTube ? 80 : 120;
  const mediaLabel = isYouTube ? 'YouTube videos' : 'KAIRO titles';
  const youtubeSuggestions = useMemo(
    () => buildYouTubeSearchSuggestions(query, recentYouTubeQueries),
    [query, recentYouTubeQueries],
  );

  useEffect(() => {
    const onSearchPage = isYouTube ? location.pathname === '/youtube/search' : location.pathname === '/search' || location.pathname === '/movies/search';
    setText(onSearchPage ? (new URLSearchParams(location.search).get('q') ?? '').slice(0, maxLength) : '');
    setOpen(false);
    setActive(-1);
  }, [isYouTube, location.pathname, location.search, maxLength]);

  useEffect(() => {
    if (isYouTube) return;
    const refresh = () => setRecentSearches(getRecentSearches());
    refresh();
    window.addEventListener('storage', refresh);
    window.addEventListener(KAIRO_SEARCH_HISTORY_EVENT, refresh);
    return () => {
      window.removeEventListener('storage', refresh);
      window.removeEventListener(KAIRO_SEARCH_HISTORY_EVENT, refresh);
    };
  }, [isYouTube]);

  useEffect(() => {
    if (!isYouTube) return;
    try {
      const saved = normalizeRecentYouTubeSearches(JSON.parse(localStorage.getItem(YOUTUBE_RECENT_SEARCHES_KEY) ?? '[]'));
      setRecentYouTubeQueries(saved);
    } catch {
      setRecentYouTubeQueries([]);
    }
  }, [isYouTube]);

  useEffect(() => {
    if (isYouTube || query.length < 2 || !open || (location.pathname === '/search' || location.pathname === '/movies/search')) {
      setMediaResult(null);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ q: query, type: 'all', page: '1' });
      apiGetWithMeta<MediaPage>('/media/search?' + params.toString(), controller.signal)
        .then(({ data, meta }) => setMediaResult({ q: query, status: 'ok', items: data.items, total: meta.total ?? data.totalResults }))
        .catch((error: unknown) => { if (!isAbort(error)) setMediaResult({ q: query, status: 'error' }); });
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [isYouTube, query, open, location.pathname]);

  useEffect(() => {
    if (isYouTube || query.length < 2 || !open || location.pathname === '/search' || location.pathname === '/movies/search') {
      setAnimeResult(null);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ q: query, page: '1', sort: 'POPULARITY_DESC' });
      fetch('/api/anime/animeschedule/catalogue?' + params.toString(), {
        credentials: 'same-origin', headers: { Accept: 'application/json' }, cache: 'no-store', signal: controller.signal,
      }).then(async response => {
        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload?.success) throw new Error('Anime suggestions are unavailable.');
        return payload;
      }).then(payload => {
        if (!controller.signal.aborted) setAnimeResult({ q: query, status: 'ok', items: normalizeAnimeList(payload).items.slice(0, 5) });
      }).catch(() => {
        if (!controller.signal.aborted) setAnimeResult({ q: query, status: 'error' });
      });
    }, 300);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [isYouTube, query, open, location.pathname]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const element = document.activeElement;
      const typing = element instanceof HTMLElement && (
        element.tagName === 'INPUT' || element.tagName === 'TEXTAREA' ||
        element.tagName === 'SELECT' || element.isContentEditable
      );
      if (((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') ||
          (event.key === '/' && !typing && !event.ctrlKey && !event.metaKey)) {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    const onDown = (event: MouseEvent) => { if (!rootRef.current?.contains(event.target as Node)) setOpen(false); };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => { window.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown); };
  }, []);

  const searching = query.length >= 2;
  const onResultsPage = isYouTube ? location.pathname === '/youtube/search' : location.pathname === '/search' || location.pathname === '/movies/search';
  const mediaItems = mediaResult?.q === query && mediaResult.status === 'ok' ? mediaResult.items : [];
  const animeItems = animeResult?.q === query && animeResult.status === 'ok' ? animeResult.items : [];
  const suggestionCount = mediaItems.length + animeItems.length;
  const showPanel = open && !onResultsPage && (searching || recentSearches.length > 0);
  const resultsHref = (term = query) => isYouTube
    ? '/youtube/search?q=' + encodeURIComponent(term.trim().slice(0, maxLength))
    : '/search?q=' + encodeURIComponent(term.trim().slice(0, maxLength));

  const go = (path: string) => {
    setOpen(false);
    setActive(-1);
    inputRef.current?.blur();
    navigate(path);
  };

  const submitKairoSearch = (term: string) => {
    const clean = term.trim().replace(/\s+/g, ' ').slice(0, 120);
    if (clean.length < 2) { inputRef.current?.focus(); return; }
    setRecentSearches(rememberSearch(clean));
    go(resultsHref(clean));
  };

  const submitYouTubeSearch = (term: string) => {
    const clean = term.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (clean.length < 2) { inputRef.current?.focus(); return; }
    const next = normalizeRecentYouTubeSearches([
      clean,
      ...recentYouTubeQueries.filter((item) => item.toLowerCase() !== clean.toLowerCase()),
    ]);
    setRecentYouTubeQueries(next);
    try { localStorage.setItem(YOUTUBE_RECENT_SEARCHES_KEY, JSON.stringify(next)); } catch { /* storage may be unavailable */ }
    go(resultsHref(clean));
  };

  const onKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
      const count = isYouTube ? youtubeSuggestions.length : (searching ? suggestionCount : recentSearches.length);
      setActive((index) => count ? (event.key === 'ArrowDown' ? (index + 1) % count : (index <= 0 ? count - 1 : index - 1)) : -1);
    } else if (event.key === 'Escape') {
      setOpen(false);
      setActive(-1);
      inputRef.current?.blur();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (isYouTube) submitYouTubeSearch(youtubeSuggestions[active] ?? query);
      else {
        if (!searching && active >= 0 && active < recentSearches.length) submitKairoSearch(recentSearches[active]!.query);
        else if (active >= 0 && active < mediaItems.length) { rememberSearch(query); go(mediaHref(mediaItems[active]!)); }
        else if (active >= mediaItems.length && active < suggestionCount) {
          const anime = animeItems[active - mediaItems.length];
          if (anime) { rememberSearch(query); setRecentSearches(getRecentSearches()); go('/title/anime/' + encodeURIComponent(anime.id)); }
          else if (searching) submitKairoSearch(query);
        } else if (searching) submitKairoSearch(query);
      }
    }
  };

  return (
    <div className="kc-search-wrap" ref={rootRef} role="search">
      <div className={`kc-top-search${open ? ' focused' : ''}`}>
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label={`Search ${mediaLabel}`}
          aria-expanded={showPanel}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          maxLength={maxLength}
          placeholder={isYouTube ? 'Search YouTube...' : 'Search KAIRO titles...'}
          value={text}
          onChange={(event) => { setText(event.target.value); setActive(-1); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
        />
        {text && <button type="button" className="kc-top-clear" aria-label="Clear search" onClick={() => {
          setText('');
          setActive(-1);
          if (onResultsPage) go(isYouTube ? '/youtube/search' : '/search');
          else inputRef.current?.focus();
        }}><X size={15} aria-hidden="true" /></button>}
        <button type="button" className="kc-top-go" aria-label="Search" onClick={() => {
          if (isYouTube) submitYouTubeSearch(query);
          else if (searching) submitKairoSearch(query);
          else inputRef.current?.focus();
        }}><Search size={16} aria-hidden="true" /></button>
      </div>

      {showPanel && isYouTube && (
        <div className="kc-suggest kc-yt-suggest" id={listId} role="listbox" aria-label="YouTube search suggestions">
          <div className="kc-yt-suggest-heading">Suggestions</div>
          {youtubeSuggestions.map((suggestion, index) => (
            <button key={suggestion} type="button" role="option" id={`${listId}-${index}`}
              aria-selected={index === active} className={`kc-yt-suggest-row${index === active ? ' active' : ''}`}
              onMouseEnter={() => setActive(index)} onClick={() => submitYouTubeSearch(suggestion)}>
              {recentYouTubeQueries.some((item) => item.toLowerCase() === suggestion.toLowerCase())
                ? <History size={16} aria-hidden="true" /> : <Search size={16} aria-hidden="true" />}
              <span>{suggestion}</span>
            </button>
          ))}
          <button type="button" className="kc-yt-suggest-exact" onClick={() => submitYouTubeSearch(query)}>
            <Search size={15} aria-hidden="true" /><span>Search for <b>{query}</b></span>
          </button>
        </div>
      )}

      {showPanel && !isYouTube && (
        <div className="kc-suggest kc-movie-suggest" id={listId} role="listbox" aria-label="KAIRO search suggestions">
          {!searching && recentSearches.length > 0 && <>
            <div className="kc-yt-suggest-heading">Recent searches</div>
            {recentSearches.map((entry, index) => <button key={entry.query.toLowerCase()} type="button" role="option"
              id={`${listId}-${index}`} aria-selected={index === active}
              className={`kc-yt-suggest-row${index === active ? ' active' : ''}`}
              onMouseEnter={() => setActive(index)} onClick={() => submitKairoSearch(entry.query)}>
              <History size={15} aria-hidden="true"/><span>{entry.query}</span>
            </button>)}
            <button type="button" className="kc-yt-suggest-exact" onClick={() => {clearRecentSearches();setRecentSearches([]);}}>
              <X size={14} aria-hidden="true"/><span>Clear recent searches</span>
            </button>
          </>}
          {searching && <>
          {(!mediaResult || mediaResult.q !== query) && <p className="kc-suggest-note" role="status">Searching Movies and TV…</p>}
          {(!animeResult || animeResult.q !== query) && <p className="kc-suggest-note" role="status">Searching Anime…</p>}
          {mediaResult?.q === query && mediaResult.status === 'error' && <p className="kc-suggest-note" role="alert">Movies and TV search is unavailable right now.</p>}
          {animeResult?.q === query && animeResult.status === 'error' && <p className="kc-suggest-note" role="alert">Anime suggestions are unavailable right now.</p>}
          {mediaResult?.q === query && mediaResult.status === 'ok' && mediaItems.length === 0 && <p className="kc-suggest-note" role="status">No Movies or TV matches.</p>}
          {mediaItems.map((media, index) => (
            <Link key={media.mediaType + ':' + media.providerId + ':' + media.externalId} id={`${listId}-${index}`} role="option"
              aria-selected={index === active} className={`kc-suggest-row${index === active ? ' active' : ''}`}
              to={mediaHref(media)} onMouseEnter={() => setActive(index)}
              onClick={() => { rememberSearch(query); setRecentSearches(getRecentSearches()); setOpen(false); inputRef.current?.blur(); }}>
              <span className="kc-suggest-poster">
                {media.posterUrl ? <img src={media.posterUrl} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span />}
              </span>
              <span className="kc-suggest-copy"><b>{media.title}</b>
                <small>{[media.mediaType === 'tv' ? 'TV show' : 'Movie', media.releaseYear, media.originalLanguage?.toUpperCase()].filter(Boolean).join(' · ') || 'Feature film'}</small>
              </span>
            </Link>
          ))}
          {animeItems.map((anime, index) => (
            <Link key={anime.id} id={`${listId}-${mediaItems.length + index}`} role="option"
              aria-selected={mediaItems.length + index === active}
              className={`kc-suggest-row kc-suggest-anime-row${mediaItems.length + index === active ? ' active' : ''}`}
              to={'/title/anime/' + encodeURIComponent(anime.id)}
              onMouseEnter={() => setActive(mediaItems.length + index)}
              onClick={() => { rememberSearch(query); setRecentSearches(getRecentSearches()); setOpen(false); inputRef.current?.blur(); }}>
              <span className="kc-suggest-poster">{anime.coverImage ? <img src={anime.coverImage} alt="" loading="lazy"/> : <span/>}</span>
              <span className="kc-suggest-copy"><b>{anime.title}</b><small>{['Anime', anime.format, anime.year ?? anime.seasonYear].filter(Boolean).join(' · ')}</small></span>
            </Link>
          ))}
          {(mediaItems.length > 0 || animeItems.length > 0) && (
            <Link className="kc-suggest-all" to={resultsHref()} onClick={() => {rememberSearch(query);setOpen(false);}}>
              See all KAIRO results <ArrowRight size={14} aria-hidden="true" />
            </Link>
          )}
          </>}
        </div>
      )}
    </div>
  );
}
