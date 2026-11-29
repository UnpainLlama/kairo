import { Link, Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { HomePage } from "./pages/HomePage";
import { SearchPage } from "./pages/SearchPage";
import { BrowsePage } from "./pages/BrowsePage";
import { SeasonalPage } from "./pages/SeasonalPage";
import { DetailPage } from "./pages/DetailPage";
import { SchedulePage } from "./pages/SchedulePage";
import { WatchGuidePage } from "./pages/WatchGuidePage";
import { PageHeading } from "./pages/StateViews";

function CalendarPage() {
  return <main className="anime-content-page"><PageHeading title="Anime calendar" description="Calendar browsing will follow the first catalogue release." /></main>;
}
function CharacterPage() {
  const { id = "" } = useParams();
  return <main className="anime-content-page"><PageHeading title="Character profile" description={`Character identifier: ${id}. Character detail pages will follow the core title catalogue.`} /></main>;
}
function StaffPage() {
  const { id = "" } = useParams();
  return <main className="anime-content-page"><PageHeading title="Staff profile" description={`Staff identifier: ${id}. Staff pages will follow the core title catalogue.`} /></main>;
}
function ComparePage() {
  const { first = "", second = "" } = useParams();
  return <main className="anime-content-page"><PageHeading title="Compare anime" description={`Compare title ${first} with title ${second}. Comparison tables are part of the next catalogue pass.`} /></main>;
}
function StatsPage() {
  return <main className="anime-content-page"><PageHeading title="Anime statistics" description="Genre statistics and catalogue insights will be added after the first catalogue release." /></main>;
}

function AppHeader() {
  const location = useLocation();
  return (
    <header className="anime-header">
      <Link className="anime-brand" to="/anime" aria-label="Kairo Anime home">KAIRO<span>ANIME</span></Link>
      <nav className="anime-nav" aria-label="Anime navigation">
        <Link className={location.pathname === "/anime" ? "is-active" : ""} to="/anime">Home</Link>
        <Link className={location.pathname.startsWith("/browse") ? "is-active" : ""} to="/browse/trending">Browse</Link>
        <Link className={location.pathname === "/browse/seasonal" ? "is-active" : ""} to="/browse/seasonal">Seasonal</Link>
        <Link className={location.pathname === "/schedule" ? "is-active" : ""} to="/schedule">Schedule</Link>
        <Link className={location.pathname === "/search" ? "is-active" : ""} to="/search">Search</Link>
      </nav>
      <a className="anime-return" href="https://kairo.unpainllama.workers.dev/">Kairo home</a>
    </header>
  );
}

export default function App() {
  return (
    <div className="anime-app">
      <AppHeader />
      <Routes>
        <Route path="/" element={<Navigate to="/anime" replace />} />
        <Route path="/anime" element={<HomePage />} />
        <Route path="/anime/:id" element={<DetailPage />} />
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
