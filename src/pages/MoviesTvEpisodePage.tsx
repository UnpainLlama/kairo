import { useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, apiGet } from '../lib/api';
import { mediaEpisodeHref, mediaEpisodeWatchHref, mediaSeasonHref } from '../lib/media';
import type { MediaDetail, MediaEpisode, MediaSeasonDetail } from '../lib/media';
import { TvRouteModal } from '../components/TvTitleDetail';
import '../styles-netflix.css';

function dateLabel(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString(undefined, {
    year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC',
  });
}

export default function MoviesTvEpisodePage() {
  const { externalId = '', seasonNumber: rawSeasonNumber = '', episodeNumber: rawEpisodeNumber = '' } = useParams();
  const navigate = useNavigate();
  const seasonNumber = Number(rawSeasonNumber);
  const episodeNumber = Number(rawEpisodeNumber);
  const validNumbers = /^[1-9][0-9]{0,11}$/.test(externalId) &&
    /^[0-9]{1,3}$/.test(rawSeasonNumber) && /^[0-9]{1,4}$/.test(rawEpisodeNumber) &&
    Number.isInteger(seasonNumber) && seasonNumber >= 0 &&
    Number.isInteger(episodeNumber) && episodeNumber >= 0;

  const [show, setShow] = useState<MediaDetail | null>(null);
  const [season, setSeason] = useState<MediaSeasonDetail | null>(null);
  const [episode, setEpisode] = useState<MediaEpisode | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!validNumbers) {
      setError(new ApiError(400, 'VALIDATION_ERROR', 'This episode address is invalid.'));
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    const showPath = '/media/tv/' + encodeURIComponent(externalId);
    const seasonPath = showPath + '/season/' + seasonNumber;
    Promise.all([
      apiGet<MediaDetail>(showPath, controller.signal),
      apiGet<MediaSeasonDetail>(seasonPath, controller.signal),
      apiGet<MediaEpisode>(seasonPath + '/episode/' + episodeNumber, controller.signal),
    ])
      .then(([showResult, seasonResult, episodeResult]) => {
        if (controller.signal.aborted) return;
        setShow(showResult);
        setSeason(seasonResult);
        setEpisode(episodeResult);
      })
      .catch(caught => {
        if (controller.signal.aborted || (caught instanceof DOMException && caught.name === 'AbortError')) return;
        setError(caught instanceof ApiError ? caught : new ApiError(0, 'MEDIA_UNAVAILABLE', 'Could not load this episode.'));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [externalId, seasonNumber, episodeNumber, validNumbers, retry]);

  const seasonHref = mediaSeasonHref(externalId, seasonNumber);
  const close = () => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(seasonHref, { replace: true });
  };

  if (loading) {
    return <TvRouteModal label="TV episode details" onClose={close}>
      <div className="nf-detail"><div className="nf-detail-hero nf-skel" /></div>
    </TvRouteModal>;
  }
  if (error || !show || !season || !episode) {
    return <TvRouteModal label="TV episode details" onClose={close}>
      <div className="nf-detail">
        <div className="nf-detail-pad nf-detail-error" role="alert">
          <h2>Episode unavailable</h2>
          <p>{error?.message ?? 'This episode could not be found.'}</p>
          <button type="button" className="nf-btn play" onClick={() => setRetry(value => value + 1)}>Try again</button>
          <Link to={seasonHref} className="nf-btn info">Back to Season {seasonNumber}</Link>
        </div>
      </div>
    </TvRouteModal>;
  }

  const currentIndex = season.episodes.findIndex(item => item.episodeNumber === episodeNumber);
  const previous = currentIndex > 0 ? season.episodes[currentIndex - 1] : null;
  const next = currentIndex >= 0 && currentIndex < season.episodes.length - 1 ? season.episodes[currentIndex + 1] : null;
  const image = episode.stillUrl || show.backdropUrl;
  const episodeCode = 'S' + String(seasonNumber).padStart(2, '0') + ':E' + String(episodeNumber).padStart(2, '0');

  return (
    <TvRouteModal label={show.title + ' ' + episodeCode} onClose={close}>
      <div className="nf-detail">
        <div className="nf-detail-hero nf-tv-episode-hero">
          {image && <img src={image} alt="" referrerPolicy="no-referrer" />}
          <div className="nf-detail-fade" />
          <div className="nf-detail-head">
            <p className="nf-bb-tag">{show.title} · {episodeCode}</p>
            <h1>{episode.name}</h1>
            <div className="nf-detail-meta">
              {dateLabel(episode.airDate) && <span>{dateLabel(episode.airDate)}</span>}
              {episode.runtimeMinutes && <span>{episode.runtimeMinutes} min</span>}
              {episode.voteAverage !== null && episode.voteAverage > 0 && <b>{episode.voteAverage.toFixed(1)} / 10</b>}
            </div>
          </div>
        </div>
        <div className="nf-detail-pad">
          <div className="nf-tv-route-back"><Link to={seasonHref}>Back to {season.name}</Link></div>
          <div className="nf-detail-actions">
            <Link className="nf-btn play" to={mediaEpisodeWatchHref(externalId, seasonNumber, episodeNumber)}>
              <Play size={18} fill="currentColor" aria-hidden="true" /> Play episode
            </Link>
          </div>
          <p className="nf-tv-episode-description">{episode.overview || 'No episode synopsis is available.'}</p>
          <div className="nf-tv-episode-navigation">
            {previous
              ? <Link className="nf-btn list" to={mediaEpisodeHref(externalId, seasonNumber, previous.episodeNumber)}>Previous episode</Link>
              : <span />}
            {next
              ? <Link className="nf-btn play" to={mediaEpisodeHref(externalId, seasonNumber, next.episodeNumber)}>Next episode</Link>
              : <span />}
          </div>
          {(episode.guestStars.length > 0 || episode.crew.length > 0) && (
            <dl className="nf-detail-side nf-tv-episode-credits">
              {episode.guestStars.length > 0 && <div><dt>Guest stars: </dt><dd>{episode.guestStars.map(person => person.name).join(', ')}</dd></div>}
              {episode.crew.length > 0 && <div><dt>Crew: </dt><dd>{episode.crew.slice(0, 8).map(person => person.name + (person.job ? ' (' + person.job + ')' : '')).join(', ')}</dd></div>}
              {episode.productionCode && <div><dt>Production code: </dt><dd>{episode.productionCode}</dd></div>}
            </dl>
          )}
          <div className="nf-tv-episode-footer">
            <Link to={'/movies/tv/' + encodeURIComponent(externalId)}>View {show.title}</Link>
            <Link to={seasonHref}>All episodes in {season.name}</Link>
          </div>
        </div>
      </div>
    </TvRouteModal>
  );
}
