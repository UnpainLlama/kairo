import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, ShieldCheck, UserRound } from 'lucide-react';
import { useKairoAccount } from '../lib/AccountProvider';

type ProfileOption = {
  id: string;
  name: string;
  avatarId: string;
  isDefault: boolean;
  isKids: boolean;
  hasPin: boolean;
};

export default function ViewingProfileControl() {
  const account = useKairoAccount();
  const [profiles, setProfiles] = useState<ProfileOption[]>([]);
  const [open, setOpen] = useState(false);
  const [lockedProfile, setLockedProfile] = useState<ProfileOption | null>(null);
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    if (account.status !== 'signed-in') {
      setProfiles([]);
      setOpen(false);
      return;
    }
    fetch('/api/v1/me/profiles', {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    }).then(async response => {
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success || !Array.isArray(payload?.data?.items)) {
        throw new Error(payload?.error?.message ?? 'Could not load profiles.');
      }
      if (active) setProfiles(payload.data.items as ProfileOption[]);
    }).catch(caught => {
      if (active) setError(caught instanceof Error ? caught.message : 'Could not load profiles.');
    });
    return () => { active = false; };
  }, [account.status, account.accountId, account.profileId]);

  async function selectProfile(profile: ProfileOption, enteredPin = '') {
    if (profile.id === account.profileId) {
      setOpen(false);
      return;
    }
    if (profile.hasPin && !enteredPin) {
      setLockedProfile(profile);
      setPin('');
      setError('');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/v1/me/profiles/' + encodeURIComponent(profile.id) + '/select', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(enteredPin ? { pin: enteredPin } : {}),
      });
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) throw new Error(payload?.error?.message ?? 'Could not switch profiles.');
      setLockedProfile(null);
      setPin('');
      setOpen(false);
      window.dispatchEvent(new Event('kairo:auth-change'));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not switch profiles.');
    } finally {
      setBusy(false);
    }
  }

  if (account.status !== 'signed-in' || !account.activeProfile) return null;

  return (
    <div className="kc-view-profile-control">
      <button
        type="button"
        className="kc-view-profile-trigger"
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => { setOpen(value => !value); setError(''); setLockedProfile(null); }}
      >
        <span className="kc-view-profile-trigger-avatar"><UserRound size={15}/></span>
        <span className="kc-view-profile-trigger-name">{account.activeProfile.name}</span>
        <ChevronDown size={14}/>
      </button>
      {open && (
        <div className="kc-view-profile-popover">
          <div className="kc-view-profile-popover-head">
            <strong>Viewing as</strong>
            <Link to="/profiles" onClick={() => setOpen(false)}>Manage</Link>
          </div>
          {profiles.map(profile => (
            <button
              type="button"
              key={profile.id}
              className={`kc-view-profile-option${profile.id === account.profileId ? ' active' : ''}`}
              disabled={busy}
              onClick={() => void selectProfile(profile)}
            >
              <span className="kc-view-profile-option-avatar"><UserRound size={17}/></span>
              <span>{profile.name}{profile.isKids ? <small>Kids</small> : null}</span>
              {profile.hasPin && <ShieldCheck size={14} aria-label="PIN protected"/>}
              {profile.id === account.profileId && <small>Current</small>}
            </button>
          ))}
          {lockedProfile && (
            <form className="kc-view-profile-unlock" onSubmit={event => { event.preventDefault(); void selectProfile(lockedProfile, pin); }}>
              <label htmlFor="kc-profile-pin">Enter PIN for {lockedProfile.name}</label>
              <input id="kc-profile-pin" type="password" inputMode="numeric" autoComplete="off" value={pin} onChange={event => setPin(event.target.value)} minLength={4} maxLength={8} autoFocus required/>
              <button type="submit" disabled={busy}>{busy ? 'Unlocking…' : 'Unlock profile'}</button>
            </form>
          )}
          {error && <p className="kc-view-profile-error" role="alert">{error}</p>}
        </div>
      )}
    </div>
  );
}
