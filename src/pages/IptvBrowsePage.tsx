import { useMemo } from "react";
import { Link, useParams } from "react-router-dom";
import { ChevronRight, FolderOpen } from "lucide-react";
import { IptvChannelGrid, IptvEmptyState, IptvPageHeading, iptvGroups } from "../components/IptvChannelUi";
import { useIptvChannels } from "../hooks/useIptvChannels";
import { iptvGroupPath } from "../lib/iptvStorage";

export default function IptvBrowsePage() {
  const { group } = useParams();
  const channels = useIptvChannels();
  const groups = iptvGroups(channels);
  const filtered = useMemo(
    () => group ? channels.filter((channel) => (channel.group.trim() || "Uncategorised") === group) : channels,
    [channels, group],
  );
  const title = group || "All channels";

  return (
    <div className="iptv-tv-page iptv-tv-content-page">
      <IptvPageHeading
        eyebrow="CHANNEL GUIDE"
        title={title}
        description={group ? "Channels in this group." : "Browse every channel in your imported library."}
        action={<span className="iptv-tv-result-count">{filtered.length.toLocaleString()} channels</span>}
      />
      <nav className="iptv-tv-group-tabs" aria-label="Channel groups">
        <Link className={!group ? "is-active" : ""} to="/iptv/browse"><FolderOpen size={14} /> All</Link>
        {groups.map((item) => <Link key={item.name} className={group === item.name ? "is-active" : ""} to={iptvGroupPath(item.name)}>{item.name}<small>{item.count}</small></Link>)}
      </nav>
      {filtered.length ? <IptvChannelGrid channels={filtered} /> : (
        <IptvEmptyState
          title={channels.length ? "No channels in this group" : "No channels to browse"}
          description={channels.length ? "Choose another group or return to all channels." : "Import an M3U playlist to populate your channel guide."}
          action={<Link className="iptv-tv-button iptv-tv-button--primary" to={channels.length ? "/iptv/browse" : "/iptv/import"}>{channels.length ? "All channels" : "Import playlist"} <ChevronRight size={15} /></Link>}
        />
      )}
    </div>
  );
}
