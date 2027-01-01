import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, History, Search, X } from 'lucide-react';
import { apiGetWithMeta, isAbort } from '../lib/api';
import { buildYouTubeSearchSuggestions, normalizeRecentYouTubeSearches, YOUTUBE_RECENT_SEARCHES_KEY } from '../lib/youtubeSearchSuggestions';
import { mediaHref, type MediaPage, type MediaSummary } from '../lib/media';

type MediaSuggestionState =
  | { q: string; status: 'ok'; items: MediaSummary[]; total: number }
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
  const showPanel = open && searching && !onResultsPage;
  const resultsHref = (term = query) => isYouTube
    ? '/youtube/search?q=' + encodeURIComponent(term.trim().slice(0, maxLength))
    : '/search?q=' + encodeURIComponent(term.trim().slice(0, maxLength));

  const go = (path: string) => {
    setOpen(false);
    setActive(-1);
    inputRef.current?.blur();
    navigate(path);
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
      const count = isYouTube ? youtubeSuggestions.length : mediaItems.length;
      setActive((index) => count ? (event.key === 'ArrowDown' ? (index + 1) % count : (index <= 0 ? count - 1 : index - 1)) : -1);
    } else if (event.key === 'Escape') {
      setOpen(false);
      setActive(-1);
      inputRef.current?.blur();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      if (isYouTube) submitYouTubeSearch(youtubeSuggestions[active] ?? query);
      else {
        const media = mediaItems[active];
        if (media) go(mediaHref(media));
        else if (searching) go(resultsHref());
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
          else if (searching) go(resultsHref());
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
        <div className="kc-suggest kc-movie-suggest" id={listId} role="listbox" aria-label="Title search suggestions">
          {(!mediaResult || mediaResult.q !== query) && <p className="kc-suggest-note" role="status">Searching titles…</p>}
          {mediaResult?.q === query && mediaResult.status === 'error' && <p className="kc-suggest-note" role="alert">Title search is unavailable right now.</p>}
          {mediaResult?.q === query && mediaResult.status === 'ok' && mediaItems.length === 0 && <p className="kc-suggest-note" role="status">No titles found for “{query}”.</p>}
          {mediaItems.map((media, index) => (
            <Link key={media.mediaType + ':' + media.providerId + ':' + media.externalId} id={`${listId}-${index}`} role="option"
              aria-selected={index === active} className={`kc-suggest-row${index === active ? ' active' : ''}`}
              to={mediaHref(media)} onMouseEnter={() => setActive(index)}
              onClick={() => { setOpen(false); inputRef.current?.blur(); }}>
              <span className="kc-suggest-poster">
                {media.posterUrl ? <img src={media.posterUrl} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span />}
              </span>
              <span className="kc-suggest-copy"><b>{media.title}</b>
                <small>{[media.mediaType === 'tv' ? 'TV show' : 'Movie', media.releaseYear, media.originalLanguage?.toUpperCase()].filter(Boolean).join(' · ') || 'Feature film'}</small>
              </span>
            </Link>
          ))}
          {mediaResult?.q === query && mediaResult.status === 'ok' && mediaItems.length > 0 && (
            <Link className="kc-suggest-all" to={resultsHref()} onClick={() => setOpen(false)}>
              See all title results ({mediaResult.total}) <ArrowRight size={14} aria-hidden="true" />
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
