import { useEffect, useRef, useState } from "react";
import type Hls from "hls.js";
import { Monitor, RadioTower, X } from "lucide-react";
import type { ImportedIptvChannel } from "../lib/iptvPlaylist";

type Props = {
  channel: ImportedIptvChannel;
  onClose: () => void;
};

type PlaybackSessionResponse = {
  success?: boolean;
  data?: { url?: string; format?: string; expiresAt?: number };
  error?: { message?: string; details?: Record<string, string> };
};

export default function IptvPlaybackPlayer({ channel, onClose }: Props) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [status, setStatus] = useState("Preparing a secure playback session…");
  const [failure, setFailure] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    let hls: Hls | null = null;
    let disposed = false;
    const video = videoRef.current;

    const reportFailure = (message: string) => {
      if (disposed) return;
      setFailure(message);
      setStatus("Playback unavailable");
    };

    const requestPlayback = async () => {
      try {
        const response = await fetch("/api/v1/iptv/playback/session", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ url: channel.url }),
          signal: controller.signal,
        });
        const payload = await response.json().catch(() => null) as PlaybackSessionResponse | null;
        if (!response.ok || !payload?.success || !payload.data?.url) {
          const diagnostic = payload?.error?.details;
          const diagnosticParts = diagnostic ? [
            diagnostic.upstreamStatus ? "HTTP " + diagnostic.upstreamStatus : "",
            diagnostic.upstreamHost ? "host " + diagnostic.upstreamHost : "",
            diagnostic.upstreamContentType ? "type " + diagnostic.upstreamContentType : "",
            diagnostic.upstreamServer ? "server " + diagnostic.upstreamServer : "",
            diagnostic.upstreamCfRay ? "CF-Ray " + diagnostic.upstreamCfRay : "",
            diagnostic.upstreamRequestId ? "provider request " + diagnostic.upstreamRequestId : "",
            diagnostic.upstreamAuthChallenge ? "auth " + diagnostic.upstreamAuthChallenge : "",
            diagnostic.attempt ? "attempt " + diagnostic.attempt : "",
          ].filter(Boolean) : [];
          const message = payload?.error?.message ?? "This channel could not start playback.";
          throw new Error(diagnosticParts.length ? message + " [" + diagnosticParts.join("; ") + "]" : message);
        }
        if (!payload.data.url.startsWith("/api/v1/iptv/playback/resource/")) {
          throw new Error("Kairo returned an invalid playback session.");
        }
        if (payload.data.expiresAt && payload.data.expiresAt <= Date.now()) {
          throw new Error("The playback session expired. Reopen the channel.");
        }
        if (!video || disposed) return;

        const tryAutoplay = () => {
          void video.play().catch(() => {
            if (!disposed) setStatus("Ready — press Play in the video controls.");
          });
        };

        if (payload.data.format === "hls") {
          const nativeHls = video.canPlayType("application/vnd.apple.mpegurl") ||
            video.canPlayType("application/x-mpegURL");
          if (nativeHls) {
            video.src = payload.data.url;
            video.load();
            tryAutoplay();
          } else {
            setStatus("Loading the live stream…");
            const { default: HlsPlayer } = await import("hls.js");
            if (disposed) return;
            if (!HlsPlayer.isSupported()) {
              throw new Error("This browser does not support HLS playback.");
            }
            hls = new HlsPlayer({
              enableWorker: true,
              lowLatencyMode: true,
              backBufferLength: 30,
            });
            hls.on(HlsPlayer.Events.ERROR, (_event, data) => {
              if (!data.fatal || disposed) return;
              if (data.type === HlsPlayer.ErrorTypes.NETWORK_ERROR) {
                hls?.startLoad();
                return;
              }
              if (data.type === HlsPlayer.ErrorTypes.MEDIA_ERROR) {
                hls?.recoverMediaError();
                return;
              }
              reportFailure("The broadcaster stream could not continue. It may be offline or restricted.");
            });
            hls.on(HlsPlayer.Events.MANIFEST_PARSED, tryAutoplay);
            hls.loadSource(payload.data.url);
            hls.attachMedia(video);
          }
        } else if (payload.data.format === "mp4") {
          video.src = payload.data.url;
          video.load();
          tryAutoplay();
        } else {
          throw new Error("This channel uses a format the Kairo player does not support yet.");
        }

        setStatus("Waiting for the broadcaster stream…");
      } catch (error) {
        if (disposed || (error instanceof DOMException && error.name === "AbortError")) return;
        reportFailure(error instanceof Error ? error.message : "Playback could not be started.");
      }
    };

    void requestPlayback();
    return () => {
      disposed = true;
      controller.abort();
      hls?.destroy();
      if (video) {
        video.pause();
        video.removeAttribute("src");
        video.load();
      }
    };
  }, [attempt, channel.url]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const regionLabel = channel.group || "Live TV";

  return (
    <div className="ltv-player-backdrop" role="presentation">
      <section className="ltv-player-window" role="dialog" aria-modal="true" aria-labelledby="ltv-player-title">
        <header className="ltv-player-header">
          <div className="ltv-player-header__brand"><RadioTower size={18} /><span>KAIRO TV</span></div>
          <div className="ltv-player-header__channel">
            <strong id="ltv-player-title">{channel.name}</strong>
            <small>{regionLabel} · LIVE TELEVISION</small>
          </div>
          <button type="button" className="ltv-player-close" onClick={onClose} aria-label="Close player"><X size={19} /></button>
        </header>
        <div className="ltv-player-stage">
          <video
            ref={videoRef}
            controls
            autoPlay
            playsInline
            preload="none"
            poster={channel.logo}
            aria-label={"Live stream: " + channel.name}
            onPlaying={() => { setStatus("Live"); setFailure(""); }}
            onError={() => { setFailure("The broadcaster stream ended or could not be decoded in this browser."); setStatus("Playback unavailable"); }}
          />
          {!failure && status !== "Live" && (
            <div className="ltv-player-status" role="status"><span className="ltv-player-status__pulse" />{status}</div>
          )}
          {failure && (
            <div className="ltv-player-error" role="alert">
              <Monitor size={25} />
              <strong>Unable to play this channel</strong>
              <p>{failure}</p>
              <button type="button" onClick={() => {
                setFailure("");
                setStatus("Retrying playback…");
                setAttempt((value) => value + 1);
              }}>Try again</button>
            </div>
          )}
        </div>
        <footer className="ltv-player-footer">
          <span>Encrypted same-origin stream proxy · Session valid for up to 4 hours</span>
          <span>{status === "Live" ? "PLAYING" : "EARLY PLAYBACK"}</span>
        </footer>
      </section>
    </div>
  );
}
