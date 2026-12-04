import { ArrowLeft, Tv } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import IptvPlaybackPlayer from "../components/IptvPlaybackPlayer";
import { IptvEmptyState } from "../components/IptvChannelUi";
import { useIptvChannels } from "../hooks/useIptvChannels";
import { findIptvChannel, iptvChannelPath, iptvWatchPath } from "../lib/iptvStorage";

export default function IptvWatchPage() {
  const { channelId } = useParams();
  const navigate = useNavigate();
  const channels = useIptvChannels();
  const channel = findIptvChannel(channels, channelId);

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
          <div className="iptv-tv-player iptv-tv-player--starting">
            <Tv size={34} />
            <strong>Opening secure player</strong>
            <p>Kairo is preparing the channel stream and loading its playback controls.</p>
          </div>
          <div className="iptv-tv-watch-titlebar">
            <div><span className="iptv-tv-live-label"><i /> LIVE CHANNEL</span><h1>{channel.name}</h1><p>{channel.group || "Uncategorised"} · Imported from {channel.source}</p></div>
            <Link className="iptv-tv-button" to="/iptv/browse">All channels</Link>
          </div>
          <p className="iptv-tv-player-note">Playback uses Kairo’s secure same-origin relay for approved stream hosts. Providers must still make the channel publicly available; authentication, DRM and provider restrictions are not bypassed.</p>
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
      <IptvPlaybackPlayer channel={channel} onClose={() => navigate(iptvChannelPath(channel))} />
    </div>
  );
}
