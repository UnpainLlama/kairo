import { useEffect } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import {
  Bookmark, Clapperboard, Compass, LogIn, Search, Settings, UserRound,
  type LucideIcon,
} from 'lucide-react';
import SearchBar from './components/SearchBar';
import MoviesHomePage from './pages/MoviesHomePage';
import BrowsePage from './pages/BrowsePage';
import MoviesSearchPage from './pages/MoviesSearchPage';
import MoviesLibraryPage from './pages/MoviesLibraryPage';
import MoviesDetailPage from './pages/MoviesDetailPage';
import MoviesTvDetailPage from './pages/MoviesTvDetailPage';
import MoviesTvSeasonPage from './pages/MoviesTvSeasonPage';
import MoviesTvEpisodePage from './pages/MoviesTvEpisodePage';
import MoviesTvWatchPage from './pages/MoviesTvWatchPage';
import MoviesWatchPage from './pages/MoviesWatchPage';
import AuthPage from './pages/AuthPage';
import { useKairoAccount } from './lib/AccountProvider';
import { AboutPage, NotFoundPage, ProfilePage, AccountPage } from './pages/StaticPages';
import ViewingProfilesPage from './pages/ViewingProfilesPage';
import ViewingProfileControl from './components/ViewingProfileControl';
import { TvTitleModal } from './components/TvTitleDetail';

type NavItem = { to: string; label: string; icon: LucideIcon; end?: boolean; active?: boolean };

const primaryNavigation: NavItem[] = [
  { to: '/', label: 'Home', icon: Clapperboard, end: true },
  { to: '/browse', label: 'Browse', icon: Compass },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/library', label: 'Library', icon: Bookmark },
];

function RailLink({ to, label, icon: Icon, end, active }: NavItem) {
  return (
    <NavLink to={to} end={end} aria-label={label} className={({ isActive }) => 'kc-rail-link' + ((active ?? isActive) ? ' active' : '')}>
      <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
      <span className="kc-rail-tooltip" aria-hidden="true">{label}</span>
    </NavLink>
  );
}

function LegacyAnimeWatchRedirect({ slug, episodeNumber }: { slug: string; episodeNumber: string }) {
  useEffect(() => {
    const destination = '/anime/watch/' + encodeURIComponent(slug) + '/' + encodeURIComponent(episodeNumber);
    window.location.replace(destination);
  }, [slug, episodeNumber]);
  return <p role="status" className="kc-page-loading">Opening the saved Anime episode…</p>;
}

function LegacyAnimeDetailRedirect() {
  const { id = '' } = useParams();
  useEffect(() => { window.location.replace('/anime/' + encodeURIComponent(id)); }, [id]);
  return <p role="status" className="kc-page-loading">Opening Anime title…</p>;
}

function LegacyCanonicalAnimeWatchRedirect() {
  const { id = '', episode = '1' } = useParams();
  return <LegacyAnimeWatchRedirect slug={id} episodeNumber={episode} />;
}

function LegacyAnimeWatchRoute() {
  const { slug = '', episodeNumber = '1' } = useParams();
  return <LegacyAnimeWatchRedirect slug={slug} episodeNumber={episodeNumber} />;
}

function LegacyAnimeHistoryRedirect() {
  useEffect(() => { window.location.replace('/anime/history'); }, []);
  return <p role="status" className="kc-page-loading">Opening viewing history…</p>;
}

