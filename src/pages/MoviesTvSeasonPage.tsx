import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, apiGet } from '../lib/api';
import { mediaEpisodeHref, mediaSeasonHref } from '../lib/media';
import type { MediaDetail, MediaSeasonDetail } from '../lib/media';
import { TvRouteModal } from '../components/TvTitleDetail';
import '../styles-netflix.css';

function dateLabel(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString(undefined, {
    year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC',
  });
}

export default function MoviesTvSeasonPage() {
  const { externalId = '', seasonNumber: rawSeasonNumber = '' } = useParams();
  const navigate = useNavigate();
  const seasonNumber = Number(rawSeasonNumber);
  const validSeason = /^[1-9][0-9]{0,11}$/.test(externalId) &&
    /^[0-9]{1,3}$/.test(rawSeasonNumber) && Number.isInteger(seasonNumber) && seasonNumber >= 0;
  const [show, setShow] = useState<MediaDetail | null>(null);
  const [season, setSeason] = useState<MediaSeasonDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!validSeason) {
      setError(new ApiError(400, 'VALIDATION_ERROR', 'This season address is invalid.'));
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    Promise.all([
      apiGet<MediaDetail>('/media/tv/' + encodeURIComponent(externalId), controller.signal),
      apiGet<MediaSeasonDetail>('/media/tv/' + encodeURIComponent(externalId) + '/season/' + seasonNumber, controller.signal),
    ])
      .then(([showResult, seasonResult]) => {
        if (controller.signal.aborted) return;
        setShow(showResult);
        setSeason(seasonResult);
      })
      .catch(caught => {
        if (controller.signal.aborted || (caught instanceof DOMException && caught.name === 'AbortError')) return;
        setError(caught instanceof ApiError ? caught : new ApiError(0, 'MEDIA_UNAVAILABLE', 'Could not load this season.'));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [externalId, seasonNumber, validSeason, retry]);

  const tvHref = '/movies/tv/' + encodeURIComponent(externalId);
  const close = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(tvHref, { replace: true });
  };

  if (loading) {
    return <TvRouteModal label="TV season details" onClose={close}>
      <div className="nf-detail"><div className="nf-detail-hero nf-skel" /></div>
    </TvRouteModal>;
  }
  if (error || !show || !season) {
    return <TvRouteModal label="TV season details" onClose={close}>
      <div className="nf-detail">
        <div className="nf-detail-pad nf-detail-error" role="alert">
          <h2>Season unavailable</h2>
          <p>{error?.message ?? 'This season could not be found.'}</p>
          <button type="button" className="nf-btn play" onClick={() => setRetry(value => value + 1)}>Try again</button>
          <Link to={tvHref} className="nf-btn info">Back to TV Show</Link>
        </div>
      </div>
    </TvRouteModal>;
  }

  return (
    <TvRouteModal label={show.title + ' ' + season.name} onClose={close}>
      <div className="nf-detail">
        <div className="nf-detail-hero nf-tv-season-hero">
          {(season.posterUrl || show.backdropUrl) && <img src={season.posterUrl || show.backdropUrl || undefined} alt="" referrerPolicy="no-referrer" />}
          <div className="nf-detail-fade" />
          <div className="nf-detail-head">
            <p className="nf-bb-tag">{show.title}</p>
            <h1>{season.name}</h1>
            <div className="nf-detail-meta">
              <span>{season.episodeCount} {season.episodeCount === 1 ? 'Episode' : 'Episodes'}</span>
              {season.airDate && <span>First aired {dateLabel(season.airDate)}</span>}
            </div>
          </div>
        </div>
        <div className="nf-detail-pad">
          <div className="nf-tv-route-back"><Link to={tvHref}>Back to {show.title}</Link></div>
          <div className="nf-tv-section-head nf-season-toolbar">
            <h2 className="nf-detail-h2">Episodes</h2>
            <label className="nf-season-picker">
              <span className="nf-sr-only">Choose a season</span>
              <select value={String(seasonNumber)} onChange={event => navigate(mediaSeasonHref(externalId, Number(event.target.value)))}>
                {show.seasons.map(option => <option key={option.seasonNumber} value={option.seasonNumber}>{option.name}</option>)}
              </select>
            </label>
          </div>
          {season.overview && <p className="nf-tv-season-overview">{season.overview}</p>}
          {season.episodes.length > 0 ? (
            <ol className="nf-tv-episode-list">
              {season.episodes.map(episode => (
                <li key={episode.id}>
                  <Link to={mediaEpisodeHref(externalId, seasonNumber, episode.episodeNumber)} className="nf-tv-episode-row">
                    <span className="nf-tv-episode-number">{episode.episodeNumber}</span>
                    <span className="nf-tv-episode-art">
                      {episode.stillUrl
                        ? <img src={episode.stillUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
                        : <span>No image</span>}
                    </span>
                    <span className="nf-tv-episode-copy">
                      <span className="nf-tv-episode-heading"><b>{episode.name}</b><small>{dateLabel(episode.airDate) ?? 'Air date unavailable'}{episode.runtimeMinutes ? ' · ' + episode.runtimeMinutes + ' min' : ''}</small></span>
                      <span className="nf-tv-episode-overview">{episode.overview || 'No episode synopsis is available.'}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ol>
          ) : (
            <div className="nf-message"><h2>No episodes listed</h2><p>TMDB does not currently provide episode information for this season.</p></div>
          )}
        </div>
      </div>
    </TvRouteModal>
  );
}
