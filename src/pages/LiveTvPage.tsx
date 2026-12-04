import { useEffect, useMemo, useState } from "react";
import {
  Activity, ArrowRight, Bookmark, CalendarDays, CheckCircle2, ChevronRight,
  CircleHelp, Compass, Globe2, Grid2X2, Heart, Home, Info, LoaderCircle,
  Monitor, RadioTower, Search, Settings, ShieldCheck, Star, Tv2, X,
  type LucideIcon,
} from "lucide-react";
import lineupAssetUrl from "../../apps/live-tv/lineup-200.json?url";
import { channelKey, liveTvApi, type LiveTvChannel, type LiveTvHealth, type LiveTvRegion } from "../lib/liveTvApi";
import "../styles-livetv.css";

type ChannelStatus = "PASS" | "PORT" | "BLOCKED" | "RESERVE";
type LineupChannel = {
  regionCode: string;
  channelId: string;
  name: string;
  primaryCategory: string;
  classification?: ChannelStatus;
  status?: ChannelStatus;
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
type View = "home" | "channels" | "guide" | "categories" | "favourites" | "settings";
type TvSettings = {
  startPage: "home" | "channels";
  defaultRegion: string;
  channelOrder: "featured" | "az";
  showDevelopment: boolean;
  showReserves: boolean;
  compactCards: boolean;
  reduceMotion: boolean;
};

const SETTINGS_KEY = "kairo.live-tv.settings.v1";
const FAVOURITES_KEY = "kairo.live-tv.favourites.v1";
const DEFAULT_SETTINGS: TvSettings = {
  startPage: "home",
  defaultRegion: "all",
  channelOrder: "featured",
  showDevelopment: false,
  showReserves: false,
  compactCards: false,
  reduceMotion: false,
};

const NAV_ITEMS: { id: View; label: string; Icon: LucideIcon }[] = [
  { id: "home", label: "Home", Icon: Home },
  { id: "channels", label: "Channels", Icon: Tv2 },
  { id: "guide", label: "TV Guide", Icon: CalendarDays },
  { id: "categories", label: "Categories", Icon: Grid2X2 },
  { id: "favourites", label: "Favourites", Icon: Star },
  { id: "settings", label: "Settings", Icon: Settings },
];

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  News: Activity,
  Sports: Compass,
  "General entertainment": Tv2,
  Movies: Tv2,
  Series: Grid2X2,
  Kids: Heart,
  Documentaries: Globe2,
  "Culture & education": Compass,
  Music: RadioTower,
  "Local & regional": Globe2,
  "Public affairs": Activity,
  Religion: ShieldCheck,
  "Lifestyle & factual": Grid2X2,
};

