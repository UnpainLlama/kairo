import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, useNavigate, useSearchParams, useParams } from 'react-router-dom';
import { Check, Eye, ListVideo, Plus, ThumbsUp, X } from 'lucide-react';
import { ApiError, apiGet } from '../lib/api';
import type { MediaDetail } from '../lib/media';
import { mediaSeasonHref, mediaYear } from '../lib/media';
import { MyListProvider, useMyList } from '../lib/useMyList';
import TrailerPreview from './TrailerPreview';
import { useMoviesPreferences } from '../lib/moviesPreferences';
import '../styles-netflix.css';

function dateLabel(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/** TV detail content shared by the URL-backed modal and the direct, shareable detail route. */
export function TvTitleDetail({ externalId, onClose }: { externalId: string; onClose?: () => void }) {
  const navigate = useNavigate();
  const list = useMyList();
  const preferences = useMoviesPreferences();
  const [detail, setDetail] = useState<MediaDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [retry, setRetry] = useState(0);
  const closeButton = onClose ? (
    <button type="button" className="nf-close" onClick={onClose} aria-label="Close"><X size={20} aria-hidden="true" /></button>
  ) : null;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setDetail(null);
    setError(null);
    apiGet<MediaDetail>('/media/tv/' + encodeURIComponent(externalId), controller.signal)
      .then(result => { if (!controller.signal.aborted) setDetail(result); })
      .catch(caught => {
        if (controller.signal.aborted || (caught instanceof DOMException && caught.name === 'AbortError')) return;
        setError(caught instanceof ApiError ? caught : new ApiError(0, 'MEDIA_UNAVAILABLE', 'Could not load this TV show.'));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [externalId, retry]);

  if (loading) {
    return <div className="nf-detail">{closeButton}<div className="nf-detail-hero nf-skel" /><div className="nf-detail-pad"><span className="nf-skel nf-skel-line" /><span className="nf-skel nf-skel-line short" /></div></div>;
  }
  if (error || !detail) {
    return (
      <div className="nf-detail">
        {closeButton}
        <div className="nf-detail-pad nf-detail-error" role="alert">
          <h2>TV show unavailable</h2>
          <p>{error?.message ?? 'This TV show could not be found.'}</p>
          <button type="button" className="nf-btn play" onClick={() => setRetry(value => value + 1)}>Try again</button>
        </div>
      </div>
    );
  }

  const year = mediaYear(detail);
  const firstAirDate = dateLabel(detail.releaseDate);
  const creators = detail.crew
    .filter(person => /creator|writer/i.test(person.job ?? '') || /writing/i.test(person.department ?? ''))
    .slice(0, 4);
  const firstSeason = detail.seasons.find(season => season.seasonNumber > 0) ?? detail.seasons[0] ?? null;
  const saved = list.get(detail);
  const inList = saved.status === 'watchlist';
  const watched = saved.status === 'watched';
  const locked = !list.ready || list.busy;

  return (
    <div className="nf-detail">
      <div className="nf-detail-hero">
        {detail.backdropUrl && <img src={detail.backdropUrl} alt="" referrerPolicy="no-referrer" />}
        <div className="nf-detail-fade" />
        {closeButton}
        <div className="nf-detail-head">
          <p className="nf-bb-tag">TV SHOW</p>
          <h1>{detail.title}</h1>
          <div className="nf-detail-actions">
            {firstSeason
              ? <Link to={mediaSeasonHref(externalId, firstSeason.seasonNumber)} className="nf-btn play"><ListVideo size={19} aria-hidden="true" /> Browse episodes</Link>
              : <span className="nf-box">TV SHOW</span>}
            <button type="button" className="nf-round big" aria-pressed={inList} disabled={locked} title={inList ? 'Remove from My List' : 'Add to My List'} aria-label={inList ? 'Remove from My List' : 'Add to My List'} onClick={() => void list.update(detail, { status: inList ? null : 'watchlist' })}>
              {inList ? <Check size={20} aria-hidden="true" /> : <Plus size={20} aria-hidden="true" />}
            </button>
            <button type="button" className="nf-round big" aria-pressed={saved.isFavorite} disabled={locked} title={saved.isFavorite ? 'Remove like' : 'I like this'} aria-label={saved.isFavorite ? 'Remove like' : 'I like this'} onClick={() => void list.update(detail, { isFavorite: !saved.isFavorite })}>
              <ThumbsUp size={19} fill={saved.isFavorite ? 'currentColor' : 'none'} aria-hidden="true" />
            </button>
            <button type="button" className="nf-round big" aria-pressed={watched} disabled={locked} title={watched ? 'Marked as watched' : 'Mark as watched'} aria-label={watched ? 'Marked as watched' : 'Mark as watched'} onClick={() => void list.update(detail, { status: watched ? null : 'watched' })}>
              <Eye size={19} aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
      {preferences.showTrailers && <TrailerPreview title={detail.title} trailers={detail.trailers ?? []} />}
      {(list.locked || list.error) && <p className="nf-detail-note" role="alert">{list.locked ? 'We could not verify your account, so My List is locked. ' : list.error + ' '}{list.locked && <button type="button" onClick={list.retry}>Try again</button>}</p>}
      <div className="nf-detail-pad nf-detail-cols">
        <div className="nf-detail-main">
          <div className="nf-detail-meta">
            {detail.voteAverage !== null && detail.voteAverage > 0 && <b>{Math.round(detail.voteAverage * 10)}% match</b>}
            {year && <span>{year}</span>}
            {detail.status && <span>{detail.status}</span>}
            {detail.numberOfSeasons !== null && <span>{detail.numberOfSeasons} {detail.numberOfSeasons === 1 ? 'Season' : 'Seasons'}</span>}
            {detail.numberOfEpisodes !== null && <span>{detail.numberOfEpisodes} Episodes</span>}
          </div>
          {detail.tagline && <p className="nf-detail-tagline">{detail.tagline}</p>}
          <p className="nf-detail-overview">{detail.overview || 'No synopsis is available yet.'}</p>
        </div>
        <dl className="nf-detail-side">
          {firstAirDate && <div><dt>First aired: </dt><dd>{firstAirDate}</dd></div>}
          {detail.episodeRuntimeMinutes && <div><dt>Episode runtime: </dt><dd>{detail.episodeRuntimeMinutes} min</dd></div>}
          {detail.genres.length > 0 && <div><dt>Genres: </dt><dd>{detail.genres.map(genre => genre.name).join(', ')}</dd></div>}
          {creators.length > 0 && <div><dt>Created by: </dt><dd>{creators.map(person => person.name).join(', ')}</dd></div>}
        </dl>
      </div>
      <div className="nf-detail-pad">
        {detail.seasons.length > 0 && (
          <section className="nf-tv-seasons">
            <div className="nf-tv-section-head">
              <h2 className="nf-detail-h2">Seasons and Episodes</h2>
              <label className="nf-season-picker">
                <span className="nf-sr-only">Choose a season</span>
                <select defaultValue="" onChange={event => {
                  if (event.target.value !== '') navigate(mediaSeasonHref(externalId, Number(event.target.value)));
                }}>
                  <option value="" disabled>Choose a season</option>
                  {detail.seasons.map(season => (
                    <option key={season.seasonNumber} value={season.seasonNumber}>{season.name}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="nf-tv-season-grid">
              {detail.seasons.map(season => (
                <Link key={season.seasonNumber} to={mediaSeasonHref(externalId, season.seasonNumber)} className="nf-tv-season-card">
                  {season.posterUrl
                    ? <img src={season.posterUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
                    : <span className="nf-tv-season-placeholder">Season {season.seasonNumber}</span>}
                  <span className="nf-tv-season-info">
                    <b>{season.name}</b>
                    <small>{season.episodeCount} {season.episodeCount === 1 ? 'episode' : 'episodes'}</small>
                    {season.airDate && <small>First aired {dateLabel(season.airDate)}</small>}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        )}
        {preferences.showCast && detail.cast.length > 0 && (
          <section>
            <h2 className="nf-detail-h2">Cast</h2>
            <p className="nf-detail-overview">{detail.cast.slice(0, 8).map(person => person.name).join(' · ')}</p>
          </section>
        )}
        <section className="nf-about">
          <h2 className="nf-detail-h2">About <b>{detail.title}</b></h2>
          <div><dt>Original title: </dt><dd>{detail.originalTitle}</dd></div>
          {detail.originalLanguage && <div><dt>Original language: </dt><dd>{detail.originalLanguage.toUpperCase()}</dd></div>}
          {detail.productionCountries.length > 0 && <div><dt>Production countries: </dt><dd>{detail.productionCountries.map(country => country.name).join(', ')}</dd></div>}
          {detail.homepageUrl && <div><dt>Official site: </dt><dd><a href={detail.homepageUrl} target="_blank" rel="noreferrer">Open website</a></dd></div>}
        </section>
      </div>
    </div>
  );
}


/** Modal frame shared by canonical TV season and episode routes. */
export function TvRouteModal({ children, label, onClose }: {
  children: ReactNode;
  label: string;
  onClose: () => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeRef.current();
    };
    window.addEventListener('keydown', onKey);
    wrapRef.current?.focus();
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  return createPortal(
    <div
      className="nf nf-modal-wrap"
      ref={wrapRef}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onMouseDown={event => { if (event.target === event.currentTarget) closeRef.current(); }}
    >
      <div className="nf-modal">
        <button type="button" className="nf-close" onClick={() => closeRef.current()} aria-label="Close">
          <X size={20} aria-hidden="true" />
        </button>
        {children}
      </div>
    </div>,
    document.body,
  );
}

/** Query-backed TV overlay mirrors the Movie detail modal and preserves direct route URLs. */
export function TvTitleModal() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const externalId = params.get('tvid');
  const valid = externalId && /^[1-9]\d{0,11}$/.test(externalId) ? externalId : null;
  const wrapRef = useRef<HTMLDivElement>(null);

  const close = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) { navigate(-1); return; }
    setParams(current => { const next = new URLSearchParams(current); next.delete('tvid'); return next; }, { replace: true });
  };

  useEffect(() => {
    if (!valid) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    window.addEventListener('keydown', onKey);
    wrapRef.current?.focus();
    return () => { document.body.style.overflow = previous; window.removeEventListener('keydown', onKey); };
    // The modal's close callback intentionally reads the current history state.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valid]);

  useEffect(() => { wrapRef.current?.scrollTo({ top: 0 }); }, [valid]);

  if (!valid) return null;
  return <MyListProvider>{createPortal(
    <div className="nf nf-modal-wrap" ref={wrapRef} tabIndex={-1} role="dialog" aria-modal="true" aria-label="TV show details" onMouseDown={event => { if (event.target === event.currentTarget) close(); }}>
      <div className="nf-modal"><TvTitleDetail externalId={valid} onClose={close} /></div>
    </div>,
    document.body,
  )}</MyListProvider>;
}

export default function MoviesTvDetailPage() {
  const { externalId = '' } = useParams();
  return (
    <MyListProvider>
      <div className="nf nf-detail-page">
        <Link to="/tv-shows" className="nf-back">Back to TV Shows</Link>
        <article className="nf-modal"><TvTitleDetail key={externalId} externalId={externalId} /></article>
      </div>
    </MyListProvider>
  );
}