export default function App() {
  const { pathname, search } = useLocation();
  const isWatchMode = (pathname.startsWith('/movies/') && pathname.endsWith('/watch')) || pathname.startsWith('/watch/');
  const account = useKairoAccount();
  const isSignedIn = account.status === 'signed-in';

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname, search]);

  const mobileNavigation = [...primaryNavigation, { to: '/settings', label: 'Settings', icon: Settings }];

  return (
    <div className={'kc-app mv-app' + (isWatchMode ? ' mv-watch-app' : '')}>
      <a className="kc-skip" href="#main">Skip to content</a>

      <aside className="kc-rail" aria-label="Primary">
        <Link to="/" className="kc-brand" aria-label="Kairo home">
          <img src="/kairo-k.svg" alt="" width="22" height="26" />
        </Link>
        <nav className="kc-rail-links" aria-label="Main navigation">
          {primaryNavigation.map(item => <RailLink key={item.label} {...item} />)}
        </nav>
        <div className="kc-rail-bottom">
          <RailLink to="/settings" label="Settings" icon={Settings} />
          <RailLink to={isSignedIn ? '/profile' : '/login'} label={isSignedIn ? 'Account' : 'Sign in'} icon={isSignedIn ? UserRound : LogIn} active={false} />
        </div>
      </aside>

      <header className="kc-topbar">
        <div className="kc-topbar-inner">
          <SearchBar mode="movies" />
          <ViewingProfileControl />
        </div>
      </header>

      <main id="main" className="kc-main" tabIndex={-1}>
        <Routes>
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/register" element={<AuthPage mode="register" />} />
          <Route path="/verify-email" element={<AuthPage mode="register" />} />
          <Route path="/" element={<MoviesHomePage />} />

          <Route path="/browse/anime" element={<Navigate to="/browse?genre=anime" replace />} />
          <Route path="/browse/movies" element={<Navigate to="/browse?type=movie" replace />} />
          <Route path="/browse" element={<BrowsePage />} />
          <Route path="/browse/:category" element={<BrowsePage />} />
          <Route path="/search" element={<MoviesSearchPage />} />
          <Route path="/library" element={<MoviesLibraryPage />} />

          <Route path="/title/movie/:externalId" element={<MoviesDetailPage />} />
          <Route path="/title/tv/:externalId" element={<MoviesTvDetailPage />} />
          <Route path="/title/anime/:id" element={<LegacyAnimeDetailRedirect />} />
          <Route path="/watch/movie/:externalId" element={<MoviesWatchPage />} />
          <Route path="/watch/tv/:externalId/season/:seasonNumber/episode/:episodeNumber" element={<MoviesTvWatchPage />} />
          <Route path="/watch/anime/:id/:episode" element={<LegacyCanonicalAnimeWatchRedirect />} />

          <Route path="/movies" element={<Navigate to="/browse?type=movie" replace />} />
          <Route path="/tv-shows" element={<Navigate to="/browse?type=tv" replace />} />
          <Route path="/new-and-popular" element={<Navigate to="/browse?category=new-and-popular" replace />} />
          <Route path="/movies/search" element={<Navigate to="/search" replace />} />
          <Route path="/my-list" element={<Navigate to="/library?filter=watchlist" replace />} />
          <Route path="/movies/library" element={<Navigate to="/library" replace />} />
          <Route path="/favorites" element={<Navigate to="/library?filter=liked" replace />} />
          <Route path="/movies/browse/:category" element={<LegacyMoviesBrowseRedirect />} />
          <Route path="/movies/:externalId/watch" element={<MoviesWatchPage />} />
          <Route path="/movies/tv/:externalId/season/:seasonNumber/episode/:episodeNumber/watch" element={<MoviesTvWatchPage />} />
          <Route path="/movies/tv/:externalId/season/:seasonNumber/episode/:episodeNumber" element={<MoviesTvEpisodePage />} />
          <Route path="/movies/tv/:externalId/season/:seasonNumber" element={<MoviesTvSeasonPage />} />
          <Route path="/movies/tv/:externalId" element={<MoviesTvDetailPage />} />
          <Route path="/movies/:externalId" element={<MoviesDetailPage />} />

          <Route path="/anime" element={<Navigate to="/browse?genre=anime" replace />} />
          <Route path="/watch" element={<Navigate to="/browse?genre=anime" replace />} />
          <Route path="/watch/:slug/:episodeNumber" element={<LegacyAnimeWatchRoute />} />
          <Route path="/history" element={<LegacyAnimeHistoryRedirect />} />

          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/profiles" element={<ViewingProfilesPage />} />
          <Route path="/settings" element={<AccountPage title="Settings" />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/youtube" element={<Navigate to="/" replace />} />
          <Route path="/youtube/*" element={<Navigate to="/" replace />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>

      <TvTitleModal />

      <nav className="kc-mobile-nav" aria-label="Primary navigation">
        {mobileNavigation.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={label} to={to} end={end} className={({ isActive }) => isActive ? 'active' : ''}>
            <Icon size={19} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}

function LegacyAnimeWatchRoute() {
  const path = window.location.pathname.split('/').filter(Boolean);
  return <LegacyAnimeWatchRedirect slug={path[1] ?? ''} episodeNumber={path[2] ?? '1'} />;
}

function LegacyMoviesBrowseRedirect() {
  const path = window.location.pathname.split('/').filter(Boolean);
  const category = path[path.length - 1] ?? 'popular';
  return <Navigate to={'/browse/' + encodeURIComponent(category) + window.location.search} replace />;
}
