import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import { Download, FileUp, Import, Search, Trash2, Tv } from "lucide-react";
import {
  parseM3uPlaylist,
  serializeM3uPlaylist,
  type ImportedIptvChannel,
  type IptvChannel,
} from "../lib/iptvPlaylist";
import "../styles-iptv-import.css";

const STORAGE_KEY = "kairo.iptv.channels.v1";
const SOURCES = [
  { id: "kids", label: "Kids", url: "https://iptv-org.github.io/iptv/categories/kids.m3u" },
  { id: "animation", label: "Animation", url: "https://iptv-org.github.io/iptv/categories/animation.m3u" },
  { id: "movies", label: "Movies", url: "https://iptv-org.github.io/iptv/categories/movies.m3u" },
  { id: "series", label: "Series", url: "https://iptv-org.github.io/iptv/categories/series.m3u" },
  { id: "fr", label: "France — Kairo IPTV fork", url: "https://raw.githubusercontent.com/UnpainLlama/iptv/master/streams/fr.m3u" },
  { id: "za", label: "South Africa — Kairo IPTV fork", url: "https://raw.githubusercontent.com/UnpainLlama/iptv/master/streams/za.m3u" },
  { id: "uk", label: "United Kingdom — Kairo IPTV fork", url: "https://raw.githubusercontent.com/UnpainLlama/iptv/master/streams/uk.m3u" },
  { id: "us", label: "United States — Kairo IPTV fork", url: "https://raw.githubusercontent.com/UnpainLlama/iptv/master/streams/us.m3u" },
];

type PlaylistResponse = {
  success: boolean;
  data?: { playlist?: string; sourceUrl?: string };
  error?: { message?: string };
};

function readStoredChannels(): ImportedIptvChannel[] {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]");
    return Array.isArray(value) ? value.filter((item): item is ImportedIptvChannel =>
      item && typeof item.id === "string" && typeof item.name === "string" &&
      typeof item.url === "string" && typeof item.group === "string",
    ) : [];
  } catch {
    return [];
  }
}

