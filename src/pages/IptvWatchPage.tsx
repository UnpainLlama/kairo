import { useEffect, useState } from "react";
import { ArrowLeft, Radio, Tv } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { IptvEmptyState } from "../components/IptvChannelUi";
import { useIptvChannels } from "../hooks/useIptvChannels";
import { findIptvChannel, iptvChannelPath, iptvWatchPath } from "../lib/iptvStorage";

export default function IptvWatchPage() {
  const { channelId } = useParams();
  const channels = useIptvChannels();
  const channel = findIptvChannel(channels, channelId);
  const [playbackError, setPlaybackError] = useState(false);

  useEffect(() => setPlaybackError(false), [channel?.url]);
  let protocol = "";
  try { if (channel) protocol = new URL(channel.url).protocol; } catch { protocol = ""; }
  const browserUnsupported = protocol === "rtmp:" || protocol === "rtmps:";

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
            ) : playbackError ? (
              <div className="iptv-tv-player-state"><Radio size={34} /><strong>Playback could not start.</strong><p>The stream may be offline, blocked by the provider, or unsupported by this browser.</p><button type="button" onClick={() => setPlaybackError(false)}>Try again</button></div>
            ) : (
              <video key={channel.url} src={channel.url} controls playsInline preload="none" poster={channel.logo}
                onError={() => setPlaybackError(true)} aria-label={"Live stream: " + channel.name}>
                Your browser does not support HTML video.
              </video>
            )}
          </div>
          <div className="iptv-tv-watch-titlebar">
            <div><span className="iptv-tv-live-label"><i /> LIVE CHANNEL</span><h1>{channel.name}</h1><p>{channel.group || "Uncategorised"} · Imported from {channel.source}</p></div>
            <Link className="iptv-tv-button" to="/iptv/browse">All channels</Link>
          </div>
          <p className="iptv-tv-player-note">Playback uses the stream URL supplied by your playlist. Browser support varies by format and provider; Kairo does not bypass provider restrictions or DRM.</p>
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
