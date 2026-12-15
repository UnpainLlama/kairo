import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Bookmark, ChevronRight, Clapperboard, Compass, Flame,
  LogIn, LogOut, Search, Settings, Tv, UserRound,
  type LucideIcon,
} from 'lucide-react';
import SearchBar from './components/SearchBar';
import MoviesHomePage from './pages/MoviesHomePage';
import MoviesBrowsePage from './pages/MoviesBrowsePage';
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
import { AboutPage, AccountPage, NotFoundPage, ProfilePage } from './pages/StaticPages';
import { apiGet, isAbort } from './lib/api';
import type { PlatformSectionsResponse } from './lib/platformSections';
import KairoCenterPage from './pages/KairoCenterPage';
import PlatformSettingsPage from './pages/PlatformSettingsPage';

type NavItem = { to: string; label: string; icon: LucideIcon; end?: boolean; active?: boolean };

const moviesNavItems: NavItem[] = [
  { to: '/movies', label: 'Home', icon: Clapperboard, end: true },
  { to: '/movies/browse/trending', label: 'Trending', icon: Flame },
  { to: '/movies/browse/popular', label: 'Discover', icon: Compass },
  { to: '/movies/search', label: 'Search', icon: Search },
  { to: '/movies/library', label: 'My list', icon: Bookmark },
];

function RailLink({ to, label, icon: Icon, end, active }: NavItem) {
  return (
    <NavLink to={to} end={end} aria-label={label} className={({ isActive }) => `kc-rail-link${(active ?? isActive) ? ' active' : ''}`}>
      <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
      <span className="kc-rail-tooltip" aria-hidden="true">{label}</span>
    </NavLink>
  );
}

function AnimeAppRedirect({ to }: { to: string }) {
  useEffect(() => {
    window.location.replace(to);
  }, [to]);
  return <p role="status" className="kc-page-loading">Opening Anime… <a href={to}>Continue</a></p>;
}

function LegacyAnimeBrowseRedirect() {
  const { category = 'trending' } = useParams();
  return <AnimeAppRedirect to={`/anime/browse/${encodeURIComponent(category)}`} />;
}

function LegacyAnimeWatchRedirect() {
  const { slug = '', episodeNumber = '1' } = useParams();
  return <AnimeAppRedirect to={`/anime/watch/${encodeURIComponent(slug)}/${encodeURIComponent(episodeNumber)}`} />;
}

