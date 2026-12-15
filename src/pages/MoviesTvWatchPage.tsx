import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAccountScope } from '../hooks/useAccountScope';
import { ApiError, apiGet } from '../lib/api';
import CineSrcEmbedPlayer, { type CineSrcEpisodeChange, type CineSrcProgressReason } from '../components/CineSrcEmbedPlayer';
import { cinesrcTvEpisodeEmbedUrl } from '../lib/moviePlayback';
import type { MediaDetail, MediaEpisode } from '../lib/media';
import {
  createTvEpisodeProgressEntry,
  loadTvEpisodeProgressForEpisode,
  pushTvEpisodeProgress,
  writeTvEpisodeProgress,
} from '../lib/tvEpisodeProgress';
import '../styles-netflix.css';

function episodeWatchHref(showId: string, seasonNumber: number, episodeNumber: number): string {
  return '/movies/tv/' + encodeURIComponent(showId) + '/season/' + seasonNumber +
    '/episode/' + episodeNumber + '/watch';
}

export default function MoviesTvWatchPage() {
  const {
    externalId = '',
    seasonNumber: rawSeasonNumber = '',
    episodeNumber: rawEpisodeNumber = '',
  } = useParams();
  const navigate = useNavigate();
  const { accountId, resolved: accountResolved, error: accountError, retry: retryAccount } = useAccountScope();
  const seasonNumber = Number(rawSeasonNumber);
  const episodeNumber = Number(rawEpisodeNumber);
  const validNumbers = /^\d{1,3}$/.test(rawSeasonNumber) &&
    /^\d{1,4}$/.test(rawEpisodeNumber) &&
    /^\d{1,12}$/.test(externalId) &&
    Number.isInteger(seasonNumber) && seasonNumber >= 0 &&
    Number.isInteger(episodeNumber) && episodeNumber >= 0;

  const [show, setShow] = useState<MediaDetail | null>(null);
  const [episode, setEpisode] = useState<MediaEpisode | null>(null);
  const [activeSeasonNumber, setActiveSeasonNumber] = useState(seasonNumber);
  const [initialTime, setInitialTime] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [syncError, setSyncError] = useState('');
  const [retry, setRetry] = useState(0);
  const showRef = useRef<MediaDetail | null>(null);
  const activeEpisodeRef = useRef<MediaEpisode | null>(null);
  const lastLocalSaveAt = useRef(0);
  const lastRemoteSaveAt = useRef(0);
  const episodeMetadataRequest = useRef<AbortController | null>(null);
  showRef.current = show;
  activeEpisodeRef.current = episode;

  useEffect(() => {
    if (!validNumbers) {
      setError(new ApiError(400, 'VALIDATION_ERROR', 'This episode address is invalid.'));
      setLoading(false);
      return;
    }
    if (!accountResolved && !accountError) return;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setSyncError('');
    setShow(null);
    setEpisode(null);
    setInitialTime(0);
    setActiveSeasonNumber(seasonNumber);
    lastLocalSaveAt.current = 0;
    lastRemoteSaveAt.current = 0;

    const load = async () => {
      try {
        const [showResult, episodeResult] = await Promise.all([
          apiGet<MediaDetail>('/media/tv/' + encodeURIComponent(externalId), controller.signal),
          apiGet<MediaEpisode>(
            '/media/tv/' + encodeURIComponent(externalId) + '/season/' + seasonNumber + '/episode/' + episodeNumber,
            controller.signal,
          ),
        ]);
        const progress = accountError ? null : await loadTvEpisodeProgressForEpisode(
          accountId, externalId, seasonNumber, episodeNumber, controller.signal,
        );
        if (controller.signal.aborted) return;
        setShow(showResult);
        setEpisode(episodeResult);
        setInitialTime(progress && !progress.watchProgress.completed ? progress.watchProgress.currentTime : 0);
      } catch (caught) {
        if (controller.signal.aborted || (caught instanceof DOMException && caught.name === 'AbortError')) return;
        setError(caught instanceof ApiError ? caught : new ApiError(0, 'MEDIA_UNAVAILABLE', 'Could not load this episode.'));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    void load();
    return () => controller.abort();
  }, [externalId, seasonNumber, episodeNumber, accountId, accountResolved, accountError, validNumbers, retry]);

  useEffect(() => () => {
    episodeMetadataRequest.current?.abort();
    episodeMetadataRequest.current = null;
  }, []);

  const saveProgress = useCallback((
    currentTime: number,
    duration: number,
    completed: boolean,
    reason: CineSrcProgressReason,
  ) => {
    const currentShow = showRef.current;
    const currentEpisode = activeEpisodeRef.current;
    if (!accountResolved || accountError || !currentShow || !currentEpisode ||
        !Number.isFinite(currentTime) || !Number.isFinite(duration) || duration <= 0) return;

    const now = Date.now();
    if (reason === 'timeupdate' && now - lastLocalSaveAt.current < 5000) return;
    const position = Math.max(0, Math.min(duration, currentTime));
    if (position < 2 && !completed) return;
    lastLocalSaveAt.current = now;

    const entry = createTvEpisodeProgressEntry(currentShow, currentEpisode, {
      currentTime: completed ? duration : position,
      duration,
      completed,
      updatedAt: now,
    });
    writeTvEpisodeProgress(accountId, entry);

    if (!accountId) return;
    if (reason === 'timeupdate' && now - lastRemoteSaveAt.current < 15000) return;
    lastRemoteSaveAt.current = now;
    void pushTvEpisodeProgress(entry, undefined, reason === 'pagehide' || reason === 'ended')
      .then(() => setSyncError(''))
      .catch(() => {
        lastRemoteSaveAt.current = 0;
        setSyncError('The latest episode progress could not sync. It remains saved in this browser and will retry.');
      });
  }, [accountId, accountError, accountResolved]);

  const onEpisodeChange = useCallback((change: CineSrcEpisodeChange) => {
    const nextHref = episodeWatchHref(externalId, change.seasonNumber, change.episodeNumber);
    episodeMetadataRequest.current?.abort();
    episodeMetadataRequest.current = null;

    if (!change.internalNavigation) {
      // A route change remounts the requested episode and restores its own saved position.
      navigate(nextHref, { replace: true });
      return;
    }

    // CineSrc has already switched the stream internally. Keep the iframe mounted and only
    // update the address bar; the player callback handles the new episode metadata below.
    window.history.replaceState(window.history.state, '', nextHref);
    const current = activeEpisodeRef.current;
    if (current) {
      const fallback: MediaEpisode = {
        ...current,
        id: 'tmdb-tv-' + externalId + '-' + change.seasonNumber + '-' + change.episodeNumber,
        seasonNumber: change.seasonNumber,
        episodeNumber: change.episodeNumber,
        name: 'Episode ' + change.episodeNumber,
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
      activeEpisodeRef.current = fallback;
      setEpisode(fallback);
      setActiveSeasonNumber(change.seasonNumber);
    }

    const controller = new AbortController();
    episodeMetadataRequest.current = controller;
    apiGet<MediaEpisode>(
      '/media/tv/' + encodeURIComponent(externalId) + '/season/' + change.seasonNumber + '/episode/' + change.episodeNumber,
      controller.signal,
    ).then(result => {
      if (controller.signal.aborted) return;
      activeEpisodeRef.current = result;
      setEpisode(result);
      setActiveSeasonNumber(result.seasonNumber);
    }).catch(() => {
      if (!controller.signal.aborted) setSyncError('The next episode is playing, but its metadata could not be refreshed.');
    });
  }, [externalId, navigate]);

  const embedUrl = useMemo(() => {
    try {
      return cinesrcTvEpisodeEmbedUrl(externalId, seasonNumber, episodeNumber, initialTime);
    } catch {
      return null;
    }
  }, [externalId, seasonNumber, episodeNumber, initialTime]);

  const back = useCallback(() => {
    const idx = (window.history.state as { idx?: number } | null)?.idx ?? 0;
    if (idx > 0) navigate(-1);
    else navigate(
      '/movies/tv/' + encodeURIComponent(externalId) +
        '/season/' + activeSeasonNumber + '/episode/' + (episode?.episodeNumber ?? episodeNumber),
      { replace: true },
    );
  }, [activeSeasonNumber, episode, episodeNumber, externalId, navigate]);

  if (loading) return <div className="nf nf-player"><span className="nf-spinner" role="status" aria-label="Loading" /></div>;

  if (error || !show || !episode) {
    return (
      <div className="nf nf-player" role="alert">
        <div className="nf-player-msg">
          <h2>Episode unavailable</h2>
          <p>{error?.message ?? 'This episode could not be found.'}</p>
          <Link
            to={'/movies/tv/' + encodeURIComponent(externalId) + '/season/' + seasonNumber + '/episode/' + episodeNumber}
            className="nf-btn play"
          ><ArrowLeft size={18} aria-hidden="true" /> Back to episode</Link>
          {error?.code !== 'VALIDATION_ERROR' && <button type="button" className="nf-btn info" onClick={() => setRetry(value => value + 1)}>Try again</button>}
        </div>
      </div>
    );
  }

  if (show.providerId !== 'tmdb') {
    return <div className="nf nf-player" role="alert"><div className="nf-player-msg"><h2>This episode can&apos;t be played</h2><p>It is not available for playback.</p><button type="button" className="nf-btn play" onClick={back}>Go back</button></div></div>;
  }

  return (
    <>
      {accountError && <p className="nf-progress-warning" role="status">Account status is unavailable. Playback will continue, but episode progress syncing is paused. <button type="button" onClick={retryAccount}>Retry</button></p>}
      {syncError && <p className="nf-progress-warning" role="status">{syncError}</p>}
      <CineSrcEmbedPlayer
        embedUrl={embedUrl}
        title={show.title + ' — ' + episode.name}
        onProgress={saveProgress}
        onEpisodeChange={onEpisodeChange}
        failureLabel="episode"
        backLabel="Back to episode details"
        onBack={back}
      />
    </>
  );
}
