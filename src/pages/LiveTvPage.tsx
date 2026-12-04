import { useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowRight, BookmarkPlus, CheckCircle2, ChevronRight,
  CircleAlert, Compass, Globe2, LayoutGrid, LoaderCircle, RadioTower,
  Search, ShieldAlert, Tv2, Video,
  type LucideIcon,
} from "lucide-react";
import lineupAssetUrl from "../../apps/live-tv/lineup-200.json?url";
import { channelKey, liveTvApi, type LiveTvChannel, type LiveTvHealth, type LiveTvRegion } from "../lib/liveTvApi";
import "../styles-livetv.css";

type LineupChannel = {
  regionCode: string;
  channelId: string;
  name: string;
  primaryCategory: string;
  classification?: "PASS" | "PORT" | "BLOCKED" | "RESERVE";
  status?: "PASS" | "PORT" | "BLOCKED" | "RESERVE";
  diagnosticStatus?: string;
  mediaKind?: "audio" | "video" | "unknown";
  playerVerified?: boolean;
  rightsReviewed?: boolean;
  note?: string;
  officialSource?: string;
  provider?: string;
  priority?: number;
};

type LineupData = {
  target?: number;
  categories: Record<string, number>;
  categoryCounts?: Record<string, number>;
  categoryRemaining?: Record<string, number>;
  progress: {
    diagnosticVideoPass?: number;
    remainingToTarget?: number;
    playerVerified?: number;
    portQueue?: number;
    reservedVideoHttp200?: number;
    lastFullScan: string;
    workflowRun?: number;
    checkedEnabledCatalogueEntries?: number;
    videoHttp200IncludingReserves?: number;
  };
  verifiedDiagnosticPass: LineupChannel[];
  portQueue?: LineupChannel[];
  reserves?: LineupChannel[];
};

type LoadState = {
  health: LiveTvHealth;
  regions: LiveTvRegion[];
  channels: LiveTvChannel[];
  lineup: LineupData;
  adapters: number;
};

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  News: Activity,
  Sports: Compass,
  "General entertainment": Tv2,
  Movies: Video,
  Series: LayoutGrid,
  Kids: BookmarkPlus,
  Documentaries: Globe2,
  "Culture & education": Compass,
  Music: RadioTower,
  "Local & regional": Globe2,
  "Public affairs": Activity,
  Religion: ShieldAlert,
  "Lifestyle & factual": LayoutGrid,
};



function formatDiagnostic(value?: string): string {
  if (!value) return "Diagnostic pending";
  return value
    .replace(/^http_200_manifest$/, "Video manifest · HTTP 200")
    .replace(/^http_200_non_manifest$/, "Video stream · HTTP 200")
    .replaceAll("_", " ");
}

function channelTitle(channel: LineupChannel, catalogue: LiveTvChannel[]): string {
  const match = catalogue.find((item) => channelKey(item.regionCode, item.id) === channelKey(channel.regionCode, channel.channelId));
  return match?.name ?? channel.name;
}

function ChannelCard({
  item,
  channels,
  fallbackClassification,
}: {
  item: LineupChannel;
  channels: LiveTvChannel[];
  fallbackClassification: "PASS" | "PORT" | "BLOCKED" | "RESERVE";
}) {
  const match = channels.find((channel) => channelKey(channel.regionCode, channel.id) === channelKey(item.regionCode, item.channelId));
  const classification = item.classification ?? item.status ?? fallbackClassification;
  const isPass = classification === "PASS";
  const statusClass = classification.toLowerCase();
  return (
    <article className="ltv-channel-card">
      <div className="ltv-channel-card__top">
        <span className={`ltv-channel-mark is-${statusClass}`}>
          {isPass ? <CheckCircle2 size={14} /> : classification === "BLOCKED" ? <ShieldAlert size={14} /> : <Activity size={14} />}
        </span>
        <span className={`ltv-status-pill is-${statusClass}`}>{classification}</span>
      </div>
      <div className="ltv-channel-card__copy">
        <h3>{channelTitle(item, channels)}</h3>
        <p>{match?.region ?? item.regionCode.toUpperCase()} <span>·</span> {item.primaryCategory}</p>
      </div>
      <div className="ltv-channel-card__foot">
        <span>{isPass ? formatDiagnostic(item.diagnosticStatus) : classification === "PORT" ? `Priority ${item.priority ?? "—"}` : classification === "BLOCKED" ? "Access / source review" : "Reserve for review"}</span>
        <span>{item.playerVerified ? "Player verified" : "Player test pending"}</span>
      </div>
      {!isPass && item.note && <p className="ltv-channel-card__note">{item.note}</p>}
    </article>
  );
}

function LoadingView() {
  return (
    <div className="ltv-state">
      <LoaderCircle size={25} className="ltv-spin" />
      <strong>Loading Live TV</strong>
      <span>Connecting to the Kairo channel service…</span>
    </div>
  );
}

