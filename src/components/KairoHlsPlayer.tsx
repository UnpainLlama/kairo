import { useEffect, useRef, useState } from 'react';
import Hls from 'hls.js';

type ProgressReason = 'timeupdate' | 'pause' | 'ended' | 'pagehide';
export type KairoSubtitleTrack = { src: string; label: string; language: string };
type Props = {
  src: string;
  title: string;
  initialTime?: number;
  preferredQuality?: 'auto' | '1080p' | '720p' | '480p';
  subtitleTracks?: KairoSubtitleTrack[];
  subtitlesEnabled?: boolean;
  defaultSubtitleLanguage?: string;
  subtitleSize?: 'small' | 'medium' | 'large';
  subtitleBackground?: boolean;
  onProgress: (currentTime: number, duration: number, completed: boolean, reason: ProgressReason) => void;
  onError: () => void;
  onEnded?: () => void;
};
type Quality = { value: number; label: string };

function targetHeight(value: Props['preferredQuality']): number | null {
  if (!value || value === 'auto') return null;
  return Number(value.replace('p', ''));
}

export default function KairoHlsPlayer({
  src, title, initialTime = 0, preferredQuality = 'auto',
  subtitleTracks = [], subtitlesEnabled = true, defaultSubtitleLanguage = 'en',
  subtitleSize = 'medium', subtitleBackground = true, onProgress, onError, onEnded,
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const latest = useRef<{ currentTime: number; duration: number; completed: boolean } | null>(null);
  const progressRef = useRef(onProgress);
  const errorRef = useRef(onError);
  const endedRef = useRef(onEnded);
  const [qualities, setQualities] = useState<Quality[]>([]);
  const [quality, setQuality] = useState('-1');
  const [subtitleLanguage, setSubtitleLanguage] = useState(
    subtitlesEnabled ? defaultSubtitleLanguage : 'off',
  );

  useEffect(() => { progressRef.current = onProgress; }, [onProgress]);
  useEffect(() => { errorRef.current = onError; }, [onError]);
  useEffect(() => { endedRef.current = onEnded; }, [onEnded]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;
    setQualities([]);
    setQuality('-1');
    let recovered = false;

    const save = (reason: ProgressReason) => {
      const duration = Number.isFinite(video.duration) ? video.duration : latest.current?.duration ?? 0;
      const currentTime = Number.isFinite(video.currentTime) ? video.currentTime : latest.current?.currentTime ?? 0;
      if (duration <= 0) return;
      const completed = reason === 'ended' || currentTime >= duration - Math.max(30, duration * 0.02);
      latest.current = { currentTime: completed ? duration : Math.max(0, Math.min(currentTime, duration)), duration, completed };
      progressRef.current(latest.current.currentTime, duration, completed, reason);
    };
    const onTime = () => save('timeupdate');
    const onPause = () => save('pause');
    const onEndedEvent = () => { save('ended'); endedRef.current?.(); };
    const onErrorEvent = () => errorRef.current();
    const flush = () => {
      const current = latest.current;
      if (current) progressRef.current(current.currentTime, current.duration, current.completed, 'pagehide');
    };

    video.addEventListener('timeupdate', onTime);
    video.addEventListener('pause', onPause);
    video.addEventListener('ended', onEndedEvent);
    video.addEventListener('error', onErrorEvent);
    window.addEventListener('pagehide', flush);

    let hls: Hls | null = null;
    if (Hls.isSupported()) {
      // Prefer HLS.js where Media Source Extensions are available so quality
      // selection and fatal-error recovery work consistently. Native HLS is
      // the compatibility fallback for browsers without HLS.js support.
      hls = new Hls({ enableWorker: true, lowLatencyMode: false, capLevelToPlayerSize: true });
      hlsRef.current = hls;
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        const levels = hls?.levels ?? [];
        setQualities(levels.map((level, index) => ({
          value: index,
          label: level.height ? level.height + 'p' : Math.round(level.bitrate / 1000) + ' kbps',
        })));
        const target = targetHeight(preferredQuality);
        if (target && levels.length) {
          const eligible = levels.map((level, index) => ({ height: level.height ?? 0, index }))
            .filter(level => level.height > 0 && level.height <= target)
            .sort((a, b) => b.height - a.height);
          const best = eligible[0] ?? levels.map((level, index) => ({ height: level.height ?? 0, index }))
            .sort((a, b) => a.height - b.height)[0];
          if (best) {
            hls!.currentLevel = best.index;
            setQuality(String(best.index));
          }
        }
        if (initialTime > 0 && Number.isFinite(initialTime)) {
          try { video.currentTime = initialTime; } catch { /* media metadata may not be ready */ }
        }
      });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return;
        if (!recovered && data.type === Hls.ErrorTypes.NETWORK_ERROR) {
          recovered = true;
          hls?.startLoad();
          return;
        }
        if (!recovered && data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          recovered = true;
          hls?.recoverMediaError();
          return;
        }
        errorRef.current();
      });
      hls.loadSource(src);
      hls.attachMedia(video);
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = src;
    } else {
      errorRef.current();
    }

    const onLoaded = () => {
      if (initialTime > 0 && Number.isFinite(initialTime) && video.currentTime < 1) {
        try { video.currentTime = initialTime; } catch { /* metadata may not be ready */ }
      }
    };
    video.addEventListener('loadedmetadata', onLoaded);

    return () => {
      flush();
      video.removeEventListener('timeupdate', onTime);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('ended', onEndedEvent);
      video.removeEventListener('error', onErrorEvent);
      video.removeEventListener('loadedmetadata', onLoaded);
      window.removeEventListener('pagehide', flush);
      hls?.destroy();
      hlsRef.current = null;
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, [src, initialTime, preferredQuality]);

  useEffect(() => {
    setSubtitleLanguage(subtitlesEnabled ? defaultSubtitleLanguage : 'off');
  }, [src, subtitlesEnabled, defaultSubtitleLanguage]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const apply = () => {
      Array.from(video.textTracks).forEach((track, index) => {
        const source = subtitleTracks[index];
        track.mode = subtitleLanguage !== 'off' && source?.language.toLowerCase() === subtitleLanguage.toLowerCase()
          ? 'showing' : 'disabled';
      });
    };
    video.addEventListener('loadedmetadata', apply);
    for (const track of Array.from(video.textTracks)) track.addEventListener('load', apply);
    apply();
    return () => {
      video.removeEventListener('loadedmetadata', apply);
      for (const track of Array.from(video.textTracks)) track.removeEventListener('load', apply);
    };
  }, [src, subtitleTracks, subtitleLanguage]);

  return (
    <div className={'kairo-hls-player subtitles-' + subtitleSize + (subtitleBackground ? ' subtitles-background' : '')}>
      <video ref={videoRef} autoPlay controls playsInline preload="metadata" aria-label={title} crossOrigin="anonymous">
        {subtitleTracks.map((track, index) => <track
          key={track.src + ':' + index}
          kind="subtitles"
          src={track.src}
          srcLang={track.language}
          label={track.label}
        />)}
      </video>
      <div className="kairo-hls-controls">
        {qualities.length > 1 && <label className="kairo-hls-quality">
          <span>Quality</span>
          <select aria-label="Playback quality" value={quality} onChange={event => {
            setQuality(event.target.value);
            if (hlsRef.current) hlsRef.current.currentLevel = Number(event.target.value);
          }}>
            <option value="-1">Auto</option>
            {qualities.slice().reverse().map(item => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>}
        {subtitleTracks.length > 0 && <label className="kairo-hls-subtitles">
          <span>Subtitles</span>
          <select aria-label="Subtitle track" value={subtitleLanguage} onChange={event => setSubtitleLanguage(event.target.value)}>
            <option value="off">Off</option>
            {subtitleTracks.map((track, index) => <option key={track.src + ':' + index} value={track.language}>{track.label}</option>)}
          </select>
        </label>}
      </div>
      <style>{`.kairo-hls-player.subtitles-small video::cue{font-size:85%}.kairo-hls-player.subtitles-medium video::cue{font-size:100%}.kairo-hls-player.subtitles-large video::cue{font-size:125%}.kairo-hls-player.subtitles-background video::cue{background:rgba(0,0,0,.72);text-shadow:none}`}</style>
    </div>
  );
}
