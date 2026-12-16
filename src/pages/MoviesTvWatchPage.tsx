import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import CineSrcEmbedPlayer from '../components/CineSrcEmbedPlayer';
import { ApiError, apiGet } from '../lib/api';
import { mediaEpisodeHref, mediaEpisodeWatchHref } from '../lib/media';
import type { MediaDetail, MediaEpisode } from '../lib/media';
import '../styles-netflix.css';

type InternalNavigationState = { cinesrcInternalNavigation?: unknown };

export default function MoviesTvWatchPage() {
  const { externalId = '', seasonNumber: rawSeasonNumber = '', episodeNumber: rawEpisodeNumber = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const seasonNumber = Number(rawSeasonNumber);
  const episodeNumber = Number(rawEpisodeNumber);
  const validNumbers =
    /^\d{1,12}$/.test(externalId) && Number(externalId) > 0 &&
    /^\d{1,3}$/.test(rawSeasonNumber) && /^\d{1,4}$/.test(rawEpisodeNumber) &&
    Number.isInteger(seasonNumber) && seasonNumber >= 0 &&
    Number.isInteger(episodeNumber) && episodeNumber >= 0;
  const preserveIframeSource = Boolean(
    location.state &&
    typeof location.state === 'object' &&
    (location.state as InternalNavigationState).cinesrcInternalNavigation === true,
  );

  const [show, setShow] = useState<MediaDetail | null>(null);
  const [episode, setEpisode] = useState<MediaEpisode | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!validNumbers) {
      setError(new ApiError(400, 'VALIDATION_ERROR', 'This episode address is invalid.'));
      setLoading(false);
      setShow(null);
      setEpisode(null);
      return;
    }

    const controller = new AbortController();
    if (!preserveIframeSource) {
      setLoading(true);
      setShow(null);
      setEpisode(null);
    }
    setError(null);

    const showPath = '/media/tv/' + encodeURIComponent(externalId);
    const seasonPath = showPath + '/season/' + seasonNumber;
    Promise.all([
      apiGet<MediaDetail>(showPath, controller.signal),
      apiGet<MediaEpisode>(seasonPath + '/episode/' + episodeNumber, controller.signal),
    ])
      .then(([showResult, episodeResult]) => {
        if (controller.signal.aborted) return;
        setShow(showResult);
        setEpisode(episodeResult);
      })
      .catch(caught => {
        if (controller.signal.aborted || (caught instanceof DOMException && caught.name === 'AbortError')) return;
        setError(caught instanceof ApiError
          ? caught
          : new ApiError(0, 'MEDIA_UNAVAILABLE', 'Could not load this episode.'));
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
  }, [externalId, seasonNumber, episodeNumber, validNumbers, retry, preserveIframeSource]);

  const back = useCallback(() => {
    navigate(mediaEpisodeHref(externalId, seasonNumber, episodeNumber), { replace: true });
  }, [externalId, seasonNumber, episodeNumber, navigate]);

  const handleEpisodeChange = useCallback((
    nextSeason: number,
    nextEpisode: number,
    internalNavigation: boolean,
  ) => {
    navigate(mediaEpisodeWatchHref(externalId, nextSeason, nextEpisode), {
      replace: internalNavigation,
      state: internalNavigation ? { cinesrcInternalNavigation: true } : null,
    });
  }, [externalId, navigate]);

  if (loading && (!show || !episode)) {
    return <div className="nf nf-player"><span className="nf-spinner" role="status" aria-label="Loading episode" /></div>;
  }

  if (!show || !episode || error && !preserveIframeSource) {
    return (
      <div className="nf nf-player" role="alert">
        <div className="nf-player-msg">
          <h2>Episode unavailable</h2>
          <p>{error?.message ?? 'This episode could not be found.'}</p>
          <div className="nf-player-error-actions">
            <button type="button" className="nf-btn play" onClick={() => setRetry(value => value + 1)}>Try again</button>
            <Link to={mediaEpisodeHref(externalId, seasonNumber, episodeNumber)} className="nf-btn info">
              <ArrowLeft size={18} aria-hidden="true" /> Episode details
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const episodeCode = 'S' + String(seasonNumber).padStart(2, '0') + ':E' + String(episodeNumber).padStart(2, '0');
  return (
    <CineSrcEmbedPlayer
      mediaType="tv"
      tmdbId={externalId}
      seasonNumber={seasonNumber}
      episodeNumber={episodeNumber}
      title={show.title + ' · ' + episodeCode + ' · ' + episode.name}
      onBack={back}
      onEpisodeChange={handleEpisodeChange}
      preserveIframeSource={preserveIframeSource}
    />
  );
}