function ErrorView({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="ltv-state ltv-state--error" role="alert">
      <CircleAlert size={25} />
      <strong>Live TV is temporarily unavailable</strong>
      <span>{message}</span>
      <button type="button" onClick={onRetry}>Retry connection</button>
    </div>
  );
}

export default function LiveTvPage() {
  const [data, setData] = useState<LoadState | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [region, setRegion] = useState("all");

  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");

    async function load() {
      try {
        const [health, regions, channels, adapters, lineupResponse] = await Promise.all([
          liveTvApi.health(controller.signal),
          liveTvApi.regions(controller.signal),
          liveTvApi.channels(controller.signal),
          liveTvApi.adapters(controller.signal),
          fetch(lineupAssetUrl, { signal: controller.signal, headers: { Accept: "application/json" } }),
        ]);
        if (!lineupResponse.ok) throw new Error("The curated channel lineup could not be loaded.");
        const lineup = (await lineupResponse.json()) as LineupData;
        if (!controller.signal.aborted) setData({ health, regions, channels, adapters: adapters.supported.length, lineup });
      } catch (reason) {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : "Could not load Live TV.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [reload]);

  const categoryNames = useMemo(() => data ? Object.keys(data.lineup.categories) : [], [data]);

  const selectedChannels = useMemo(() => {
    if (!data) return [];
    const source = data.lineup.verifiedDiagnosticPass;
    const search = query.trim().toLocaleLowerCase();
    return source.filter((item) => {
      const name = channelTitle(item, data.channels).toLocaleLowerCase();
      const regionName = data.channels.find((channel) => channelKey(channel.regionCode, channel.id) === channelKey(item.regionCode, item.channelId))?.region ?? item.regionCode;
      const matchesSearch = !search || name.includes(search) || regionName.toLocaleLowerCase().includes(search);
      const matchesCategory = !category || item.primaryCategory === category;
      const matchesRegion = region === "all" || item.regionCode === region;
      return matchesSearch && matchesCategory && matchesRegion;
    });
  }, [data, query, category, region]);

  const queuedChannels = useMemo(() => {
    if (!data) return [];
    const search = query.trim().toLocaleLowerCase();
    return (data.lineup.portQueue ?? []).filter((item) => {
      const name = channelTitle(item, data.channels).toLocaleLowerCase();
      const regionName = data.channels.find((channel) => channelKey(channel.regionCode, channel.id) === channelKey(item.regionCode, item.channelId))?.region ?? item.regionCode;
      return (!category || item.primaryCategory === category)
        && (region === "all" || item.regionCode === region)
        && (!search || name.includes(search) || regionName.toLocaleLowerCase().includes(search));
    });
  }, [data, category, query, region]);

  const reserveChannels = useMemo(() => {
    if (!data) return [];
    const search = query.trim().toLocaleLowerCase();
    return (data.lineup.reserves ?? []).filter((item) => {
      const name = channelTitle(item, data.channels).toLocaleLowerCase();
      const regionName = data.channels.find((channel) => channelKey(channel.regionCode, channel.id) === channelKey(item.regionCode, item.channelId))?.region ?? item.regionCode;
      return (!category || item.primaryCategory === category)
        && (region === "all" || item.regionCode === region)
        && (!search || name.includes(search) || regionName.toLocaleLowerCase().includes(search));
    });
  }, [data, category, query, region]);

  if (loading && !data) return <main className="ltv-page"><LoadingView /></main>;
  if (error && !data) return <main className="ltv-page"><ErrorView message={error} onRetry={() => setReload((value) => value + 1)} /></main>;
  if (!data) return null;

  const { lineup, health } = data;
  const lineupTarget = Object.values(lineup.categories).reduce((sum, value) => sum + value, 0);
  const passCount = lineup.verifiedDiagnosticPass.length;
  const playerVerifiedCount = lineup.verifiedDiagnosticPass.filter((item) => item.playerVerified).length;
  const remainingToTarget = Math.max(0, lineupTarget - passCount);
  const percent = lineupTarget > 0 ? Math.min(100, Math.round((passCount / lineupTarget) * 100)) : 0;

  return (
    <main className="ltv-page">
      <section className="ltv-hero">
        <div className="ltv-hero__eyebrow"><span /> KAIRO ORIGINALS <span className="ltv-hero__eyebrow-divider">/</span> LIVE TELEVISION</div>
        <div className="ltv-hero__content">
          <div>
            <p className="ltv-kicker">YOUR CHANNEL LINEUP</p>
            <h1>Television, <em>curated.</em></h1>
            <p className="ltv-hero__description">A growing collection of live television from around the world, organised around the channels worth watching.</p>
            <a className="ltv-primary-link" href="#ltv-channels">Explore channels <ArrowRight size={17} /></a>
          </div>
          <div className="ltv-hero__visual" aria-hidden="true">
            <div className="ltv-hero-screen"><Tv2 size={64} strokeWidth={1.1} /><span>LIVE</span></div>
            <div className="ltv-hero-orbit ltv-hero-orbit--one" />
            <div className="ltv-hero-orbit ltv-hero-orbit--two" />
          </div>
        </div>
      </section>

      <section className="ltv-stat-row" aria-label="Live TV progress">
        <div><strong>{passCount}<small> / {lineupTarget}</small></strong><span>TV channels passing diagnostics</span></div>
        <div><strong>{categoryNames.length}</strong><span>Primary categories</span></div>
        <div><strong>{playerVerifiedCount}</strong><span>Player verified</span></div>
        <div><strong>{data.adapters}</strong><span>Resolver adapters</span></div>
      </section>

      <section className="ltv-progress-panel">
        <div className="ltv-progress-heading">
          <div><span>LINEUP PROGRESS</span><strong>{percent}% <small>of target</small></strong></div>
          <span>{remainingToTarget} more channel passes needed</span>
        </div>
        <div className="ltv-progress-track"><span style={{ width: percent + "%" }} /></div>
        <div className="ltv-progress-meta">
          <span>Latest full scan: {new Date(lineup.progress.lastFullScan).toLocaleString()}</span>
          <a href={`https://github.com/UnpainLlama/kairo/actions/runs/${lineup.progress.workflowRun}`} target="_blank" rel="noreferrer">Diagnostic evidence <ChevronRight size={14} /></a>
        </div>
      </section>

      <section className="ltv-section" id="ltv-categories">
        <div className="ltv-section-heading">
          <div><p className="ltv-kicker">{categoryNames.length} WAYS TO WATCH</p><h2>Explore by category</h2></div>
          <span>{categoryNames.length} categories · {lineupTarget} channel target</span>
        </div>
        <div className="ltv-category-grid">
          {categoryNames.map((name) => {
            const Icon = CATEGORY_ICONS[name] ?? Tv2;
            const target = lineup.categories[name] ?? 0;
            const current = lineup.verifiedDiagnosticPass.filter((item) => item.primaryCategory === name).length;
            const remaining = Math.max(0, target - current);
            return (
              <button
                className={`ltv-category-card ${category === name ? "is-active" : ""}`}
                type="button"
                key={name}
                onClick={() => { setCategory(category === name ? "" : name); document.getElementById("ltv-channels")?.scrollIntoView({ behavior: "smooth" }); }}
              >
                <span className="ltv-category-icon"><Icon size={18} /></span>
                <strong>{name}</strong>
                <span className="ltv-category-count"><b>{current}</b> / {target} selected</span>
                <span className="ltv-category-track"><i style={{ width: target ? Math.min(100, current / target * 100) + "%" : "0%" }} /></span>
                <small>{remaining ? `${remaining} places to fill` : "Target reached"}</small>
              </button>
            );
          })}
        </div>
      </section>

      <section className="ltv-section" id="ltv-channels">
        <div className="ltv-section-heading">
          <div><p className="ltv-kicker">THE LINEUP</p><h2>Channels worth discovering</h2></div>
          <span>{selectedChannels.length} matching channels</span>
        </div>
        <div className="ltv-toolbar">
          <label className="ltv-search"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search channels or countries" /></label>
          <select aria-label="Filter by category" value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">All categories</option>
            {categoryNames.map((name) => <option key={name}>{name}</option>)}
          </select>
          <select aria-label="Filter by country" value={region} onChange={(event) => setRegion(event.target.value)}>
            <option value="all">All countries</option>
            {data.regions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </div>
        {selectedChannels.length ? (
          <div className="ltv-channel-grid">
            {selectedChannels.map((item) => <ChannelCard key={channelKey(item.regionCode, item.channelId)} item={item} channels={data.channels} fallbackClassification="PASS" />)}
          </div>
        ) : <div className="ltv-empty">No channels match these filters.</div>}
      </section>

      <section className="ltv-section ltv-development-section">
        <div className="ltv-section-heading">
          <div><p className="ltv-kicker">IN DEVELOPMENT</p><h2>Coming into the lineup</h2></div>
          <span>{queuedChannels.length} candidates in this view</span>
        </div>
        <div className="ltv-channel-grid">
          {queuedChannels.map((item) => <ChannelCard key={channelKey(item.regionCode, item.channelId)} item={item} channels={data.channels} fallbackClassification="PORT" />)}
        </div>
      </section>

      <section className="ltv-section ltv-reserve-section">
        <div className="ltv-section-heading">
          <div><p className="ltv-kicker">HELD FOR REVIEW</p><h2>Unassigned reserves</h2></div>
          <span>{reserveChannels.length} candidates in this view</span>
        </div>
        {reserveChannels.length ? (
          <div className="ltv-channel-grid">
            {reserveChannels.map((item) => <ChannelCard key={channelKey(item.regionCode, item.channelId)} item={item} channels={data.channels} fallbackClassification="RESERVE" />)}
          </div>
        ) : <div className="ltv-empty">No reserve channels match these filters.</div>}
      </section>

      <footer className="ltv-footer">
        <span><RadioTower size={16} /> KAIRO LIVE TV</span>
        <span>{health.televisionEnabled} enabled catalogue entries · {health.regions} regions · Radio excluded</span>
      </footer>
    </main>
  );
}