export default function IptvImportPage() {
  const [preset, setPreset] = useState("kids");
  const [sourceUrl, setSourceUrl] = useState(SOURCES[0].url);
  const [sourceName, setSourceName] = useState("Kids");
  const [channels, setChannels] = useState<IptvChannel[]>([]);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [imported, setImported] = useState<ImportedIptvChannel[]>([]);
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("all");
  const [showAll, setShowAll] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => { setImported(readStoredChannels()); }, []);

  const groups = useMemo(() => {
    const values = Array.from(new Set(channels.map((item) => item.group).filter(Boolean)));
    return values.sort((a, b) => a.localeCompare(b));
  }, [channels]);

  const filteredChannels = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    return channels.filter((channel) => {
      const matchesSearch = !search ||
        channel.name.toLocaleLowerCase().includes(search) ||
        channel.group.toLocaleLowerCase().includes(search) ||
        (channel.tvgId ?? "").toLocaleLowerCase().includes(search);
      return matchesSearch && (group === "all" || channel.group === group);
    });
  }, [channels, group, query]);

  const visibleChannels = showAll ? filteredChannels : filteredChannels.slice(0, 80);
  const selectedCount = selected.size;
  const allVisibleSelected = visibleChannels.length > 0 && visibleChannels.every((item) => selected.has(item.id));

  async function loadRemotePlaylist() {
    const url = sourceUrl.trim();
    if (!url) { setError("Enter a playlist URL first."); return; }
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/v1/iptv/playlist", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ url }),
      });
      const payload = await response.json() as PlaylistResponse;
      if (!response.ok || !payload.success || typeof payload.data?.playlist !== "string") {
        throw new Error(payload.error?.message || "The playlist could not be loaded.");
      }
      const parsed = parseM3uPlaylist(payload.data.playlist);
      setChannels(parsed);
      setSelected(new Set(parsed.map((item) => item.id)));
      setSourceName(SOURCES.find((item) => item.url === url)?.label || new URL(url).hostname);
      setGroup("all");
      setQuery("");
      setShowAll(false);
      if (!parsed.length) setNotice("The playlist loaded, but it did not contain any supported channel entries.");
      else setNotice(parsed.length.toLocaleString() + " channels loaded. Choose what to import.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "The playlist could not be loaded.");
    } finally {
      setLoading(false);
    }
  }

  async function loadFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError("");
    setNotice("");
    try {
      const parsed = parseM3uPlaylist(await file.text());
      setChannels(parsed);
      setSelected(new Set(parsed.map((item) => item.id)));
      setSourceName(file.name);
      setSourceUrl("");
      setPreset("custom");
      setGroup("all");
      setQuery("");
      setShowAll(false);
      setNotice(parsed.length.toLocaleString() + " channels read from " + file.name + ".");
      if (!parsed.length) setError("No channel entries were found in that file.");
    } catch {
      setError("That file could not be read as an M3U playlist.");
    }
  }

  function choosePreset(value: string) {
    setPreset(value);
    const selectedSource = SOURCES.find((item) => item.id === value);
    if (selectedSource) {
      setSourceUrl(selectedSource.url);
      setSourceName(selectedSource.label);
    }
  }

  function toggleChannel(id: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function toggleVisible() {
    setSelected((current) => {
      const next = new Set(current);
      for (const channel of visibleChannels) {
        if (allVisibleSelected) next.delete(channel.id);
        else next.add(channel.id);
      }
      return next;
    });
  }

  function importSelected() {
    const toImport = channels.filter((item) => selected.has(item.id));
    if (!toImport.length) { setNotice("Select at least one channel to import."); return; }
    const existing = readStoredChannels();
    const existingUrls = new Set(existing.map((item) => item.url));
    const now = Date.now();
    const additions = toImport
      .filter((item) => !existingUrls.has(item.url))
      .map((item) => ({ ...item, source: sourceName, importedAt: now }));
    const updated = [...existing, ...additions];
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      setImported(updated);
      setNotice(additions.length.toLocaleString() + " new channels imported. " +
        (toImport.length - additions.length).toLocaleString() + " duplicates skipped.");
    } catch {
      setError("The browser could not save this many channels. Try importing a smaller selection.");
    }
  }

  function removeImported(id: string) {
    const updated = imported.filter((item) => item.id !== id);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
    setImported(updated);
  }

  function clearImported() {
    localStorage.removeItem(STORAGE_KEY);
    setImported([]);
    setNotice("Imported channels cleared from this browser.");
  }

  function exportImported() {
    const blob = new Blob([serializeM3uPlaylist(imported)], { type: "audio/x-mpegurl;charset=utf-8" });
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = "kairo-iptv.m3u";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(objectUrl);
  }

  return (
    <main className="iptv-import-page">
      <header className="iptv-import-heading">
        <span className="iptv-import-eyebrow">KAIRO · CHANNEL SOURCES</span>
        <h1>IPTV playlist importer</h1>
        <p>Choose a playlist, preview its channels, and add the ones you want to your library.</p>
      </header>

      <section className="iptv-source-panel" aria-labelledby="iptv-source-title">
        <div className="iptv-panel-heading">
          <span className="iptv-panel-icon"><Import size={19} /></span>
          <div><h2 id="iptv-source-title">Add a playlist</h2><p>Import from IPTV playlists or open an M3U file from your device.</p></div>
        </div>

        <div className="iptv-source-grid">
          <label>
            <span>Playlist source</span>
            <select value={preset} onChange={(event) => choosePreset(event.target.value)}>
              {SOURCES.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              <option value="custom">Custom playlist URL</option>
            </select>
          </label>
          <label className="iptv-url-field">
            <span>M3U playlist URL</span>
            <input type="url" value={sourceUrl}
              onChange={(event) => { setSourceUrl(event.target.value); setPreset("custom"); }}
              placeholder="https://…/playlist.m3u" />
          </label>
          <button type="button" className="iptv-primary-button" onClick={() => void loadRemotePlaylist()} disabled={loading || !sourceUrl.trim()}>
            <Import size={17} /> {loading ? "Loading…" : "Load playlist"}
          </button>
          <label className="iptv-file-button">
            <FileUp size={17} /> Open M3U file
            <input type="file" accept=".m3u,.m3u8,.txt,audio/x-mpegurl,application/vnd.apple.mpegurl" onChange={(event) => void loadFile(event)} />
          </label>
        </div>
        <p className="iptv-source-help">Remote URLs are fetched through Kairo from IPTV.org and raw GitHub playlist files. Local M3U files can also be opened directly.</p>
        {error && <p className="iptv-message is-error" role="alert">{error}</p>}
        {notice && <p className="iptv-message" role="status">{notice}</p>}
      </section>

      {channels.length > 0 && (
        <section className="iptv-channel-panel" aria-labelledby="iptv-preview-title">
          <div className="iptv-section-heading">
            <div>
              <span className="iptv-import-eyebrow">PLAYLIST PREVIEW</span>
              <h2 id="iptv-preview-title">{sourceName}</h2>
              <p>{channels.length.toLocaleString()} channels · {selectedCount.toLocaleString()} selected</p>
            </div>
            <button type="button" className="iptv-primary-button" onClick={importSelected} disabled={!selectedCount}>
              <Import size={17} /> Import selected ({selectedCount.toLocaleString()})
            </button>
          </div>

          <div className="iptv-filter-row">
            <label className="iptv-search-field">
              <Search size={17} />
              <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search channel names or groups" aria-label="Search playlist channels" />
            </label>
            <label className="iptv-group-filter">
              <span>Group</span>
              <select value={group} onChange={(event) => setGroup(event.target.value)}>
                <option value="all">All groups</option>
                {groups.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </label>
          </div>

          <div className="iptv-list-toolbar">
            <span>{filteredChannels.length.toLocaleString()} matching channels</span>
            <button type="button" onClick={toggleVisible}>{allVisibleSelected ? "Clear visible selection" : "Select visible"}</button>
          </div>

          <div className="iptv-channel-list">
            {visibleChannels.map((channel) => (
              <label className="iptv-channel-row" key={channel.id}>
                <input type="checkbox" checked={selected.has(channel.id)} onChange={() => toggleChannel(channel.id)} />
                <span className="iptv-channel-logo">
                  {channel.logo ? <img src={channel.logo} alt="" loading="lazy" onError={(event) => { event.currentTarget.style.display = "none"; }} /> : <Tv size={18} />}
                </span>
                <span className="iptv-channel-copy"><strong>{channel.name}</strong><small>{channel.group}</small></span>
                {channel.tvgId && <small className="iptv-channel-id">{channel.tvgId}</small>}
              </label>
            ))}
            {!visibleChannels.length && <p className="iptv-empty-state">No channels match those filters.</p>}
          </div>
          {filteredChannels.length > 80 && (
            <button type="button" className="iptv-expand-button" onClick={() => setShowAll((value) => !value)}>
              {showAll ? "Show fewer channels" : "Show all " + filteredChannels.length.toLocaleString() + " channels"}
            </button>
          )}
        </section>
      )}

      <section className="iptv-imported-panel" aria-labelledby="iptv-imported-title">
        <div className="iptv-section-heading">
          <div><span className="iptv-import-eyebrow">THIS BROWSER</span><h2 id="iptv-imported-title">Imported channels</h2>
            <p>{imported.length.toLocaleString()} channels saved on this device</p></div>
          <div className="iptv-imported-actions">
            <button type="button" onClick={exportImported} disabled={!imported.length}><Download size={16} /> Export M3U</button>
            <button type="button" onClick={clearImported} disabled={!imported.length}><Trash2 size={16} /> Clear</button>
          </div>
        </div>
        {imported.length ? (
          <div className="iptv-imported-list">
            {imported.slice(0, 30).map((channel) => (
              <div className="iptv-imported-row" key={channel.id}>
                <span><strong>{channel.name}</strong><small>{channel.group} · {channel.source}</small></span>
                <button type="button" aria-label={"Remove " + channel.name} onClick={() => removeImported(channel.id)}><Trash2 size={15} /></button>
              </div>
            ))}
            {imported.length > 30 && <p className="iptv-source-help">Showing 30 of {imported.length.toLocaleString()} imported channels.</p>}
          </div>
        ) : <div className="iptv-empty-state">No channels imported yet. Load a playlist above and select channels to add them here.</div>}
      </section>
    </main>
  );
}
