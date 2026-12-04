import { useEffect, useRef, useState } from "react";
import type Hls from "hls.js";
import { ArrowLeft, Play, Radio, Tv } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { IptvEmptyState } from "../components/IptvChannelUi";
import { useIptvChannels } from "../hooks/useIptvChannels";
import { findIptvChannel, iptvChannelPath, iptvWatchPath } from "../lib/iptvStorage";
import { isHlsStreamUrl } from "../lib/iptvPlayback";

export default function IptvWatchPage() {
  const { channelId } = useParams();
  const channels = useIptvChannels();
  const channel = findIptvChannel(channels, channelId);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playbackError, setPlaybackError] = useState<string | null>(null);
  const [playbackAttempt, setPlaybackAttempt] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  let protocol = "";
  try { if (channel) protocol = new URL(channel.url).protocol; } catch { protocol = ""; }
  const browserUnsupported = protocol === "rtmp:" || protocol === "rtmps:";

  useEffect(() => {
    if (!channel || browserUnsupported) return;
    const video = videoRef.current;
    if (!video) return;

    let active = true;
    let hls: Hls | null = null;
    let recoveredNetworkError = false;
    let recoveredMediaError = false;

    const showError = (message: string) => {
      if (active) setPlaybackError(message);
    };
    const useNativePlayback = () => {
      if (!active) return;
      video.src = channel.url;
      video.load();
    };

    setPlaybackError(null);
    setIsPlaying(false);

    if (!isHlsStreamUrl(channel.url)) {
      useNativePlayback();
    } else {
      const nativeHlsAvailable = video.canPlayType("application/vnd.apple.mpegurl") !== "";
      const preferNativeHls = nativeHlsAvailable && "ManagedMediaSource" in window;

      if (preferNativeHls) {
        useNativePlayback();
      } else {
        const loadHlsPlayer = async () => {
          try {
            const { default: HlsPlayer } = await import("hls.js");
            if (!active) return;

            if (HlsPlayer.isSupported()) {
              hls = new HlsPlayer();
              hls.on(HlsPlayer.Events.ERROR, (_event, data) => {
                if (!active || !data.fatal) return;

                if (data.type === HlsPlayer.ErrorTypes.NETWORK_ERROR && !recoveredNetworkError) {
                  recoveredNetworkError = true;
                  hls?.startLoad();
                  return;
                }

                if (data.type === HlsPlayer.ErrorTypes.MEDIA_ERROR && !recoveredMediaError) {
                  recoveredMediaError = true;
                  hls?.recoverMediaError();
                  return;
                }

                hls?.destroy();
                hls = null;
                showError("The HLS stream failed to load. The provider may be offline or may not allow cross-origin GET requests for its manifest or segments.");
              });
              hls.on(HlsPlayer.Events.MANIFEST_PARSED, () => {
                if (active) setPlaybackError(null);
              });
              hls.loadSource(channel.url);
              hls.attachMedia(video);
            } else if (nativeHlsAvailable) {
              useNativePlayback();
            } else {
              showError("This browser does not support HLS playback.");
            }
          } catch {
            if (!active) return;
            if (nativeHlsAvailable) {
              useNativePlayback();
            } else {
              showError("The HLS playback engine could not be loaded in this browser.");
            }
          }
        };

        void loadHlsPlayer();
      }
    }

    return () => {
      active = false;
      if (hls) hls.destroy();
      video.pause();
      video.removeAttribute("src");
      video.load();
    };
  }, [channel?.url, browserUnsupported, playbackAttempt]);

  if (!channel) {
    return <div className="iptv-tv-page iptv-tv-content-page">
      <IptvEmptyState title="Channel not found" description="This channel is not in your imported library on this device." action={<Link className="iptv-tv-button" to="/iptv/browse">Back to channels</Link>} />
    </div>;
  }

  const queue = channels.filter((item) => item.id !== channel.id).slice(0, 12);

  return (
    <div className="iptv-tv-page iptv-tv-watch-page">
      <Link className="iptv-tv-back-link" to={iptvChannelPath(channel)}><ArrowLeft size={15} /> Channel details</Link>
      <div className="iptv-tv-watch-layout">
        <section className="iptv-tv-watch-main">
          <div className="iptv-tv-player">
            {browserUnsupported ? (
              <div className="iptv-tv-player-state"><Tv size={34} /><strong>This stream format is not supported by the browser player.</strong><p>RTMP streams need a compatible external player.</p></div>
            ) : (
              <>
                <video
                  ref={videoRef}
                  controls
                  playsInline
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  preload="none"
                  poster={channel.logo}
                  onError={() => setPlaybackError("The stream may be offline, blocked by its provider, or encoded with a format this browser cannot play.")}
                  aria-label={"Live stream: " + channel.name}
                >
                  Your browser does not support HTML video.
                </video>
                {!isPlaying && !playbackError && (
                  <button
                    className="iptv-tv-player-play"
                    type="button"
                    aria-label={"Play " + channel.name}
                    onClick={async () => {
                      const video = videoRef.current;
                      if (!video) return;
                      try {
                        await video.play();
                        setPlaybackError(null);
                      } catch {
                        setPlaybackError("Playback was blocked or could not start. Check the stream and try again.");
                      }
                    }}
                  >
                    <Play size={27} fill="currentColor" aria-hidden="true" />
                    <span>Play</span>
                  </button>
                )}
                {playbackError && (
                  <div className="iptv-tv-player-state" style={{ position: "absolute", inset: 0, zIndex: 2, background: "#000" }}>
                    <Radio size={34} />
                    <strong>Playback could not start.</strong>
                    <p>{playbackError}</p>
                    <button type="button" onClick={() => {
                      setPlaybackError(null);
                      setPlaybackAttempt((attempt) => attempt + 1);
                    }}>Try again</button>
                  </div>
                )}
              </>
            )}
          </div>
          <div className="iptv-tv-watch-titlebar">
            <div><span className="iptv-tv-live-label"><i /> LIVE CHANNEL</span><h1>{channel.name}</h1><p>{channel.group || "Uncategorised"} · Imported from {channel.source}</p></div>
            <Link className="iptv-tv-button" to="/iptv/browse">All channels</Link>
          </div>
          <p className="iptv-tv-player-note">HLS streams use HLS.js where supported, with native HLS as a fallback. Providers must allow cross-origin GET requests for HLS manifests and segments. Kairo plays the supplied stream URL directly and does not bypass provider restrictions or DRM.</p>
        </section>
        <aside className="iptv-tv-watch-queue">
          <div className="iptv-tv-section-heading"><div><h2>More channels</h2><span>From your library</span></div><Link to="/iptv/browse">View all</Link></div>
          {queue.length ? queue.map((item) => (
            <Link className="iptv-tv-queue-item" key={item.id} to={iptvWatchPath(item)}>
              <span className="iptv-tv-queue-item__logo">{item.logo ? <img src={item.logo} alt="" /> : <Tv size={16} />}</span>
              <span><strong>{item.name}</strong><small>{item.group}</small></span>
            </Link>
          )) : <p className="iptv-tv-queue-empty">Import more channels to build your guide.</p>}
        </aside>
      </div>
    </div>
  );
}
