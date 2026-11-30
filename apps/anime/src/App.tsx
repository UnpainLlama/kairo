import { useState } from "react";
import { Link, Route, Routes, useLocation, useNavigate, useParams } from "react-router-dom";
import {
  CalendarDays, Compass, Flame, Home, Search, Sparkles, Layers3, ArrowUpRight,
} from "lucide-react";
import { HomePage } from "./pages/HomePage";
import { SearchPage } from "./pages/SearchPage";
import { BrowsePage } from "./pages/BrowsePage";
import { SeasonalPage } from "./pages/SeasonalPage";
import { DetailPage } from "./pages/DetailPage";
import { SchedulePage } from "./pages/SchedulePage";
import { WatchGuidePage } from "./pages/WatchGuidePage";
import { PageHeading } from "./pages/StateViews";

function CalendarPage() {
  return <main className="anime-content-page"><PageHeading title="Anime calendar" description="Calendar browsing will follow the weekly schedule." /></main>;
}
function CharacterPage() {
  const { id = "" } = useParams();
  return <main className="anime-content-page"><PageHeading title="Character profile" description={`Character identifier: ${id}. Character details are not part of the current catalogue provider.`} /></main>;
}
function StaffPage() {
  const { id = "" } = useParams();
  return <main className="anime-content-page"><PageHeading title="Staff profile" description={`Staff identifier: ${id}. Staff details are not part of the current catalogue provider.`} /></main>;
}
function ComparePage() {
  const { first = "", second = "" } = useParams();
  return <main className="anime-content-page"><PageHeading title="Compare anime" description={`Compare title ${first} with title ${second}. Comparison data is not available yet.`} /></main>;
}
function StatsPage() {
  return <main className="anime-content-page"><PageHeading title="Anime statistics" description="Genre statistics and catalogue insights will be added in a later pass." /></main>;
}

const navigation = [
  { to: "/", label: "Home", Icon: Home, matches: (path: string) => path === "/" },
  { to: "/browse/trending", label: "Trending", Icon: Flame, matches: (path: string) => path.startsWith("/browse") && !path.includes("seasonal") },
  { to: "/browse/seasonal", label: "Seasonal", Icon: Sparkles, matches: (path: string) => path === "/browse/seasonal" },
  { to: "/schedule", label: "Schedule", Icon: CalendarDays, matches: (path: string) => path === "/schedule" },
  { to: "/search", label: "Search", Icon: Search, matches: (path: string) => path === "/search" },
];

function AppHeader() {
  const location = useLocation();
  const navigate = useNavigate();
  const [query, setQuery] = useState(new URLSearchParams(location.search).get("q") ?? "");
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = query.trim();
    navigate(value ? `/search?q=${encodeURIComponent(value)}` : "/search");
  }
  return (
    <>
      <header className="anime-topbar">
        <Link className="anime-brand" to="/" aria-label="Kairo Anime home">
          <span className="anime-brand__mark">K</span><span className="anime-brand__word">KAIRO</span><span className="anime-brand__label">ANIME</span>
        </Link>
        <form className="anime-top-search" onSubmit={submit}>
          <Search size={16} aria-hidden="true" />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search anime..." aria-label="Search anime" />
          <kbd>ENTER</kbd>
        </form>
        <a className="anime-return" href="https://kairo.unpainllama.workers.dev/">
          <span>Back to Kairo</span><ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </header>
      <aside className="anime-sidebar" aria-label="Anime navigation">
        <nav>
          {navigation.map(({ to, label, Icon, matches }) => (
            <Link key={to} className={matches(location.pathname) ? "is-active" : ""} to={to} aria-label={label} title={label}>
              <Icon size={19} strokeWidth={1.8} aria-hidden="true" /><span>{label}</span>
            </Link>
          ))}
        </nav>
        <div className="anime-sidebar__bottom"><span className="anime-status-dot" /><small>CATALOGUE ONLINE</small></div>
      </aside>
      <nav className="anime-mobile-nav" aria-label="Anime navigation">
        {navigation.map(({ to, label, Icon, matches }) => (
          <Link key={to} className={matches(location.pathname) ? "is-active" : ""} to={to}>
            <Icon size={17} aria-hidden="true" /><span>{label}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}

export default function App() {
  return (
    <div className="anime-app">
      <AppHeader />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/:id" element={<DetailPage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/browse/seasonal" element={<SeasonalPage />} />
        <Route path="/browse" element={<BrowsePage />} />
        <Route path="/browse/:category" element={<BrowsePage />} />
        <Route path="/schedule" element={<SchedulePage />} />
        <Route path="/calendar" element={<CalendarPage />} />
        <Route path="/watch/:id/:episode" element={<WatchGuidePage />} />
        <Route path="/character/:id" element={<CharacterPage />} />
        <Route path="/staff/:id" element={<StaffPage />} />
        <Route path="/compare/:first/:second" element={<ComparePage />} />
        <Route path="/stats" element={<StatsPage />} />
        <Route path="*" element={<main className="anime-content-page"><PageHeading title="Page not found" description="This Anime route does not exist." /></main>} />
      </Routes>
    </div>
  );
}
