import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Tv } from "lucide-react";
import type { ImportedIptvChannel } from "../lib/iptvPlaylist";
import { iptvChannelPath, iptvGroupPath, iptvWatchPath } from "../lib/iptvStorage";

export function IptvPageHeading({ eyebrow, title, description, action }: {
  eyebrow: string;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <header className="iptv-tv-page-heading">
      <div>
        <span className="iptv-tv-eyebrow">{eyebrow}</span>
        <h1>{title}</h1>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="iptv-tv-page-heading__action">{action}</div>}
    </header>
  );
}

export function IptvChannelCard({ channel }: { channel: ImportedIptvChannel }) {
  return (
    <article className="iptv-tv-channel-card">
      <Link className="iptv-tv-channel-card__link" to={iptvChannelPath(channel)}>
        <span className="iptv-tv-channel-card__screen">
          {channel.logo
            ? <img src={channel.logo} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"
                onError={(event) => { event.currentTarget.style.display = "none"; }} />
            : <Tv size={28} strokeWidth={1.4} aria-hidden="true" />}
          <span className="iptv-tv-channel-card__open"><ChevronRight size={16} /></span>
        </span>
        <span className="iptv-tv-channel-card__copy">
          <strong>{channel.name}</strong>
          <small>{channel.group || "Uncategorised"}</small>
        </span>
      </Link>
      <Link className="iptv-tv-channel-card__play" to={iptvWatchPath(channel)} aria-label={"Watch " + channel.name}>
        Watch <ChevronRight size={13} aria-hidden="true" />
      </Link>
    </article>
  );
}

export function IptvChannelGrid({ channels }: { channels: ImportedIptvChannel[] }) {
  return (
    <div className="iptv-tv-channel-grid">
      {channels.map((channel) => <IptvChannelCard key={channel.id} channel={channel} />)}
    </div>
  );
}

export function IptvChannelRail({ title, group, channels }: {
  title: string;
  group?: string;
  channels: ImportedIptvChannel[];
}) {
  if (!channels.length) return null;
  return (
    <section className="iptv-tv-section">
      <div className="iptv-tv-section-heading">
        <div><h2>{title}</h2><span>{channels.length.toLocaleString()} channels</span></div>
        {group && <Link to={iptvGroupPath(group)}>View all <ChevronRight size={14} /></Link>}
      </div>
      <div className="iptv-tv-channel-strip">
        {channels.map((channel) => <IptvChannelCard key={channel.id} channel={channel} />)}
      </div>
    </section>
  );
}

export function IptvEmptyState({ title, description, action }: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <section className="iptv-tv-empty">
      <span className="iptv-tv-empty__icon"><Tv size={26} strokeWidth={1.4} /></span>
      <h2>{title}</h2>
      <p>{description}</p>
      {action && <div className="iptv-tv-empty__action">{action}</div>}
    </section>
  );
}

export function iptvGroups(channels: ImportedIptvChannel[]): Array<{ name: string; count: number }> {
  const counts = new Map<string, number>();
  for (const channel of channels) {
    const group = channel.group.trim() || "Uncategorised";
    counts.set(group, (counts.get(group) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => a.name.localeCompare(b.name));
}
