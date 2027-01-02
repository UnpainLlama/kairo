import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import {
  CalendarDays, Compass, Flame, History, Home, Search, UserRound,
  Settings, ArrowUpRight, Bookmark, Clock3,
} from "lucide-react";
import { HomePage } from "./pages/HomePage";
import { SearchPage } from "./pages/SearchPage";
import { BrowsePage } from "./pages/BrowsePage";
import { SeasonalPage } from "./pages/SeasonalPage";
import { DetailPage } from "./pages/DetailPage";
import { SchedulePage } from "./pages/SchedulePage";
import { WatchGuidePage } from "./pages/WatchGuidePage";
import { HistoryPage } from "./pages/HistoryPage";
import { PageHeading } from "./pages/StateViews";
import { SettingsPage } from "./pages/SettingsPage";
import { applyAnimeTheme, useAnimePreferences } from "./lib/preferences";
import { getSavedAnime, type SavedAnime } from "./lib/watchHistory";

function UtilityPage({ eyebrow, title, description, children }: {
  eyebrow: string; title: string; description: string; children?: ReactNode;
}) {
  return <main className="anime-content-page anime-utility-page"><PageHeading eyebrow={eyebrow} title={title} description={description} />{children}</main>;
}

function CommunityPage() {
  return <UtilityPage eyebrow="KAIRO COMMUNITY" title="Community" description="Community features are not connected in this Anime app yet." />;
}
function ProfilePage() {
  return (
    <UtilityPage eyebrow="YOUR KAIRO" title="Profile" description="Account sign-in and synced profiles are not connected here. Your watch history and list are stored on this device.">
      <div className="anime-profile-links">
        <Link to="/my-list"><Bookmark size={17} /> My List <ArrowUpRight size={14} /></Link>
        <Link to="/history"><Clock3 size={17} /> Watch history <ArrowUpRight size={14} /></Link>
      </div>
    </UtilityPage>
  );
}
function MyListPage() {
  const [items, setItems] = useState<SavedAnime[]>(() => getSavedAnime());
  useEffect(() => {
    const refresh = () => setItems(getSavedAnime());
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);
  return (
    <main className="anime-content-page anime-my-list-page">
      <PageHeading eyebrow="YOUR ANIME" title="My List" description="Titles you save from the featured screen stay on this device." />
      {items.length ? <div className="anime-poster-grid">{items.map((item) => (
        <Link className="anime-card" key={item.id} to={"/" + encodeURIComponent(item.id)}>
          <div className="anime-card__poster">{item.coverImage ? <img src={item.coverImage} alt={item.title} loading="lazy" /> : <span className="anime-card__empty">No artwork</span>}</div>
          <div className="anime-card__meta"><strong>{item.title}</strong><span>{[item.format, item.year].filter(Boolean).join(" · ") || "Anime"}</span></div>
        </Link>
      ))}</div> : <div className="anime-history-empty"><Bookmark size={28} /><h2>Your list is empty</h2><p>Use the plus button on a featured title to save it here.</p><Link className="anime-button anime-button--primary" to="/browse/trending">Explore anime</Link></div>}
    </main>
  );
}

const primaryNavigation = [
  { to: "/", label: "Home", Icon: Home, matches: (path: string) => path === "/" },
  { to: "/browse/trending", label: "Trending", Icon: Flame, matches: (path: string) => path === "/browse/trending" },
  { to: "/browse/popular", label: "Discover", Icon: Compass, matches: (path: string) => path.startsWith("/browse") && path !== "/browse/trending" },
  { to: "/search", label: "Search", Icon: Search, matches: (path: string) => path === "/search" },
  { to: "/schedule", label: "Schedule", Icon: CalendarDays, matches: (path: string) => path === "/schedule" },
  { to: "/history", label: "History", Icon: History, matches: (path: string) => path === "/history" },
  { to: "/settings", label: "Settings", Icon: Settings, matches: (path: string) => path === "/settings" },
  { to: "/profile", label: "Profile", Icon: UserRound, matches: (path: string) => path === "/profile" || path === "/my-list" },
];

function SectionSwitcher() {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div className={`kc-menu-wrap${open ? " open" : ""}`} ref={rootRef}>
      <button
        ref={triggerRef}
        type="button"
        className={`kc-menu-trigger${open ? " active" : ""}`}
        aria-label={open ? "Close section switcher" : "Open section switcher"}
        aria-haspopup="true"
        aria-expanded={open}
        aria-controls="anime-kc-navigation-menu"
        onClick={() => setOpen((value) => !value)}
      >
        <span className="kc-menu-letter" aria-hidden="true">O</span>
      </button>
      <nav
        className={`kc-orb-panel${open ? " open" : ""}`}
        id="anime-kc-navigation-menu"
        aria-label="Choose a Kairo section"
        aria-hidden={!open}
        inert={!open}
      >
        <div className="kc-orb-options">
          <a href="/" className="kc-orb-option">
            <span className="kc-orb-copy"><b>Movies</b></span>
          </a>
          <a href="/anime" className="kc-orb-option active" aria-current="page">
            <span className="kc-orb-copy"><b>Anime</b></span>
          </a>
        </div>
      </nav>
    </div>
  );
}
function AppHeader() {
  const location = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState(new URLSearchParams(location.search).get("q") ?? "");
  useEffect(() => {
    setQuery(new URLSearchParams(location.search).get("q") ?? "");
  }, [location.search]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = query.trim();
    navigate(value ? "/search?q=" + encodeURIComponent(value) : "/search");
  }

  return (
    <>
      <header className="miruro-searchbar">
        <form className="miruro-searchbar__form" onSubmit={submit}>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search anime..." aria-label="Search anime" />
          <button type="submit" aria-label="Search"><Search size={17} /></button>
        </form>
      </header>
      <SectionSwitcher />
      <aside className="miruro-rail" aria-label="Anime navigation">
        <span className="miruro-rail__logo" aria-label="Miruro">M</span>
        <nav className="miruro-rail__primary">
          {primaryNavigation.map(({ to, label, Icon, matches }) => (
            <Link key={to} className={"miruro-rail__item" + (matches(location.pathname) ? " is-active" : "")} to={to} aria-label={label} title={label}>
              <Icon size={19} strokeWidth={1.9} aria-hidden="true" />
            </Link>
          ))}
        </nav>
      </aside>
    </>
  );
}

export default function App() {
  const preferences = useAnimePreferences();
  useEffect(() => {
    const apply = () => applyAnimeTheme(preferences.theme, preferences.accentColor);
    apply();
    if (preferences.theme !== "system") return;
    const media = window.matchMedia("(prefers-color-scheme: light)");
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [preferences.theme, preferences.accentColor]);

  return (
    <div className="anime-app anime-app--miruro">
      <AppHeader />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/:id" element={<DetailPage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/browse/seasonal" element={<SeasonalPage />} />
        <Route path="/browse" element={<BrowsePage />} />
        <Route path="/browse/:category" element={<BrowsePage />} />
        <Route path="/schedule" element={<SchedulePage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/my-list" element={<MyListPage />} />
        <Route path="/community" element={<CommunityPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/watch/:id/:episode" element={<WatchGuidePage />} />
        <Route path="*" element={<main className="anime-content-page"><PageHeading title="Page not found" description="This Anime route does not exist." /></main>} />
      </Routes>
      <footer className="miruro-footer" aria-label="Site links">
        <span>What’s new</span><span>Domains</span><span>Status</span><span>Reddit</span>
      </footer>
    </div>
  );
}
