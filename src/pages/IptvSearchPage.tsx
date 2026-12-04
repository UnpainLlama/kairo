import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Search, X } from "lucide-react";
import { IptvChannelGrid, IptvEmptyState, IptvPageHeading } from "../components/IptvChannelUi";
import { useIptvChannels } from "../hooks/useIptvChannels";

export default function IptvSearchPage() {
  const [params, setParams] = useSearchParams();
  const initialQuery = (params.get("q") ?? "").slice(0, 120);
  const [query, setQuery] = useState(initialQuery);
  const channels = useIptvChannels();

  useEffect(() => setQuery(initialQuery), [initialQuery]);

  const results = useMemo(() => {
    const term = initialQuery.trim().toLocaleLowerCase();
    if (!term) return [];
    return channels.filter((channel) =>
      channel.name.toLocaleLowerCase().includes(term) ||
      channel.group.toLocaleLowerCase().includes(term) ||
      (channel.tvgId ?? "").toLocaleLowerCase().includes(term),
    );
  }, [channels, initialQuery]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = query.trim().replace(/\s+/g, " ").slice(0, 120);
    setParams(clean ? { q: clean } : {});
  }

  return (
    <div className="iptv-tv-page iptv-tv-content-page">
      <IptvPageHeading eyebrow="CHANNEL SEARCH" title="Find a channel" description="Search channel names, groups and playlist identifiers." />
      <form className="iptv-tv-search-form" role="search" onSubmit={submit}>
        <Search size={18} aria-hidden="true" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search your channels..." aria-label="Search imported channels" maxLength={120} />
        {query && <button type="button" aria-label="Clear search" onClick={() => { setQuery(""); setParams({}); }}><X size={15} /></button>}
        <button type="submit">Search</button>
      </form>
      {initialQuery ? (
        <div className="iptv-tv-search-results">
          <div className="iptv-tv-results-heading"><span>{results.length.toLocaleString()} results for <strong>{initialQuery}</strong></span><Link to="/iptv/browse">Browse all channels</Link></div>
          {results.length ? <IptvChannelGrid channels={results} /> : <IptvEmptyState title="No matching channels" description="Try another channel name or group, or browse your full channel library." action={<Link className="iptv-tv-button" to="/iptv/browse">Browse channels</Link>} />}
        </div>
      ) : <IptvEmptyState title="Search your channel library" description="Enter a channel name, group or playlist ID to find it here." />}
    </div>
  );
}
