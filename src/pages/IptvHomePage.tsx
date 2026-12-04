import { ArrowRight, FolderOpen, Import, Radio, Tv } from "lucide-react";
import { Link } from "react-router-dom";
import { IptvChannelRail, IptvEmptyState, iptvGroups } from "../components/IptvChannelUi";
import { useIptvChannels } from "../hooks/useIptvChannels";

export default function IptvHomePage() {
  const channels = useIptvChannels();
  const groups = iptvGroups(channels);
  const recentlyAdded = [...channels].sort((a, b) => b.importedAt - a.importedAt).slice(0, 10);

  return (
    <div className="iptv-tv-page iptv-tv-home">
      <section className="iptv-tv-hero">
        <div className="iptv-tv-hero__copy">
          <span className="iptv-tv-live-label"><i /> YOUR LIVE CHANNEL LIBRARY</span>
          <h1>Live TV.<br /><span>One place.</span></h1>
          <p>Browse the channels you have imported, organise them by group, and open a channel in its own player.</p>
          <div className="iptv-tv-hero__actions">
            <Link className="iptv-tv-button iptv-tv-button--primary" to="/iptv/browse"><Tv size={16} /> Browse channels</Link>
            <Link className="iptv-tv-button" to="/iptv/import"><Import size={16} /> Import playlist</Link>
          </div>
        </div>
        <div className="iptv-tv-hero__visual" aria-hidden="true">
          <span className="iptv-tv-hero__orb iptv-tv-hero__orb--one" />
          <span className="iptv-tv-hero__orb iptv-tv-hero__orb--two" />
          <div className="iptv-tv-hero__screen"><Radio size={46} strokeWidth={1.1} /><b>KAIRO</b><small>LIVE TV</small></div>
          <div className="iptv-tv-hero__signal"><i /><i /><i /><i /><i /></div>
        </div>
      </section>

      <section className="iptv-tv-stats" aria-label="Channel library summary">
        <article><span className="iptv-tv-stat-icon"><Tv size={17} /></span><div><strong>{channels.length.toLocaleString()}</strong><small>Imported channels</small></div></article>
        <article><span className="iptv-tv-stat-icon"><FolderOpen size={17} /></span><div><strong>{groups.length.toLocaleString()}</strong><small>Channel groups</small></div></article>
        <article><span className="iptv-tv-stat-icon"><Radio size={17} /></span><div><strong>On this device</strong><small>Local channel library</small></div></article>
      </section>

      {channels.length === 0 ? (
        <IptvEmptyState
          title="Your channel library is empty"
          description="Import an M3U playlist or open a playlist file to start building your Live TV space. Channels are saved in this browser."
          action={<Link className="iptv-tv-button iptv-tv-button--primary" to="/iptv/import"><Import size={16} /> Import your first playlist</Link>}
        />
      ) : (
        <>
          <IptvChannelRail title="Recently imported" channels={recentlyAdded} />
          {groups.slice(0, 8).map((group) => (
            <IptvChannelRail
              key={group.name}
              title={group.name}
              group={group.name}
              channels={channels.filter((channel) => (channel.group.trim() || "Uncategorised") === group.name).slice(0, 10)}
            />
          ))}
          <section className="iptv-tv-footer-cta">
            <div><span className="iptv-tv-eyebrow">YOUR CHANNEL LIBRARY</span><h2>Explore every channel</h2><p>Search your imported channels or browse the full collection by group.</p></div>
            <Link className="iptv-tv-button" to="/iptv/browse">Open channel guide <ArrowRight size={15} /></Link>
          </section>
        </>
      )}
    </div>
  );
}
