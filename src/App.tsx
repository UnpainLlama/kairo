import { useEffect } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import {
  Bookmark, CalendarDays, Clapperboard, Compass, LogIn, Search, Settings, UserRound,
} from 'lucide-react';
import SearchBar from './components/SearchBar';
import MoviesHomePage from './pages/MoviesHomePage';
import BrowsePage from './pages/BrowsePage';
import MoviesSearchPage from './pages/MoviesSearchPage';
import MoviesLibraryPage from './pages/MoviesLibraryPage';
import MoviesDetailPage from './pages/MoviesDetailPage';
import AnimeSchedulePage from './pages/AnimeSchedulePage';
import TitleDetailsPage from './pages/TitleDetailsPage';
import MoviesTvDetailPage from './pages/MoviesTvDetailPage';
import MoviesTvSeasonPage from './pages/MoviesTvSeasonPage';
import MoviesTvEpisodePage from './pages/MoviesTvEpisodePage';
import PlayerPage from './pages/PlayerPage';
import AuthPage from './pages/AuthPage';
import EmailVerificationPage from './pages/EmailVerificationPage';
import SettingsPage from './pages/SettingsPage';
import { useKairoSettings } from './lib/SettingsProvider';
import { useKairoAccount } from './lib/AccountProvider';
import { AboutPage, NotFoundPage, ProfilePage } from './pages/StaticPages';
import ViewingProfilesPage from './pages/ViewingProfilesPage';
import ViewingProfileControl from './components/ViewingProfileControl';
import { TvTitleModal } from './components/TvTitleDetail';

type NavItem = { to: string; label: string; end?: boolean };

function HeaderLink({ to, label, end }: NavItem) {
  return <NavLink to={to} end={end} className={({ isActive }) => 'kc-site-nav-link' + (isActive ? ' active' : '')}>{label}</NavLink>;
}

function LegacyAnimeWatchRedirect({ slug, episodeNumber }: { slug: string; episodeNumber: string }) {
  useEffect(() => {
    const destination = '/watch/anime/' + encodeURIComponent(slug) + '/' + encodeURIComponent(episodeNumber);
    window.location.replace(destination);
  }, [slug, episodeNumber]);
  return <p role="status" className="kc-page-loading">Opening the saved Anime episode…</p>;
}

function LegacyAnimeWatchRoute() {
  const { slug = '', episodeNumber = '1' } = useParams();
  return <LegacyAnimeWatchRedirect slug={slug} episodeNumber={episodeNumber} />;
}