function readSettings(): TvSettings {
  if (typeof window === "undefined") return DEFAULT_SETTINGS;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(SETTINGS_KEY) ?? "null") as Partial<TvSettings> | null;
    if (!parsed || typeof parsed !== "object") return DEFAULT_SETTINGS;
    return {
      startPage: parsed.startPage === "channels" ? "channels" : "home",
      defaultRegion: typeof parsed.defaultRegion === "string" ? parsed.defaultRegion : "all",
      channelOrder: parsed.channelOrder === "az" ? "az" : "featured",
      showDevelopment: parsed.showDevelopment === true,
      showReserves: parsed.showReserves === true,
      compactCards: parsed.compactCards === true,
      reduceMotion: parsed.reduceMotion === true,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function readFavourites(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(FAVOURITES_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

function channelTitle(item: LineupChannel, catalogue: LiveTvChannel[]): string {
  const match = catalogue.find((channel) => channelKey(channel.regionCode, channel.id) === channelKey(item.regionCode, item.channelId));
  return match?.name ?? item.name;
}

function channelRegion(item: LineupChannel, catalogue: LiveTvChannel[]): string {
  const match = catalogue.find((channel) => channelKey(channel.regionCode, channel.id) === channelKey(item.regionCode, item.channelId));
  return match?.region ?? item.regionCode.toUpperCase();
}

function channelStatus(item: LineupChannel): ChannelStatus {
  return item.classification ?? item.status ?? "PASS";
}

function statusLabel(status: ChannelStatus): string {
  if (status === "PASS") return "Source checked";
  if (status === "PORT") return "In development";
  if (status === "BLOCKED") return "Unavailable";
  return "Reserve";
}

function ChannelCard({
  item,
  catalogue,
  favourite,
  compact,
  onOpen,
  onToggleFavourite,
}: {
  item: LineupChannel;
  catalogue: LiveTvChannel[];
  favourite: boolean;
  compact: boolean;
  onOpen: () => void;
  onToggleFavourite: () => void;
}) {
  const status = channelStatus(item);
  const title = channelTitle(item, catalogue);
  return (
    <article className={"ltv-channel-card" + (compact ? " is-compact" : "")}>
      <button className="ltv-channel-card__open" type="button" onClick={onOpen} aria-label={"Open details for " + title}>
        <span className="ltv-channel-card__logo"><RadioTower size={22} strokeWidth={1.7} /></span>
        <span className="ltv-channel-card__copy">
          <strong>{title}</strong>
          <small>{channelRegion(item, catalogue)} <i>·</i> {item.primaryCategory}</small>
          <span className={"ltv-channel-state is-" + status.toLowerCase()}>{statusLabel(status)}</span>
        </span>
        <ChevronRight className="ltv-channel-card__arrow" size={17} />
      </button>
      <button
        className={"ltv-channel-card__favourite" + (favourite ? " is-active" : "")}
        type="button"
        aria-label={favourite ? "Remove " + title + " from favourites" : "Add " + title + " to favourites"}
        aria-pressed={favourite}
        onClick={onToggleFavourite}
      >
        <Star size={16} fill={favourite ? "currentColor" : "none"} />
      </button>
    </article>
  );
}

function ToggleRow({
  title,
  description,
  checked,
  onChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="ltv-setting-row">
      <span className="ltv-setting-copy"><strong>{title}</strong><small>{description}</small></span>
      <button className={"ltv-switch" + (checked ? " is-on" : "")} type="button" role="switch" aria-checked={checked} aria-label={title} onClick={() => onChange(!checked)}>
        <span />
      </button>
    </div>
  );
}

function LoadingView() {
  return (
    <div className="ltv-state">
      <LoaderCircle size={27} className="ltv-spin" />
      <strong>Connecting to Kairo TV</strong>
      <span>Loading channels and regions…</span>
    </div>
  );
}

function ErrorView({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="ltv-state ltv-state--error" role="alert">
      <CircleHelp size={27} />
      <strong>Kairo TV could not connect</strong>
      <span>{message}</span>
      <button type="button" onClick={onRetry}>Try again</button>
    </div>
  );
}

export default function LiveTvPage() {
  const [data, setData] = useState<LoadState | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  const [settings, setSettings] = useState<TvSettings>(() => readSettings());
  const [activeView, setActiveView] = useState<View>(() => readSettings().startPage);
  const [favourites, setFavourites] = useState<string[]>(() => readFavourites());
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [region, setRegion] = useState(() => readSettings().defaultRegion);
  const [selectedChannel, setSelectedChannel] = useState<LineupChannel | null>(null);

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
        if (!lineupResponse.ok) throw new Error("The channel lineup could not be loaded.");
        const lineup = (await lineupResponse.json()) as LineupData;
        if (!controller.signal.aborted) setData({ health, regions, channels, adapters: adapters.supported.length, lineup });
      } catch (reason) {
        if (controller.signal.aborted) return;
        setError(reason instanceof Error ? reason.message : "Could not load Kairo TV.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [reload]);

  useEffect(() => {
    try { window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* Local preferences are optional. */ }
  }, [settings]);

  useEffect(() => {
    try { window.localStorage.setItem(FAVOURITES_KEY, JSON.stringify(favourites)); } catch { /* Favourites remain available for this session. */ }
  }, [favourites]);

  useEffect(() => {
    if (!selectedChannel) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSelectedChannel(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedChannel]);

  const categoryNames = useMemo(() => data ? Object.keys(data.lineup.categories) : [], [data]);
  const allLineupItems = useMemo(() => {
    if (!data) return [];
    const items = [
      ...data.lineup.verifiedDiagnosticPass,
      ...(data.lineup.portQueue ?? []),
      ...(data.lineup.reserves ?? []),
    ];
    const seen = new Set<string>();
    return items.filter((item) => {
      const key = channelKey(item.regionCode, item.channelId);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [data]);

  const browseItems = useMemo(() => {
    if (!data) return [];
    const items = [
      ...data.lineup.verifiedDiagnosticPass,
      ...(settings.showDevelopment ? data.lineup.portQueue ?? [] : []),
      ...(settings.showReserves ? data.lineup.reserves ?? [] : []),
    ];
    const seen = new Set<string>();
    const unique = items.filter((item) => {
      const key = channelKey(item.regionCode, item.channelId);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (settings.channelOrder === "az") {
      unique.sort((a, b) => channelTitle(a, data.channels).localeCompare(channelTitle(b, data.channels)));
    }
    return unique;
  }, [data, settings.channelOrder, settings.showDevelopment, settings.showReserves]);

  const filteredItems = useMemo(() => {
    if (!data) return [];
    const search = query.trim().toLocaleLowerCase();
    return browseItems.filter((item) => {
      const name = channelTitle(item, data.channels).toLocaleLowerCase();
      const regionName = channelRegion(item, data.channels).toLocaleLowerCase();
      const matchesSearch = !search || name.includes(search) || regionName.includes(search) || item.primaryCategory.toLocaleLowerCase().includes(search);
      const matchesCategory = !category || item.primaryCategory === category;
      const matchesRegion = region === "all" || item.regionCode === region;
      return matchesSearch && matchesCategory && matchesRegion;
    });
  }, [browseItems, category, data, query, region]);

  const favouriteItems = useMemo(() => {
    if (!data) return [];
    return allLineupItems.filter((item) => favourites.includes(channelKey(item.regionCode, item.channelId)));
  }, [allLineupItems, data, favourites]);

  const featuredItems = useMemo(() => {
    if (!data) return [];
    const source = [...data.lineup.verifiedDiagnosticPass];
    return settings.channelOrder === "az"
      ? source.sort((a, b) => channelTitle(a, data.channels).localeCompare(channelTitle(b, data.channels))).slice(0, 8)
      : source.slice(0, 8);
  }, [data, settings.channelOrder]);

  const updateSetting = <K extends keyof TvSettings>(key: K, value: TvSettings[K]) => {
    setSettings((current) => ({ ...current, [key]: value }));
  };

  const toggleFavourite = (item: LineupChannel) => {
    const key = channelKey(item.regionCode, item.channelId);
    setFavourites((current) => current.includes(key) ? current.filter((entry) => entry !== key) : [...current, key]);
  };

  const openChannels = (nextCategory = "") => {
    setCategory(nextCategory);
    setQuery("");
    setActiveView("channels");
  };

  if (loading && !data) return <main className="ltv-page"><LoadingView /></main>;
  if (error && !data) return <main className="ltv-page"><ErrorView message={error} onRetry={() => setReload((value) => value + 1)} /></main>;
  if (!data) return null;

  const { lineup, health } = data;
  const target = Object.values(lineup.categories).reduce((sum, value) => sum + value, 0);
  const passCount = lineup.verifiedDiagnosticPass.length;
  const categoryCount = categoryNames.length;
  const playerVerifiedCount = lineup.verifiedDiagnosticPass.filter((item) => item.playerVerified).length;
  const selectedTitle = selectedChannel ? channelTitle(selectedChannel, data.channels) : "";
  const selectedStatus = selectedChannel ? channelStatus(selectedChannel) : "PASS";
  const pageTitle = NAV_ITEMS.find((item) => item.id === activeView)?.label ?? "Home";

  return (
    <main className={"ltv-page" + (settings.reduceMotion ? " reduce-motion" : "")}>
      <header className="ltv-appbar">
        <button className="ltv-brand" type="button" onClick={() => setActiveView("home")} aria-label="Kairo TV home">
          <span className="ltv-brand__mark"><RadioTower size={21} /></span>
          <span><strong>KAIRO</strong><small>LIVE TELEVISION</small></span>
        </button>
        <nav className="ltv-primary-nav" aria-label="Kairo TV navigation">
          {NAV_ITEMS.map(({ id, label, Icon }) => (
            <button key={id} type="button" className={"ltv-nav-item" + (activeView === id ? " is-active" : "")} aria-current={activeView === id ? "page" : undefined} onClick={() => setActiveView(id)}>
              <Icon size={16} strokeWidth={1.8} /><span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="ltv-appbar-actions">
          <button className="ltv-icon-button" type="button" aria-label="Search channels" onClick={() => { setActiveView("channels"); document.getElementById("ltv-channel-search")?.focus(); }}>
            <Search size={18} />
          </button>
          <button className="ltv-icon-button" type="button" aria-label="Open settings" onClick={() => setActiveView("settings")}>
            <Settings size={18} />
          </button>
        </div>
      </header>

      <div className="ltv-view-heading">
        <span>KAIRO TV</span><i>/</i><strong>{pageTitle}</strong>
        <div className="ltv-view-heading__right"><span className="ltv-connection-dot" /> Channel service connected</div>
      </div>

      {activeView === "home" && (
        <>
          <section className="ltv-home-hero">
            <div className="ltv-home-hero__copy">
              <span className="ltv-eyebrow"><i /> YOUR ENTERTAINMENT, CONNECTED</span>
              <h1>Everywhere has<br /><em>a channel.</em></h1>
              <p>Discover television from around the world. Browse by category, explore regional channels, and keep the ones you love close.</p>
              <div className="ltv-home-hero__actions">
                <button type="button" className="ltv-primary-button" onClick={() => openChannels()}><Tv2 size={17} /> Browse channels <ArrowRight size={16} /></button>
                <button type="button" className="ltv-secondary-button" onClick={() => setActiveView("categories")}>Explore categories</button>
              </div>
              <div className="ltv-home-hero__metrics">
                <span><strong>{passCount}</strong> sources checked</span>
                <span><strong>{data.regions.length}</strong> regions</span>
                <span><strong>{categoryCount}</strong> categories</span>
              </div>
            </div>
            <div className="ltv-home-hero__art" aria-hidden="true">
              <div className="ltv-hero-orbit ltv-hero-orbit--one" />
              <div className="ltv-hero-orbit ltv-hero-orbit--two" />
              <div className="ltv-hero-screen"><RadioTower size={68} strokeWidth={1.1} /><span>KAIRO TV</span></div>
              <div className="ltv-hero-float ltv-hero-float--top"><span /> GLOBAL CHANNELS</div>
              <div className="ltv-hero-float ltv-hero-float--bottom"><Tv2 size={15} /> ONE PLACE TO DISCOVER</div>
            </div>
            <div className="ltv-player-note"><span className="ltv-player-note__dot" /> PLAYER INTEGRATION COMING LATER</div>
          </section>

          <section className="ltv-home-stats" aria-label="Kairo TV library">
            <div><span className="ltv-stat-icon"><Tv2 size={17} /></span><span><strong>{health.televisionEnabled}</strong><small>Enabled TV catalogue entries</small></span></div>
            <div><span className="ltv-stat-icon"><Globe2 size={17} /></span><span><strong>{data.regions.length}</strong><small>Regions to explore</small></span></div>
            <div><span className="ltv-stat-icon"><Grid2X2 size={17} /></span><span><strong>{categoryCount}</strong><small>Channel categories</small></span></div>
            <div><span className="ltv-stat-icon"><Star size={17} /></span><span><strong>{favourites.length}</strong><small>Your favourites</small></span></div>
          </section>

          <section className="ltv-section">
            <div className="ltv-section-heading">
              <div><span className="ltv-eyebrow">FIND YOUR NEXT CHANNEL</span><h2>Explore categories</h2></div>
              <button type="button" className="ltv-text-button" onClick={() => setActiveView("categories")}>View all <ChevronRight size={16} /></button>
            </div>
            <div className="ltv-category-tiles">
              {categoryNames.slice(0, 6).map((name) => {
                const Icon = CATEGORY_ICONS[name] ?? Tv2;
                const count = lineup.verifiedDiagnosticPass.filter((item) => item.primaryCategory === name).length;
                return (
                  <button type="button" className="ltv-category-tile" key={name} onClick={() => openChannels(name)}>
                    <span className="ltv-category-tile__icon"><Icon size={20} /></span>
                    <span><strong>{name}</strong><small>{count} checked channels</small></span>
                    <ChevronRight size={17} />
                  </button>
                );
              })}
            </div>
          </section>

          <section className="ltv-section">
            <div className="ltv-section-heading">
              <div><span className="ltv-eyebrow">CURATED FOR DISCOVERY</span><h2>Featured channels</h2></div>
              <button type="button" className="ltv-text-button" onClick={() => openChannels()}>All channels <ChevronRight size={16} /></button>
            </div>
            <div className="ltv-channel-grid">
              {featuredItems.slice(0, 6).map((item) => (
                <ChannelCard key={channelKey(item.regionCode, item.channelId)} item={item} catalogue={data.channels} favourite={favourites.includes(channelKey(item.regionCode, item.channelId))} compact={settings.compactCards} onOpen={() => setSelectedChannel(item)} onToggleFavourite={() => toggleFavourite(item)} />
              ))}
            </div>
          </section>

          {favouriteItems.length > 0 && (
            <section className="ltv-section">
              <div className="ltv-section-heading">
                <div><span className="ltv-eyebrow">YOUR SHORTLIST</span><h2>Favourites</h2></div>
                <button type="button" className="ltv-text-button" onClick={() => setActiveView("favourites")}>Manage favourites <ChevronRight size={16} /></button>
              </div>
              <div className="ltv-channel-grid">
                {favouriteItems.slice(0, 4).map((item) => (
                  <ChannelCard key={channelKey(item.regionCode, item.channelId)} item={item} catalogue={data.channels} favourite compact={settings.compactCards} onOpen={() => setSelectedChannel(item)} onToggleFavourite={() => toggleFavourite(item)} />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {activeView === "channels" && (
        <section className="ltv-section ltv-page-section">
          <div className="ltv-section-heading">
            <div><span className="ltv-eyebrow">THE KAIRO CHANNEL LIBRARY</span><h1>All channels</h1><p>Explore verified channel sources. Playback will be added separately.</p></div>
            <span className="ltv-result-count">{filteredItems.length} channels</span>
          </div>
          <div className="ltv-toolbar">
            <label className="ltv-search"><Search size={17} /><input id="ltv-channel-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search channels, categories or regions" /></label>
            <select aria-label="Filter by category" value={category} onChange={(event) => setCategory(event.target.value)}>
              <option value="">All categories</option>
              {categoryNames.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
            <select aria-label="Filter by region" value={region} onChange={(event) => setRegion(event.target.value)}>
              <option value="all">All regions</option>
              {data.regions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </div>
          {filteredItems.length > 0 ? (
            <div className="ltv-channel-grid">
              {filteredItems.map((item) => (
                <ChannelCard key={channelKey(item.regionCode, item.channelId)} item={item} catalogue={data.channels} favourite={favourites.includes(channelKey(item.regionCode, item.channelId))} compact={settings.compactCards} onOpen={() => setSelectedChannel(item)} onToggleFavourite={() => toggleFavourite(item)} />
              ))}
            </div>
          ) : <div className="ltv-empty"><Search size={22} /><strong>No channels found</strong><span>Change your search or clear one of the filters.</span><button type="button" onClick={() => { setQuery(""); setCategory(""); setRegion("all"); }}>Clear filters</button></div>}
          <p className="ltv-library-note">The library currently shows channel sources assigned to the curated lineup. Unverified catalogue entries are not presented as ready channels.</p>
        </section>
      )}

      {activeView === "categories" && (
        <section className="ltv-section ltv-page-section">
          <div className="ltv-section-heading"><div><span className="ltv-eyebrow">BROWSE YOUR WAY</span><h1>Categories</h1><p>Choose a collection to see its available channels.</p></div><span className="ltv-result-count">{categoryCount} categories</span></div>
          <div className="ltv-category-grid">
            {categoryNames.map((name) => {
              const Icon = CATEGORY_ICONS[name] ?? Tv2;
              const total = lineup.categories[name] ?? 0;
              const available = lineup.verifiedDiagnosticPass.filter((item) => item.primaryCategory === name).length;
              const progress = total > 0 ? Math.min(100, Math.round(available / total * 100)) : 0;
              return (
                <button type="button" className="ltv-category-card" key={name} onClick={() => openChannels(name)}>
                  <span className="ltv-category-card__top"><span className="ltv-category-card__icon"><Icon size={21} /></span><ChevronRight size={18} /></span>
                  <strong>{name}</strong>
                  <small>{available} checked of {total} target</small>
                  <span className="ltv-category-progress"><i style={{ width: progress + "%" }} /></span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {activeView === "favourites" && (
        <section className="ltv-section ltv-page-section">
          <div className="ltv-section-heading"><div><span className="ltv-eyebrow">YOUR PERSONAL CHANNEL LIST</span><h1>Favourites</h1><p>Keep your regular channels together on this device.</p></div><span className="ltv-result-count">{favouriteItems.length} saved</span></div>
          {favouriteItems.length > 0 ? (
            <div className="ltv-channel-grid">
              {favouriteItems.map((item) => (
                <ChannelCard key={channelKey(item.regionCode, item.channelId)} item={item} catalogue={data.channels} favourite compact={settings.compactCards} onOpen={() => setSelectedChannel(item)} onToggleFavourite={() => toggleFavourite(item)} />
              ))}
            </div>
          ) : (
            <div className="ltv-empty"><Star size={25} /><strong>No favourites yet</strong><span>Use the star on a channel card to add it to this list.</span><button type="button" onClick={() => setActiveView("channels")}>Browse channels</button></div>
          )}
        </section>
      )}

      {activeView === "guide" && (
        <section className="ltv-section ltv-page-section">
          <div className="ltv-section-heading"><div><span className="ltv-eyebrow">PROGRAMME DISCOVERY</span><h1>TV Guide</h1><p>A familiar guide layout, ready for channel schedule data.</p></div></div>
          <div className="ltv-guide-banner"><CalendarDays size={26} /><div><strong>Programme schedules are not connected yet</strong><p>The current channel catalogue confirms source availability, but it does not include reliable EPG listings. No programme times or titles are being shown until guide data is available.</p></div></div>
          <div className="ltv-guide-list">
            {lineup.verifiedDiagnosticPass.slice(0, 12).map((item) => (
              <button type="button" key={channelKey(item.regionCode, item.channelId)} onClick={() => setSelectedChannel(item)}>
                <span className="ltv-guide-channel"><RadioTower size={17} /><strong>{channelTitle(item, data.channels)}</strong><small>{item.primaryCategory}</small></span>
                <span className="ltv-guide-unavailable">Schedule not available</span>
                <ChevronRight size={16} />
              </button>
            ))}
          </div>
        </section>
      )}

      {activeView === "settings" && (
        <section className="ltv-section ltv-page-section">
          <div className="ltv-section-heading"><div><span className="ltv-eyebrow">PERSONALISE YOUR TV</span><h1>Settings</h1><p>Preferences are saved locally on this device.</p></div></div>
          <div className="ltv-settings-grid">
            <section className="ltv-settings-card">
              <div className="ltv-settings-card__heading"><span>01 / GENERAL</span><h2>Home experience</h2></div>
              <label className="ltv-select-row"><span><strong>Start screen</strong><small>Choose where Kairo TV opens.</small></span>
                <select value={settings.startPage} onChange={(event) => updateSetting("startPage", event.target.value === "channels" ? "channels" : "home")}><option value="home">Home</option><option value="channels">All channels</option></select>
              </label>
              <label className="ltv-select-row"><span><strong>Default region</strong><small>Preselect a region in channel browsing.</small></span>
                <select value={settings.defaultRegion} onChange={(event) => { updateSetting("defaultRegion", event.target.value); setRegion(event.target.value); }}>
                  <option value="all">All regions</option>
                  {data.regions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </label>
              <label className="ltv-select-row"><span><strong>Channel order</strong><small>Choose how channel lists are arranged.</small></span>
                <select value={settings.channelOrder} onChange={(event) => updateSetting("channelOrder", event.target.value === "az" ? "az" : "featured")}><option value="featured">Featured first</option><option value="az">A to Z</option></select>
              </label>
            </section>
            <section className="ltv-settings-card">
              <div className="ltv-settings-card__heading"><span>02 / CHANNELS</span><h2>Library display</h2></div>
              <ToggleRow title="Show channels in development" description="Include sources currently being integrated." checked={settings.showDevelopment} onChange={(value) => updateSetting("showDevelopment", value)} />
              <ToggleRow title="Show reserve channels" description="Include unassigned sources held for review." checked={settings.showReserves} onChange={(value) => updateSetting("showReserves", value)} />
              <ToggleRow title="Compact channel cards" description="Use a denser grid when browsing channels." checked={settings.compactCards} onChange={(value) => updateSetting("compactCards", value)} />
            </section>
            <section className="ltv-settings-card">
              <div className="ltv-settings-card__heading"><span>03 / DISPLAY</span><h2>Accessibility</h2></div>
              <ToggleRow title="Reduce motion" description="Limit animations and movement in the TV interface." checked={settings.reduceMotion} onChange={(value) => updateSetting("reduceMotion", value)} />
              <div className="ltv-settings-info"><Info size={17} /><span>Colour contrast and keyboard focus are kept visible across the interface.</span></div>
            </section>
            <section className="ltv-settings-card">
              <div className="ltv-settings-card__heading"><span>04 / SYSTEM</span><h2>Service information</h2></div>
              <div className="ltv-system-row"><span>Channel service</span><strong className="is-connected"><i /> Connected</strong></div>
              <div className="ltv-system-row"><span>Enabled TV catalogue</span><strong>{health.televisionEnabled}</strong></div>
              <div className="ltv-system-row"><span>Checked channel sources</span><strong>{passCount}</strong></div>
              <div className="ltv-system-row"><span>Player-tested channels</span><strong>{playerVerifiedCount}</strong></div>
              <div className="ltv-system-row"><span>Lineup target</span><strong>{target}</strong></div>
              <div className="ltv-system-row"><span>Latest full scan</span><strong>{new Date(lineup.progress.lastFullScan).toLocaleString()}</strong></div>
              <div className="ltv-settings-info"><Monitor size={17} /><span>The TV interface is connected. Playback is a separate integration and is intentionally not enabled yet.</span></div>
              <button className="ltv-outline-button ltv-refresh-button" type="button" onClick={() => setReload((value) => value + 1)}><Activity size={15} /> Refresh service data</button>
            </section>
          </div>
          <div className="ltv-settings-footer"><span>Changes are saved automatically to this browser.</span><button type="button" onClick={() => { setSettings(DEFAULT_SETTINGS); setRegion("all"); setQuery(""); setCategory(""); }}>Restore defaults</button></div>
        </section>
      )}

      <footer className="ltv-footer"><span><RadioTower size={16} /> KAIRO TV</span><span>Channel discovery and settings · Player integration follows separately</span></footer>

      {selectedChannel && (
        <div className="ltv-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedChannel(null); }}>
          <section className="ltv-channel-detail" role="dialog" aria-modal="true" aria-labelledby="ltv-detail-title">
            <button className="ltv-detail-close" type="button" aria-label="Close channel details" onClick={() => setSelectedChannel(null)}><X size={19} /></button>
            <div className="ltv-detail-art"><span><RadioTower size={42} /></span><small>KAIRO TV CHANNEL</small></div>
            <div className="ltv-detail-copy">
              <span className="ltv-eyebrow">CHANNEL INFORMATION</span>
              <h2 id="ltv-detail-title">{selectedTitle}</h2>
              <p>{channelRegion(selectedChannel, data.channels)} <i>·</i> {selectedChannel.primaryCategory}</p>
              <span className={"ltv-channel-state is-" + selectedStatus.toLowerCase()}>{statusLabel(selectedStatus)}</span>
              {selectedChannel.note && <p className="ltv-detail-note">{selectedChannel.note}</p>}
            </div>
            <div className="ltv-player-placeholder"><Monitor size={29} /><strong>Player integration is coming later</strong><p>This channel is listed for discovery. Playback is not available in this release.</p><button type="button" disabled>Watch channel</button></div>
            <div className="ltv-detail-actions">
              <button type="button" className="ltv-primary-button" onClick={() => toggleFavourite(selectedChannel)}><Star size={16} fill={favourites.includes(channelKey(selectedChannel.regionCode, selectedChannel.channelId)) ? "currentColor" : "none"} /> {favourites.includes(channelKey(selectedChannel.regionCode, selectedChannel.channelId)) ? "Remove favourite" : "Add to favourites"}</button>
              <button type="button" className="ltv-secondary-button" onClick={() => setSelectedChannel(null)}>Done</button>
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
