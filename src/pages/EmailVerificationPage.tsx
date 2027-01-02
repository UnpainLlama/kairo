import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MailCheck, RefreshCw } from 'lucide-react';
import { useKairoAccount } from '../lib/AccountProvider';

export default function EmailVerificationPage() {
  const account = useKairoAccount();
  const [params, setParams] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const status = params.get('status') ?? '';
  const verified = account.status === 'signed-in' && Boolean(account.emailVerifiedAt);

  async function resend() {
    setBusy(true); setError(''); setNotice('');
    try {
      const response = await fetch('/api/v1/auth/email/verification/resend', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) throw new Error(payload?.error?.message ?? 'The verification email could not be sent.');
      setParams({ status: 'sent' });
      setNotice(payload?.data?.alreadyVerified ? 'This email address is already verified.' : 'A fresh verification link has been sent. Check your inbox.');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The verification email could not be sent.');
    } finally { setBusy(false); }
  }

  if (account.status === 'loading') return <section className="kc-auth"><div className="kc-auth-card"><p role="status">Checking your account…</p></div></section>;
  if (account.status === 'unavailable') return <section className="kc-auth"><div className="kc-auth-card"><h1>Account unavailable</h1><p className="kc-auth-copy">KAIRO could not verify your session.</p><button className="kc-auth-submit" type="button" onClick={account.retry}>Retry</button></div></section>;

  return <section className="kc-auth">
    <div className="kc-auth-card">
      <Link to="/" className="kc-auth-brand"><img src="/kairo-k.svg" alt="" width="24" height="28"/>Kairo</Link>
      <div className="kairo-verification-icon"><MailCheck size={28}/></div>
      <h1>{verified ? 'Email verified' : 'Verify your email'}</h1>
      {verified
        ? <p className="kc-auth-copy">Your email address is verified. Your KAIRO account is ready.</p>
        : <p className="kc-auth-copy">{account.status === 'signed-in' ? <>We sent a link to <strong>{account.email ?? 'your email address'}</strong>. Open it to verify your account. You can keep using KAIRO while you wait.</> : 'Sign in to the account you created to request an email verification link.'}</p>}
      {!verified && status === 'not-configured' && <p className="kc-auth-copy">Your account was created, but email delivery is not configured or could not be reached. You can request a link again once email delivery is available.</p>}
      {!verified && status === 'invalid' && <p className="kc-auth-error" role="alert">That verification link is invalid, expired or already used. Request a fresh link below.</p>}
      {!verified && status === 'unavailable' && <p className="kc-auth-error" role="alert">KAIRO could not verify that link right now. Try again.</p>}
      {notice && <p className="kc-auth-copy" role="status">{notice}</p>}
      {error && <p className="kc-auth-error" role="alert">{error}</p>}
      {!verified && account.status === 'signed-in'
        ? <button className="kc-auth-submit" type="button" onClick={() => void resend()} disabled={busy}><RefreshCw size={15}/>{busy ? 'Sending…' : 'Resend verification email'}</button>
        : !verified && <Link className="kc-auth-submit kairo-auth-link-button" to="/login">Sign in</Link>}
      <p className="kc-auth-switch"><Link to="/profile">Account</Link> · <Link to="/settings">Settings</Link> · <Link to="/">Home</Link></p>
    </div>
  </section>;
}