export default function App() {
  const { pathname, search } = useLocation();
  const isWatchMode = (pathname.startsWith('/movies/') && pathname.endsWith('/watch')) || pathname.startsWith('/watch/');
  const account = useKairoAccount();
  const { profile: preferences } = useKairoSettings();
  const isSignedIn = account.status === 'signed-in';
  const browseDestination = preferences.defaultBrowseType === 'anime'
    ? '/browse?genre=anime'
    : preferences.defaultBrowseType === 'movie'
      ? '/browse?type=movie'
      : preferences.defaultBrowseType === 'tv'
        ? '/browse?type=tv'
        : '/browse';
  const primaryNavigation: NavItem[] = [
    { to: '/', label: 'Home', end: true },
    { to: browseDestination, label: 'Browse' },
    { to: '/schedule', label: 'Schedule' },
    { to: '/search', label: 'Search' },
    { to: '/library', label: 'Library' },
  ];

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname, search]);

  const mobileNavigation = [
    { to: '/', label: 'Home', icon: Clapperboard, end: true },
    { to: browseDestination, label: 'Browse', icon: Compass },
    { to: '/schedule', label: 'Schedule', icon: CalendarDays },
    { to: '/search', label: 'Search', icon: Search },
    { to: '/library', label: 'Library', icon: Bookmark },
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  return (
    <div className={'kc-app mv-app' + (isWatchMode ? ' mv-watch-app' : '')}>
      <a className="kc-skip" href="#main">Skip to content</a>

      <header className="kc-site-header">
        <div className="kc-site-header-inner">
          <Link to="/" className="kc-site-brand" aria-label="Kairo home">
            <img src="/kairo-k.svg" alt="" width="26" height="30" />
            <span>KAIRO</span>
          </Link>
          <nav className="kc-site-nav" aria-label="Main navigation">
            {primaryNavigation.map(item => <HeaderLink key={item.label} {...item} />)}
          </nav>
          <div className="kc-site-actions">
            <SearchBar mode="movies" />
            <ViewingProfileControl />
            <Link className="kc-site-icon-link" to={isSignedIn ? '/profile' : '/login'} aria-label={isSignedIn ? 'Account' : 'Sign in'}>
              {isSignedIn ? <UserRound size={19} /> : <LogIn size={19} />}
            </Link>
            <Link className="kc-site-icon-link" to="/settings" aria-label="Settings"><Settings size={19} /></Link>
          </div>
        </div>
      </header>

      <main id="main" className="kc-main" tabIndex={-1}>
        <Routes>
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/register" element={<AuthPage mode="register" />} />
          <Route path="/verify-email" element={<EmailVerificationPage />} />
          <Route path="/" element={<MoviesHomePage />} />

          <Route path="/browse/anime" element={<Navigate to="/browse?genre=anime" replace />} />
          <Route path="/browse/movies" element={<Navigate to="/browse?type=movie" replace />} />
          <Route path="/browse" element={<BrowsePage />} />
          <Route path="/browse/:category" element={<BrowsePage />} />
          <Route path="/search" element={<MoviesSearchPage />} />
          <Route path="/schedule" element={<AnimeSchedulePage />} />
          <Route path="/library" element={<MoviesLibraryPage />} />

          <Route path="/title/:mediaType/:externalId" element={<TitleDetailsPage />} />
          <Route path="/watch/movie/:externalId" element={<PlayerPage mediaType="movie" />} />
          <Route path="/watch/tv/:externalId/season/:seasonNumber/episode/:episodeNumber" element={<PlayerPage mediaType="tv" />} />
          <Route path="/watch/anime/:id/:episode" element={<PlayerPage mediaType="anime" />} />

          <Route path="/movies" element={<Navigate to="/browse?type=movie" replace />} />
          <Route path="/tv-shows" element={<Navigate to="/browse?type=tv" replace />} />
          <Route path="/new-and-popular" element={<Navigate to="/browse?category=new-and-popular" replace />} />
          <Route path="/movies/search" element={<Navigate to="/search" replace />} />
          <Route path="/my-list" element={<Navigate to="/library?filter=watchlist" replace />} />
          <Route path="/movies/library" element={<Navigate to="/library" replace />} />
          <Route path="/favorites" element={<Navigate to="/library?filter=liked" replace />} />
          <Route path="/movies/browse/:category" element={<LegacyMoviesBrowseRedirect />} />
          <Route path="/movies/:externalId/watch" element={<PlayerPage mediaType="movie" />} />
          <Route path="/movies/tv/:externalId/season/:seasonNumber/episode/:episodeNumber/watch" element={<PlayerPage mediaType="tv" />} />
          <Route path="/movies/tv/:externalId/season/:seasonNumber/episode/:episodeNumber" element={<MoviesTvEpisodePage />} />
          <Route path="/movies/tv/:externalId/season/:seasonNumber" element={<MoviesTvSeasonPage />} />
          <Route path="/movies/tv/:externalId" element={<MoviesTvDetailPage />} />
          <Route path="/movies/:externalId" element={<MoviesDetailPage />} />

          <Route path="/anime" element={<Navigate to="/browse?genre=anime" replace />} />
          <Route path="/watch" element={<Navigate to="/browse?genre=anime" replace />} />
          <Route path="/watch/:slug/:episodeNumber" element={<LegacyAnimeWatchRoute />} />
          <Route path="/history" element={<Navigate to="/library?filter=history" replace />} />

          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/profiles" element={<ViewingProfilesPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route path="/account" element={<ProfilePage />} />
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


function LegacyMoviesBrowseRedirect() {
  const path = window.location.pathname.split('/').filter(Boolean);
  const category = path[path.length - 1] ?? 'popular';
  return <Navigate to={'/browse/' + encodeURIComponent(category) + window.location.search} replace />;
}
