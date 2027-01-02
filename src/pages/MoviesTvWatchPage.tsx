import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import CineSrcEmbedPlayer from '../components/CineSrcEmbedPlayer';
import { ApiError, apiGet } from '../lib/api';
import { mediaEpisodeHref, mediaEpisodeWatchHref, mediaSeasonHref } from '../lib/media';
import type { MediaDetail, MediaEpisode } from '../lib/media';
import { useAccountScope } from '../hooks/useAccountScope';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { loadTvEpisodeProgressForEpisode } from '../lib/tvEpisodeProgress';
import { writeTvEpisodeProgress } from '../lib/tvEpisodeProgressStorage';
import { useMoviesPreferences } from '../lib/moviesPreferences';
import '../styles-netflix.css';

type InternalNavigationState = { cinesrcInternalNavigation?: unknown };

export default function MoviesTvWatchPage() {
  const { externalId = '', seasonNumber: rawSeasonNumber = '', episodeNumber: rawEpisodeNumber = '' } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const seasonNumber = Number(rawSeasonNumber);
  const episodeNumber = Number(rawEpisodeNumber);
  const validNumbers =
    /^[1-9][0-9]{0,11}$/.test(externalId) &&
    /^[0-9]{1,3}$/.test(rawSeasonNumber) &&
    /^[0-9]{1,4}$/.test(rawEpisodeNumber) &&
    Number.isInteger(seasonNumber) && seasonNumber >= 0 &&
    Number.isInteger(episodeNumber) && episodeNumber >= 0;
  const { accountId, mediaScopeId, resolved: accountResolved, error: accountError } = useAccountScope();
  const preferences = useMoviesPreferences();
  const preserveIframeSource = Boolean(
    location.state &&
    typeof location.state === 'object' &&
    (location.state as InternalNavigationState).cinesrcInternalNavigation === true,
  );

  const [show, setShow] = useState<MediaDetail | null>(null);
  const [episode, setEpisode] = useState<MediaEpisode | null>(null);
  const [initialTime, setInitialTime] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [retry, setRetry] = useState(0);
  const lastLocalSaveAt = useRef(0);
  const lastRemoteSaveAt = useRef(0);
  const activeEpisodeRef = useRef({ seasonNumber, episodeNumber });
  if (activeEpisodeRef.current.seasonNumber !== seasonNumber ||
      activeEpisodeRef.current.episodeNumber !== episodeNumber) {
    activeEpisodeRef.current = { seasonNumber, episodeNumber };
  }

  useDocumentTitle(show ? show.title + (episode ? ' - ' + episode.name : '') : undefined);

  useEffect(() => {
    if (!validNumbers) {
      setError(new ApiError(400, 'VALIDATION_ERROR', 'This episode address is invalid.'));
      setLoading(false);
      setShow(null);
      setEpisode(null);
      return;
    }
    if (!accountResolved && !accountError) return;

    const controller = new AbortController();
    if (!preserveIframeSource) {
      setLoading(true);
      setShow(null);
      setEpisode(null);
      setInitialTime(0);
    }
    setError(null);

    const showPath = '/media/tv/' + encodeURIComponent(externalId);
    const seasonPath = showPath + '/season/' + seasonNumber;
    const load = async () => {
      try {
        const [showResult, episodeResult] = await Promise.all([
          apiGet<MediaDetail>(showPath, controller.signal),
          apiGet<MediaEpisode>(seasonPath + '/episode/' + episodeNumber, controller.signal),
        ]);
        const progress = accountError
          ? null
          : await loadTvEpisodeProgressForEpisode(mediaScopeId, showResult, episodeResult, controller.signal);
        if (controller.signal.aborted) return;
        setShow(showResult);
        setEpisode(episodeResult);
        if (!preserveIframeSource) {
          setInitialTime(preferences.resumePlayback && progress && !progress.completed ? progress.currentTime : 0);
        }
      } catch (caught) {
        if (controller.signal.aborted || (caught instanceof DOMException && caught.name === 'AbortError')) return;
        setError(caught instanceof ApiError
          ? caught
          : new ApiError(0, 'MEDIA_UNAVAILABLE', 'Could not load this episode.'));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, [accountId, mediaScopeId, accountError, accountResolved, externalId, seasonNumber, episodeNumber, validNumbers, retry, preserveIframeSource, preferences.resumePlayback]);

  useEffect(() => {
    lastLocalSaveAt.current = 0;
    lastRemoteSaveAt.current = 0;
  }, [externalId, seasonNumber, episodeNumber]);

  const saveProgress = useCallback((
    currentTime: number,
    duration: number,
    completed: boolean,
    reason: 'timeupdate' | 'pause' | 'ended' | 'pagehide',
  ) => {
    if (!accountResolved || accountError || !show ||
        !Number.isFinite(currentTime) || !Number.isFinite(duration) || duration <= 0) return;
    const now = Date.now();
    if (reason === 'timeupdate' && now - lastLocalSaveAt.current < 5000) return;

    const position = Math.max(0, Math.min(duration, currentTime));
    if (position < 2 && !completed) return;
    const progress = {
      currentTime: completed ? duration : position,
      duration,
      completed,
      updatedAt: now,
    };
    const activeEpisode = activeEpisodeRef.current;
    const currentEpisode = episode &&
      episode.seasonNumber === activeEpisode.seasonNumber &&
      episode.episodeNumber === activeEpisode.episodeNumber
      ? episode
      : {
          id: activeEpisode.seasonNumber + '-' + activeEpisode.episodeNumber,
          seasonNumber: activeEpisode.seasonNumber,
          episodeNumber: activeEpisode.episodeNumber,
          name: 'Episode ' + activeEpisode.episodeNumber,
          overview: '',
          airDate: null,
          runtimeMinutes: null,
          stillUrl: null,
          voteAverage: null,
          voteCount: 0,
          productionCode: null,
          guestStars: [],
          crew: [],
        };
    lastLocalSaveAt.current = now;
    writeTvEpisodeProgress(mediaScopeId, show, currentEpisode, progress);

    if (!accountId) return;
    if (reason === 'timeupdate' && now - lastRemoteSaveAt.current < 15000) return;
    lastRemoteSaveAt.current = now;
    void fetch('/api/v1/me/tv/episodes/progress', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        providerId: 'tmdb',
        externalId: show.externalId,
        seasonNumber: activeEpisode.seasonNumber,
        episodeNumber: activeEpisode.episodeNumber,
        currentTime: progress.currentTime,
        duration: progress.duration,
        completed: progress.completed,
        updatedAt: progress.updatedAt,
      }),
      keepalive: reason === 'pagehide' || reason === 'ended',
    }).then(async response => {
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) throw new Error(payload?.error?.message ?? 'Could not sync TV episode progress.');
    }).catch(() => {
      lastRemoteSaveAt.current = 0;
      // The browser copy remains timestamped and is reconciled with D1 on the next visit.
    });
  }, [accountId, mediaScopeId, accountError, accountResolved, episode, show]);

  // Exit always lands on the season's episode list, skipping the single-episode detail
  // screen. It replaces (rather than pushes) so repeated episode changes don't pile up
  // history entries that point at a screen the viewer already moved past.
  const back = useCallback(() => {
    navigate(mediaSeasonHref(externalId, seasonNumber), { replace: true });
  }, [externalId, seasonNumber, navigate]);

  const handleEpisodeChange = useCallback((
    nextSeason: number,
    nextEpisode: number,
    internalNavigation: boolean,
  ) => {
    activeEpisodeRef.current = { seasonNumber: nextSeason, episodeNumber: nextEpisode };
    lastLocalSaveAt.current = 0;
    lastRemoteSaveAt.current = 0;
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
      initialTime={initialTime}
      onProgress={saveProgress}
      onEpisodeChange={handleEpisodeChange}
      preserveIframeSource={preserveIframeSource}
    />
  );
}
