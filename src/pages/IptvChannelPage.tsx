import { ArrowLeft, Play, Radio, Tv } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { IptvEmptyState } from "../components/IptvChannelUi";
import { useIptvChannels } from "../hooks/useIptvChannels";
import { findIptvChannel, iptvGroupPath, iptvWatchPath } from "../lib/iptvStorage";

export default function IptvChannelPage() {
  const { channelId } = useParams();
  const channels = useIptvChannels();
  const channel = findIptvChannel(channels, channelId);

  if (!channel) {
    return <div className="iptv-tv-page iptv-tv-content-page">
      <IptvEmptyState title="Channel not found" description="This channel is not in your imported library on this device." action={<Link className="iptv-tv-button" to="/iptv/browse">Back to channels</Link>} />
    </div>;
  }

  return (
    <div className="iptv-tv-page iptv-tv-detail-page">
      <Link className="iptv-tv-back-link" to="/iptv/browse"><ArrowLeft size={15} /> Channel guide</Link>
      <section className="iptv-tv-channel-detail">
        <div className="iptv-tv-channel-detail__art">
          {channel.logo ? <img src={channel.logo} alt={channel.name + " logo"} referrerPolicy="no-referrer" /> : <Tv size={54} strokeWidth={1.2} />}
        </div>
        <div className="iptv-tv-channel-detail__copy">
          <span className="iptv-tv-live-label"><i /> CHANNEL</span>
          <h1>{channel.name}</h1>
          <Link className="iptv-tv-detail-group" to={iptvGroupPath(channel.group || "Uncategorised")}>{channel.group || "Uncategorised"}</Link>
          <p>Added from {channel.source} on {new Date(channel.importedAt).toLocaleDateString()}.</p>
          <div className="iptv-tv-detail-actions">
            <Link className="iptv-tv-button iptv-tv-button--primary" to={iptvWatchPath(channel)}><Play size={16} fill="currentColor" /> Watch channel</Link>
            <Link className="iptv-tv-button" to="/iptv">Live TV home</Link>
          </div>
          <div className="iptv-tv-detail-meta"><span><Radio size={14} /> Stream source saved locally</span>{channel.tvgId && <span>EPG ID: {channel.tvgId}</span>}</div>
        </div>
      </section>
    </div>
  );
}
