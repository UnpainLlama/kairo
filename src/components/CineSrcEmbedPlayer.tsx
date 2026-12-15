import { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { CINESRC_ORIGIN } from '../lib/moviePlayback';
import { PLAYER_IFRAME_SANDBOX } from '../lib/playerSandbox';
import '../styles-netflix.css';

export type CineSrcProgressReason = 'timeupdate' | 'pause' | 'ended' | 'pagehide';
export type CineSrcEpisodeChange = {
  seasonNumber: number;
  episodeNumber: number;
  internalNavigation: boolean;
};

type Props = {
  embedUrl: string | null;
  title: string;
  onBack: () => void;
  failureLabel?: 'title' | 'episode';
  backLabel?: string;
  onProgress?: (currentTime: number, duration: number, completed: boolean, reason: CineSrcProgressReason) => void;
  onEpisodeChange?: (change: CineSrcEpisodeChange) => void;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Shared CineSrc iframe wrapper for movies and TV episodes. Incoming messages must match
 * both the exact CineSrc origin and this component's active iframe window.
 */
export default function CineSrcEmbedPlayer({ embedUrl, title, onBack, onProgress, onEpisodeChange, failureLabel = 'title', backLabel = 'Back to title details' }: Props) {
  const [frameUrl, setFrameUrl] = useState(embedUrl);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const lastEmbedUrl = useRef(embedUrl);
  const latestProgress = useRef<{ currentTime: number; duration: number; completed: boolean } | null>(null);
  const onProgressRef = useRef(onProgress);
  const onBackRef = useRef(onBack);
  const onEpisodeChangeRef = useRef(onEpisodeChange);

  useEffect(() => { onProgressRef.current = onProgress; }, [onProgress]);
  useEffect(() => { onBackRef.current = onBack; }, [onBack]);
  useEffect(() => { onEpisodeChangeRef.current = onEpisodeChange; }, [onEpisodeChange]);

  useEffect(() => {
    if (lastEmbedUrl.current === embedUrl) return;
    lastEmbedUrl.current = embedUrl;
    latestProgress.current = null;
    setFrameUrl(embedUrl);
    setLoaded(false);
    setFailed(false);
    setAttempt(value => value + 1);
  }, [embedUrl]);

  useEffect(() => {
    const flushProgress = (reason: CineSrcProgressReason = 'pagehide') => {
      const progress = latestProgress.current;
      if (progress) {
        onProgressRef.current?.(progress.currentTime, progress.duration, progress.completed, reason);
      }
    };

    const onMessage = (event: MessageEvent<unknown>) => {
      if (event.origin !== CINESRC_ORIGIN) return;
      if (event.source !== frameRef.current?.contentWindow) return;
      if (!isRecord(event.data) || typeof event.data.type !== 'string') return;
      const data = event.data;

      if (data.type === 'cinesrc:close') {
        onBackRef.current();
      } else if (data.type === 'cinesrc:ready') {
        setLoaded(true);
        setFailed(false);
      } else if (data.type === 'cinesrc:error') {
        setFailed(true);
      } else if (data.type === 'cinesrc:nextepisode') {
        const seasonNumber = typeof data.season === 'number' ? data.season : Number(data.season);
        const episodeNumber = typeof data.episode === 'number' ? data.episode : Number(data.episode);
        if (!Number.isInteger(seasonNumber) || seasonNumber < 0 || seasonNumber > 999 ||
            !Number.isInteger(episodeNumber) || episodeNumber < 0 || episodeNumber > 9999) return;

        // Save the outgoing episode before the active identity changes.
        flushProgress();
        latestProgress.current = null;
        onEpisodeChangeRef.current?.({
          seasonNumber,
          episodeNumber,
          internalNavigation: data.internalNavigation === true,
        });
      } else if (data.type === 'cinesrc:timeupdate' || data.type === 'cinesrc:pause' || data.type === 'cinesrc:ended') {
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
      if (event.key === 'Escape' && !document.fullscreenElement) onBackRef.current();
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushProgress();
    };
    const onPageHide = () => flushProgress();
    window.addEventListener('message', onMessage);
    window.addEventListener('keydown', onKey);
    window.addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('message', onMessage);
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pagehide', onPageHide);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      flushProgress();
    };
  }, []);

  const backButton = (
    <button type="button" className="nf-player-back" onClick={onBack} aria-label={backLabel}>
      <ArrowLeft size={32} aria-hidden="true" />
    </button>
  );

  if (!frameUrl) {
    return (
      <div className="nf nf-player" role="alert">
        {backButton}
        <div className="nf-player-msg"><h2>This title can&apos;t be played</h2><p>It is missing a valid TMDB identifier.</p></div>
      </div>
    );
  }

  return (
    <div className="nf nf-player">
      <iframe
        key={attempt}
        ref={frameRef}
        className="nf-player-frame"
        src={frameUrl}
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
          <p>We couldn&apos;t start this {failureLabel}. Please try again.</p>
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
