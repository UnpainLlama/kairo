import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { CINESRC_ORIGIN, cinesrcMovieEmbedUrl, cinesrcTvEpisodeEmbedUrl } from '../lib/moviePlayback';
import { PLAYER_IFRAME_SANDBOX } from '../lib/playerSandbox';
import '../styles-netflix.css';

type ProgressReason = 'timeupdate' | 'pause' | 'ended' | 'pagehide';
type ProgressHandler = (currentTime: number, duration: number, completed: boolean, reason: ProgressReason) => void;

type Props = {
  /** Numeric TMDB identifier supplied by Kairo's Movies or TV catalogue. */
  tmdbId: string;
  mediaType: 'movie' | 'tv';
  title: string;
  onBack: () => void;
  seasonNumber?: number;
  episodeNumber?: number;
  initialTime?: number;
  onProgress?: ProgressHandler;
  onEpisodeChange?: (seasonNumber: number, episodeNumber: number, internalNavigation: boolean) => void;
  /** Keep the iframe alive when CineSrc itself has already advanced to another TV episode. */
  preserveIframeSource?: boolean;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Full-screen CineSrc player shared by Movies and TV. All provider messages are accepted only
 * from the exact CineSrc origin and this component's active iframe window.
 */
export default function CineSrcEmbedPlayer({
  tmdbId,
  mediaType,
  title,
  onBack,
  seasonNumber,
  episodeNumber,
  initialTime = 0,
  onProgress,
  onEpisodeChange,
  preserveIframeSource = false,
}: Props) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const latestProgress = useRef<{ currentTime: number; duration: number; completed: boolean } | null>(null);
  const onProgressRef = useRef(onProgress);
  const onEpisodeChangeRef = useRef(onEpisodeChange);

  useEffect(() => { onProgressRef.current = onProgress; }, [onProgress]);
  useEffect(() => { onEpisodeChangeRef.current = onEpisodeChange; }, [onEpisodeChange]);

  const embedUrl = useMemo(() => {
    try {
      return mediaType === 'tv'
        ? cinesrcTvEpisodeEmbedUrl(tmdbId, seasonNumber ?? -1, episodeNumber ?? -1, initialTime)
        : cinesrcMovieEmbedUrl(tmdbId, initialTime);
    } catch {
      return null;
    }
  }, [tmdbId, mediaType, seasonNumber, episodeNumber, initialTime]);

  // CineSrc can advance the episode inside its iframe. In that case the page URL changes but
  // the existing iframe must remain mounted (per CineSrc's nextepisode event contract).
  const [activeEmbedUrl, setActiveEmbedUrl] = useState(embedUrl);
  const activeEmbedUrlRef = useRef(embedUrl);
  useEffect(() => {
    if (preserveIframeSource || activeEmbedUrlRef.current === embedUrl) return;
    activeEmbedUrlRef.current = embedUrl;
    setActiveEmbedUrl(embedUrl);
    setLoaded(false);
    setFailed(false);
    latestProgress.current = null;
  }, [embedUrl, preserveIframeSource]);

  useEffect(() => {
    const onMessage = (event: MessageEvent<unknown>) => {
      if (event.origin !== CINESRC_ORIGIN) return;
      if (event.source !== frameRef.current?.contentWindow) return;
      if (!isRecord(event.data) || typeof event.data.type !== 'string') return;
      const data = event.data;

      if (data.type === 'cinesrc:close') {
        onBack();
      } else if (data.type === 'cinesrc:ready') {
        setLoaded(true);
        setFailed(false);
      } else if (data.type === 'cinesrc:error') {
        setFailed(true);
      } else if (data.type === 'cinesrc:nextepisode' && mediaType === 'tv') {
        const nextSeason = data.season;
        const nextEpisode = data.episode;
        if (
          typeof nextSeason === 'number' && Number.isInteger(nextSeason) && nextSeason >= 0 && nextSeason <= 999 &&
          typeof nextEpisode === 'number' && Number.isInteger(nextEpisode) && nextEpisode >= 0 && nextEpisode <= 9999
        ) {
          const previous = latestProgress.current;
          if (previous) {
            onProgressRef.current?.(previous.currentTime, previous.duration, previous.completed, 'pause');
          }
          latestProgress.current = null;
          onEpisodeChangeRef.current?.(nextSeason, nextEpisode, data.internalNavigation === true);
        }
      } else if (
        data.type === 'cinesrc:timeupdate' ||
        data.type === 'cinesrc:pause' ||
        data.type === 'cinesrc:ended'
      ) {
        const current = typeof data.currentTime === 'number' && Number.isFinite(data.currentTime)
          ? data.currentTime : latestProgress.current?.currentTime;
        const duration = typeof data.duration === 'number' && Number.isFinite(data.duration)
          ? data.duration : latestProgress.current?.duration;
        if (current === undefined || current === null || duration === undefined || duration === null || duration <= 0) return;
        const completed = data.type === 'cinesrc:ended' || Boolean(latestProgress.current?.completed) ||
          current >= duration - Math.max(30, duration * 0.02);
        latestProgress.current = { currentTime: Math.max(0, Math.min(duration, current)), duration, completed };
        const reason = data.type === 'cinesrc:pause' ? 'pause' : data.type === 'cinesrc:ended' ? 'ended' : 'timeupdate';
        onProgressRef.current?.(latestProgress.current.currentTime, duration, completed, reason);
      }
    };

    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !document.fullscreenElement) onBack();
    };
    const flushProgress = () => {
      const progress = latestProgress.current;
      if (progress) onProgressRef.current?.(progress.currentTime, progress.duration, progress.completed, 'pagehide');
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushProgress();
    };

    window.addEventListener('message', onMessage);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pagehide', flushProgress);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pagehide', flushProgress);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      flushProgress();
    };
  }, [mediaType, onBack]);

  const backButton = (
    <button type="button" className="nf-player-back" onClick={onBack} aria-label={mediaType === 'tv' ? 'Back to episode list' : 'Back to movie details'}>
      <ArrowLeft size={32} aria-hidden="true" />
    </button>
  );

  if (!embedUrl || !activeEmbedUrl) {
    return (
      <div className="nf nf-player" role="alert">
        {backButton}
        <div className="nf-player-msg">
          <h2>This title can&apos;t be played</h2>
          <p>It is missing a valid {mediaType === 'tv' ? 'TV show, season or episode' : 'movie'} ID.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="nf nf-player">
      <iframe
        key={attempt}
        ref={frameRef}
        className="nf-player-frame"
        src={activeEmbedUrl}
        title={title}
        sandbox={PLAYER_IFRAME_SANDBOX}
        allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
        allowFullScreen
        referrerPolicy="origin"
        onLoad={() => { setLoaded(true); setFailed(false); }}
      />
      {!loaded && !failed && <>{backButton}<span className="nf-spinner" role="status" aria-label="Loading" /></>}
      {failed && (
        <div className="nf-player-msg nf-player-error" role="alert">
          <h2>Playback error</h2>
          <p>We couldn&apos;t start this episode. Please try again.</p>
          <div className="nf-player-error-actions">
            <button type="button" className="nf-btn play" onClick={() => {
              setFailed(false);
              setLoaded(false);
              setAttempt(value => value + 1);
            }}>Try again</button>
            <button type="button" className="nf-btn info" onClick={onBack}>Go back</button>
          </div>
        </div>
      )}
    </div>
  );
}