export default function App() {
  const { pathname, search } = useLocation();
  const isCenterMode = pathname === '/';
  const isMoviesMode = pathname.startsWith('/movies');
  const isMoviesWatchMode = pathname.startsWith('/movies/') && pathname.endsWith('/watch');
  const activeNavItems = moviesNavItems;
  const activeMobileItems = [
    ...moviesNavItems,
    { to: '/settings', label: 'Settings', icon: Settings },
  ];
  const [menuOpen, setMenuOpen] = useState(false);
  const account = useKairoAccount();
  const currentUser = account.status === 'signed-in' ? { displayName: account.displayName ?? 'Account', email: account.email } : null;
  const [animeAvailable, setAnimeAvailable] = useState<boolean | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    apiGet<PlatformSectionsResponse>('/platform/sections', controller.signal)
      .then((response) => {
        const anime = response.sections.find((section) => section.id === 'anime');
        if (!controller.signal.aborted) setAnimeAvailable(Boolean(anime?.enabled && anime.status === 'enabled'));
      })
      .catch((error: unknown) => {
        if (!isAbort(error) && !controller.signal.aborted) setAnimeAvailable(null);
      });
    return () => controller.abort();
  }, []);
  const navigate = useNavigate();
  const menuRef = useRef<HTMLDivElement>(null);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);
  const orbLinksRef = useRef<Array<HTMLAnchorElement | null>>([]);

  useEffect(() => {
    setMenuOpen(false);
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }, [pathname, search]);

  const logout = async () => {
    setAuthBusy(true);
    try { const response=await fetch('/api/v1/auth/logout',{method:'POST',credentials:'same-origin',headers:{Accept:'application/json'}}); const payload=await response.json().catch(()=>null); if(!response.ok||!payload?.success) throw new Error(payload?.error?.message??'Could not sign out.'); window.dispatchEvent(new Event('kairo:auth-change')); setMenuOpen(false); navigate('/login'); }
    catch(error) { window.alert(error instanceof Error?error.message:'Could not sign out.'); } finally { setAuthBusy(false); }
  };

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: globalThis.PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        menuTriggerRef.current?.focus();
        return;
      }
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      const links = orbLinksRef.current.filter((link): link is HTMLAnchorElement => link !== null);
      const focusedIndex = links.indexOf(document.activeElement as HTMLAnchorElement);
      const count = links.length;
      if (!count) return;
      event.preventDefault();
      const nextIndex = focusedIndex < 0
        ? (event.key === 'ArrowDown' ? 0 : count - 1)
        : (focusedIndex + (event.key === 'ArrowDown' ? 1 : count - 1)) % count;
      links[nextIndex]?.focus();
    };
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [menuOpen]);

  const closeMenu = () => setMenuOpen(false);

  return (
    <div className={`kc-app mv-app${isMoviesWatchMode ? ' mv-watch-app' : ''}`}>
      <a className="kc-skip" href="#main">Skip to content</a>

      {!isCenterMode && <aside className="kc-rail" aria-label="Primary">
        <Link to="/" className="kc-brand" aria-label="Kairo home"><img src="/kairo-k.svg" alt="" width="22" height="26" /></Link>
        <nav className="kc-rail-links" aria-label="Main navigation">
          {activeNavItems.map((item) => <RailLink key={item.label} {...item} />)}
        </nav>
        <div className="kc-rail-bottom">
          <RailLink to="/settings" label="Settings" icon={Settings} />
          <RailLink to={currentUser ? "/profile" : "/login"} label={currentUser ? "Account" : "Login"} icon={currentUser ? UserRound : LogIn} active={false} />
        </div>
      </aside>}

      <header className="kc-topbar">
        <div className="kc-topbar-inner">
          {isMoviesMode ? <SearchBar mode="movies" /> : <Link className="kc-topbar-home" to="/">KAIRO</Link>}
          <div className={`kc-menu-wrap${menuOpen ? ' open' : ''}`} ref={menuRef}>
            <button
              ref={menuTriggerRef}
              type="button"
              className={`kc-menu-trigger${menuOpen ? ' active' : ''}`}
              aria-label={menuOpen ? 'Close section switcher' : 'Open section switcher'}
              aria-haspopup="true"
              aria-expanded={menuOpen}
              aria-controls="kc-navigation-menu"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span className="kc-menu-letter" aria-hidden="true">O</span>
            </button>
            <nav
              className={`kc-orb-panel${menuOpen ? ' open' : ''}`}
              id="kc-navigation-menu"
              aria-label="Choose a Kairo section"
              aria-hidden={!menuOpen}
              inert={!menuOpen}
            >
              <div className="kc-orb-heading">
                <small>SWITCH YOUR SPACE</small>
                <strong>One Kairo. Two worlds.</strong>
              </div>
              <div className="kc-orb-options">
                <Link
                  ref={(element) => { orbLinksRef.current[0] = element; }}
                  to="/"
                  className={`kc-orb-option${isCenterMode ? ' active' : ''}`}
                  aria-current={isCenterMode ? 'page' : undefined}
                  onClick={closeMenu}
                >
                  <span className="kc-orb-number">00</span>
                  <span className="kc-orb-icon"><Compass size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                  <span className="kc-orb-copy"><b>Kairo Center</b><small>Your media spaces</small></span>
                  <ChevronRight size={17} className="kc-orb-arrow" aria-hidden="true" />
                </Link>
                <Link
                  ref={(element) => { orbLinksRef.current[1] = element; }}
                  to="/movies"
                  className={`kc-orb-option${isMoviesMode ? ' active' : ''}`}
                  aria-current={isMoviesMode ? 'page' : undefined}
                  onClick={closeMenu}
                >
                  <span className="kc-orb-number">01</span>
                  <span className="kc-orb-icon"><Clapperboard size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                  <span className="kc-orb-copy"><b>Movies</b><small>Films and television</small></span>
                  <ChevronRight size={17} className="kc-orb-arrow" aria-hidden="true" />
                </Link>
                {animeAvailable === false ? (
                  <span className="kc-orb-option is-disabled" aria-disabled="true" title="Anime is temporarily unavailable">
                    <span className="kc-orb-number">02</span>
                    <span className="kc-orb-icon"><Tv size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                    <span className="kc-orb-copy"><b>Anime</b><small>Temporarily unavailable</small></span>
                    <ChevronRight size={17} className="kc-orb-arrow" aria-hidden="true" />
                  </span>
                ) : (
                  <a
                    ref={(element) => { orbLinksRef.current[2] = element; }}
                    href="/anime"
                    className="kc-orb-option"
                    onClick={closeMenu}
                  >
                    <span className="kc-orb-number">02</span>
                    <span className="kc-orb-icon"><Tv size={20} strokeWidth={1.8} aria-hidden="true" /></span>
                    <span className="kc-orb-copy"><b>Anime</b><small>Series and discovery</small></span>
                    <ChevronRight size={17} className="kc-orb-arrow" aria-hidden="true" />
                  </a>
                )}
              </div>
              <div className="kc-orb-footer">
                <Link to={currentUser ? '/profile' : '/login'} onClick={closeMenu}>
                  <UserRound size={15} aria-hidden="true" /><span>{currentUser ? 'Account' : 'Log in'}</span>
                </Link>
                <Link to="/settings" onClick={closeMenu}>
                  <Settings size={15} aria-hidden="true" /><span>Settings</span>
                </Link>
                {currentUser && (
                  <button type="button" onClick={() => void logout()} disabled={authBusy}>
                    <LogOut size={15} aria-hidden="true" /><span>{authBusy ? 'Signing out…' : 'Sign out'}</span>
                  </button>
                )}
              </div>
            </nav>
          </div>
        </div>
      </header>

      <main id="main" className="kc-main" tabIndex={-1}>
        <Routes>
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/register" element={<AuthPage mode="register" />} />
          <Route path="/verify-email" element={<AuthPage mode="register" />} />
          <Route path="/" element={<KairoCenterPage />} />
          <Route path="/movies" element={<MoviesHomePage />} />
          <Route path="/youtube" element={<Navigate to="/" replace />} />
          <Route path="/youtube/*" element={<Navigate to="/" replace />} />
          <Route path="/movies/search" element={<MoviesSearchPage />} />
          <Route path="/movies/library" element={<MoviesLibraryPage />} />
          <Route path="/movies/browse/:category" element={<MoviesBrowsePage />} />
          <Route path="/movies/:externalId/watch" element={<MoviesWatchPage />} />
          <Route path="/movies/tv/:externalId/season/:seasonNumber/episode/:episodeNumber/watch" element={<MoviesTvWatchPage />} />
          <Route path="/movies/tv/:externalId/season/:seasonNumber/episode/:episodeNumber" element={<MoviesTvEpisodePage />} />
          <Route path="/movies/tv/:externalId/season/:seasonNumber" element={<MoviesTvSeasonPage />} />
          <Route path="/movies/tv/:externalId" element={<MoviesTvDetailPage />} />
          <Route path="/movies/:externalId" element={<MoviesDetailPage />} />
          <Route path="/watch" element={<AnimeAppRedirect to="/anime" />} />
          <Route path="/search" element={<AnimeAppRedirect to="/anime/search" />} />
          <Route path="/browse/movies" element={<Navigate to="/movies" replace />} />
          <Route path="/browse/anime" element={<AnimeAppRedirect to="/anime" />} />
          <Route path="/browse" element={<AnimeAppRedirect to="/anime/browse" />} />
          <Route path="/browse/:category" element={<LegacyAnimeBrowseRedirect />} />
          <Route path="/watch/:slug/:episodeNumber" element={<LegacyAnimeWatchRedirect />} />
          <Route path="/history" element={<AnimeAppRedirect to="/anime/history" />} />
          <Route path="/profile" element={<ProfilePage />} />
          <Route path="/library" element={<AccountPage title="My Library" />} />
          <Route path="/favorites" element={<AccountPage title="Favorites" />} />
          <Route path="/settings" element={<PlatformSettingsPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </main>

      {!isCenterMode && <nav className="kc-mobile-nav" aria-label="Primary navigation">
        {activeMobileItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink key={label} to={to} end={end}>
            <Icon size={19} aria-hidden="true" /><span>{label}</span>
          </NavLink>
        ))}
      </nav>}
    </div>
  );
}
