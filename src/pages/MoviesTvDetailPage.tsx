import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, apiGet } from '../lib/api';
import { Check, Plus } from 'lucide-react';
import { MyListProvider } from '../lib/useMyList';
import { useTvMyList } from '../lib/useTvMyList';
import type { MediaDetail } from '../lib/media';
import { mediaYear } from '../lib/media';
import '../styles-netflix.css';

function dateLabel(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

function TvDetailContent() {
  const { externalId = '' } = useParams();
  const navigate = useNavigate();
  const list = useTvMyList();
  const [detail, setDetail] = useState<MediaDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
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

  if (loading) return <div className="nf nf-detail-page"><div className="nf-modal"><div className="nf-detail-hero nf-skel" /></div></div>;
  if (error || !detail) {
    return (
      <div className="nf nf-detail-page">
        <Link to="/movies" className="nf-back">Back to Movies</Link>
        <div className="nf-detail-error"><h2>TV show unavailable</h2><p>{error?.message ?? 'This TV show could not be found.'}</p><button type="button" className="nf-btn play" onClick={() => setRetry(value => value + 1)}>Try again</button></div>
      </div>
    );
  }

  const year = mediaYear(detail);
  const firstAirDate = dateLabel(detail.releaseDate);
  const cast = detail.cast.slice(0, 8);
  const creators = detail.crew.filter(person => /creator|writer/i.test(person.job ?? '') || /writing/i.test(person.department ?? '')).slice(0, 4);
  const saved = list.get(detail);
  const inList = saved.status !== null;

  return (
    <div className="nf nf-detail-page">
      <Link to="/movies" className="nf-back">Back to Movies</Link>
      <article className="nf-modal">
        <div className="nf-detail">
          <div className="nf-detail-hero">
            {detail.backdropUrl && <img src={detail.backdropUrl} alt="" referrerPolicy="no-referrer" />}
            <div className="nf-detail-fade" />
            <div className="nf-detail-head">
              <p className="nf-bb-tag">TV SHOW</p>
              <h1>{detail.title}</h1>
              <div className="nf-detail-actions">
                <span className="nf-box">TV SHOW</span>
                <button type="button" className="nf-btn list" aria-pressed={inList} disabled={!list.ready || list.busy} onClick={() => void list.update(detail, { status: inList ? null : 'watchlist' })}>
                  {inList ? <Check size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
                  {inList ? 'In My List' : 'Add to My List'}
                </button>
                <button type="button" className="nf-btn list" aria-pressed={saved.status === 'watched'} disabled={!list.ready || list.busy} onClick={() => void list.update(detail, { status: saved.status === 'watched' ? null : 'watched' })}>
                  <Check size={18} aria-hidden="true" /> {saved.status === 'watched' ? 'Watched' : 'Mark watched'}
                </button>
              </div>
            </div>
          </div>
          {list.error && <p className="nf-detail-note" role="alert">{list.error} <button type="button" onClick={list.retry}>Retry</button></p>}
          <div className="nf-detail-pad">
            <div className="nf-detail-cols">
              <div>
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
            {detail.seasons.length > 0 && (
              <section className="nf-tv-seasons">
                <div className="nf-tv-section-head">
                  <h2 className="nf-detail-h2">Seasons and Episodes</h2>
                  <label className="nf-season-picker">
                    <span className="nf-sr-only">Choose a season</span>
                    <select defaultValue="" onChange={event => {
                      if (event.target.value !== '') navigate('/movies/tv/' + encodeURIComponent(externalId) + '/season/' + event.target.value);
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
                    <Link key={season.seasonNumber} to={'/movies/tv/' + encodeURIComponent(externalId) + '/season/' + season.seasonNumber} className="nf-tv-season-card">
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
            {cast.length > 0 && (
              <section>
                <h2 className="nf-detail-h2">Cast</h2>
                <p className="nf-detail-overview">{cast.map(person => person.name).join(' · ')}</p>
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
      </article>
    </div>
  );
}

export default function MoviesTvDetailPage() {
  return <MyListProvider><TvDetailContent /></MyListProvider>;
}
