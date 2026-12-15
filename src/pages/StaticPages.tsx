import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogIn, LogOut, Settings, UserRound } from 'lucide-react';
import { useKairoAccount } from '../lib/AccountProvider';

export function ProfilePage() {
  const account = useKairoAccount();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function logout() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/v1/auth/logout', {
        method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json' },
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) throw new Error(payload?.error?.message ?? 'Could not sign out. Please try again.');
      window.dispatchEvent(new Event('kairo:auth-change'));
      navigate('/login', { replace: true });
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not sign out.');
    } finally {
      setBusy(false);
    }
  }

  if (account.status === 'loading') {
    return <section className="kc-profile-page"><p role="status">Loading account…</p></section>;
  }
  if (account.status === 'unavailable') {
    return <section className="kc-profile-page">
      <h1>Account unavailable</h1>
      <p>Kairo could not verify your account status.</p>
      <button type="button" className="kc-btn" onClick={account.retry}>Retry</button>
    </section>;
  }
  if (account.status === 'guest') {
    return <section className="kc-profile-page">
      <header className="kc-profile-hero">
        <div className="kc-profile-avatar"><UserRound size={34} /></div>
        <div><span className="kc-section-kicker">KAIRO ACCOUNT</span><h1>Your profile</h1><p>Sign in to manage your Kairo account and Movies library.</p></div>
        <Link className="kc-btn kc-btn-primary" to="/login"><LogIn size={15} /> Sign in</Link>
      </header>
    </section>;
  }

  return <section className="kc-profile-page">
    <header className="kc-profile-hero">
      <div className="kc-profile-avatar"><UserRound size={34} /></div>
      <div className="kc-profile-heading">
        <span className="kc-section-kicker">KAIRO ACCOUNT</span>
        <h1>{account.displayName ?? 'Account'}</h1>
        <p>{account.email ?? 'Email not available'}</p>
      </div>
      <Link className="kc-btn" to="/settings"><Settings size={15} /> Account settings</Link>
    </header>
    <div className="kc-profile-actions">
      <Link className="kc-btn" to="/movies/library">Movies library</Link>
      <button className="kc-btn kc-btn-danger" type="button" onClick={() => void logout()} disabled={busy}>
        <LogOut size={15} />{busy ? 'Signing out…' : 'Sign out'}
      </button>
    </div>
    {error && <p className="kc-auth-error" role="alert">{error}</p>}
  </section>;
}

export function AccountPage({ title }: { title: string }) {
  const location = useLocation();
  const [user, setUser] = useState<{ displayName: string; email: string | null } | null>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    fetch('/api/v1/me', { credentials: 'same-origin', cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((payload) => { if (active) setUser(payload?.data?.user ?? null); })
      .catch(() => { if (active) setUser(null); })
      .finally(() => { if (active) setLoaded(true); });
    return () => { active = false; };
  }, [location.key]);

  const googleStatus = new URLSearchParams(location.search).get('google');
  const googleMessages: Record<string, string> = {
    connected: 'Google has been connected to your Kairo account.',
    already_linked: 'That Google account is already connected to a different Kairo account.',
    another_account_linked: 'A different Google account is already connected here.',
    cancelled: 'Google sign-in was cancelled. You can try again.',
    expired: 'That Google request expired. Please try again.',
    token_exchange_failed: 'Google could not complete account linking. Please try again.',
    missing_identity: 'Google did not return an account identity. Please try again.',
    failed: 'Google account linking could not be completed. Please try again.',
  };
  const isAccountSettings = title === 'Settings' || title === 'Account';
  return <>
    <header className="kc-page-head"><h1>{title}</h1></header>
    {isAccountSettings && loaded && user ? <section className="kc-account-panel">
      <h2>Account</h2><p>Signed in as <strong>{user.displayName}</strong> · {user.email}</p>
      <h3>Connected sign-in methods</h3>
      <p>Connect Google as an additional way to sign in. You may be asked to authenticate again.</p>
      <a className="kc-auth-google" href="/api/v1/auth/google?intent=link"><span aria-hidden="true">G</span>Connect Google</a>
      {googleStatus && <p role="status" className="kc-auth-copy">{googleMessages[googleStatus] ?? 'Google account linking status updated.'}</p>}
    </section> : isAccountSettings && loaded ? <section className="kc-account-panel">
      <h2>Sign in to manage your account</h2><Link className="kc-link" to="/login">Sign in</Link>
    </section> : <section className="kc-account-panel">
      <h2>{title} is not available here</h2><p>Use the Movies library or the dedicated Anime section for media activity.</p>
      <Link className="kc-link" to="/movies/library">Open Movies library</Link>
    </section>}
  </>;
}

export function AboutPage() {
  return <>
    <header className="kc-page-head"><h1>About Kairo</h1><p>A media discovery platform for Movies and Anime.</p></header>
    <section className="kc-about-panel" aria-labelledby="artwork-credit-title">
      <h2 id="artwork-credit-title">Movies artwork credits</h2>
      <a className="kc-about-tmdb-logo" href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">
        <img src="https://www.themoviedb.org/assets/2/v4/logos/v2/blue_long_2-9665a76b1ae401a510ec1e0ca40ddcb3b0cfe45f1d51b77a308fea0845885648.svg" alt="The Movie Database (TMDB)" loading="lazy" />
      </a>
      <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
      <p>Kairo uses TMDB for Movies discovery and catalogue metadata. Movie playback is provided by CineSrc using the movie's TMDB identifier; TMDB does not supply playable streams.</p>
      <a className="kc-link" href="https://www.themoviedb.org/" target="_blank" rel="noopener noreferrer">Visit The Movie Database</a>
      <p><a className="kc-link" href="https://cinesrc.st/docs" target="_blank" rel="noopener noreferrer">CineSrc movie player documentation</a></p>
    </section>
  </>;
}

export function NotFoundPage() {
  return <>
    <header className="kc-page-head"><h1>Page not found</h1></header>
    <section className="kc-account-panel"><p>That page does not exist.</p><Link className="kc-link" to="/">Go to the Movies home page</Link></section>
  </>;
}
