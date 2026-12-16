import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Plus, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import { useKairoAccount } from '../lib/AccountProvider';

type ViewingProfile = {
  id: string;
  name: string;
  avatarId: string;
  isDefault: boolean;
  isKids: boolean;
  hasPin: boolean;
  createdAt: number;
  updatedAt: number;
};

const AVATARS = Array.from({ length: 12 }, (_, index) => `profile-${String(index + 1).padStart(2, '0')}`);

async function readPayload(response: Response): Promise<any> {
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) throw new Error(payload?.error?.message ?? 'The request could not be completed.');
  return payload.data;
}

export default function ViewingProfilesPage() {
  const account = useKairoAccount();
  const [profiles, setProfiles] = useState<ViewingProfile[]>([]);
  const [activeProfileId, setActiveProfileId] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [name, setName] = useState('');
  const [avatarId, setAvatarId] = useState('profile-01');
  const [kids, setKids] = useState(false);
  const [pin, setPin] = useState('');
  const [editing, setEditing] = useState<ViewingProfile | null>(null);
  const [editName, setEditName] = useState('');
  const [editAvatar, setEditAvatar] = useState('profile-01');
  const [editKids, setEditKids] = useState(false);
  const [editPin, setEditPin] = useState('');
  const [currentPin, setCurrentPin] = useState('');
  const [removePin, setRemovePin] = useState(false);

  async function loadProfiles() {
    setLoading(true);
    setError('');
    try {
      const data = await readPayload(await fetch('/api/v1/me/profiles', {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      }));
      setProfiles(Array.isArray(data.items) ? data.items : []);
      setActiveProfileId(typeof data.activeProfileId === 'string' ? data.activeProfileId : '');
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load viewing profiles.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (account.status === 'signed-in') void loadProfiles();
    else if (account.status === 'guest') setLoading(false);
  }, [account.status, account.accountId, account.profileId]);

  async function createProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await readPayload(await fetch('/api/v1/me/profiles', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, avatarId, isKids: kids, ...(pin ? { pin } : {}) }),
      }));
      setName('');
      setAvatarId('profile-01');
      setKids(false);
      setPin('');
      setNotice('Viewing profile created.');
      await loadProfiles();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not create viewing profile.');
    } finally {
      setBusy(false);
    }
  }

  function beginEdit(profile: ViewingProfile) {
    setEditing(profile);
    setEditName(profile.name);
    setEditAvatar(profile.avatarId);
    setEditKids(profile.isKids);
    setEditPin('');
    setCurrentPin('');
    setRemovePin(false);
    setError('');
    setNotice('');
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError('');
    setNotice('');
    const body: Record<string, unknown> = {
      name: editName,
      avatarId: editAvatar,
      isKids: editKids,
    };
    if (editPin) {
      body.pin = editPin;
      if (editing.hasPin) body.currentPin = currentPin;
    } else if (removePin) {
      body.removePin = true;
      body.currentPin = currentPin;
    }
    try {
      await readPayload(await fetch('/api/v1/me/profiles/' + encodeURIComponent(editing.id), {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }));
      setEditing(null);
      setNotice('Viewing profile updated.');
      window.dispatchEvent(new Event('kairo:auth-change'));
      await loadProfiles();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not update viewing profile.');
    } finally {
      setBusy(false);
    }
  }

  async function deleteProfile(profile: ViewingProfile) {
    if (profile.isDefault || !window.confirm(`Delete the ${profile.name} profile and its Movies/TV list and progress?`)) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await readPayload(await fetch('/api/v1/me/profiles/' + encodeURIComponent(profile.id), {
        method: 'DELETE',
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      }));
      setEditing(null);
      setNotice('Viewing profile deleted.');
      await loadProfiles();
      if (activeProfileId === profile.id) window.dispatchEvent(new Event('kairo:auth-change'));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not delete viewing profile.');
    } finally {
      setBusy(false);
    }
  }

  if (account.status === 'loading') {
    return <section className="kc-view-profiles"><p role="status">Loading account…</p></section>;
  }
  if (account.status !== 'signed-in') {
    return <section className="kc-view-profiles">
      <header><span className="kc-section-kicker">VIEWING PROFILES</span><h1>Manage profiles</h1></header>
      <p>Sign in to create and manage viewing profiles.</p>
      <Link className="kc-btn kc-btn-primary" to="/login">Sign in</Link>
    </section>;
  }

  return (
    <section className="kc-view-profiles">
      <header className="kc-view-profiles-head">
        <div><span className="kc-section-kicker">KAIRO · MOVIES</span><h1>Viewing profiles</h1>
          <p>Keep each viewer’s Movies and TV list and playback progress separate.</p></div>
        <span className="kc-view-profile-count">{profiles.length} / 5 profiles</span>
      </header>

      {error && <p className="kc-auth-error" role="alert">{error}</p>}
      {notice && <p className="kc-view-profile-notice" role="status">{notice}</p>}

      {loading ? <p role="status">Loading viewing profiles…</p> : (
        <div className="kc-view-profile-grid">
          {profiles.map(profile => (
            <article className={`kc-view-profile-card${activeProfileId === profile.id ? ' active' : ''}`} key={profile.id}>
              <div className="kc-view-profile-avatar" aria-hidden="true"><UserRound size={28} /></div>
              <div className="kc-view-profile-info">
                <h2>{profile.name}</h2>
                <p>{profile.isDefault ? 'Default profile' : profile.isKids ? 'Kids profile' : 'Viewing profile'}</p>
                <div className="kc-view-profile-tags">
                  {activeProfileId === profile.id && <span>Active</span>}
                  {profile.hasPin && <span><ShieldCheck size={12} /> PIN protected</span>}
                </div>
              </div>
              <div className="kc-view-profile-actions">
                <button type="button" className="kc-btn" onClick={() => beginEdit(profile)} disabled={busy}>Edit</button>
                {!profile.isDefault && <button type="button" className="kc-view-profile-delete" onClick={() => void deleteProfile(profile)} disabled={busy} aria-label={`Delete ${profile.name}`}><Trash2 size={16}/></button>}
              </div>
            </article>
          ))}
        </div>
      )}

      {editing && (
        <form className="kc-view-profile-form" onSubmit={saveEdit}>
          <h2>Edit {editing.name}</h2>
          <label>Profile name<input value={editName} onChange={event => setEditName(event.target.value)} minLength={2} maxLength={24} required /></label>
          <label>Avatar<select value={editAvatar} onChange={event => setEditAvatar(event.target.value)}>{AVATARS.map(value => <option key={value} value={value}>{value.replace('-', ' ').toUpperCase()}</option>)}</select></label>
          <label className="kc-view-profile-check"><input type="checkbox" checked={editKids} onChange={event => setEditKids(event.target.checked)} /> Kids profile</label>
          {editing.hasPin && <label>Current PIN<input type="password" inputMode="numeric" autoComplete="off" value={currentPin} onChange={event => setCurrentPin(event.target.value)} minLength={4} maxLength={8} /></label>}
          <label>{editing.hasPin ? 'Change PIN (leave empty to keep current PIN)' : 'Set a PIN (optional)'}<input type="password" inputMode="numeric" autoComplete="new-password" value={editPin} onChange={event => { setEditPin(event.target.value); setRemovePin(false); }} minLength={4} maxLength={8} /></label>
          {editing.hasPin && <label className="kc-view-profile-check"><input type="checkbox" checked={removePin} onChange={event => { setRemovePin(event.target.checked); setEditPin(''); }} /> Remove PIN protection</label>}
          <div className="kc-view-profile-form-actions"><button className="kc-btn" type="button" onClick={() => setEditing(null)} disabled={busy}>Cancel</button><button className="kc-btn kc-btn-primary" type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</button></div>
        </form>
      )}

      {!loading && profiles.length < 5 && (
        <form className="kc-view-profile-form" onSubmit={createProfile}>
          <h2><Plus size={18}/> Add a profile</h2>
          <label>Profile name<input value={name} onChange={event => setName(event.target.value)} minLength={2} maxLength={24} placeholder="Who is watching?" required /></label>
          <label>Avatar<select value={avatarId} onChange={event => setAvatarId(event.target.value)}>{AVATARS.map(value => <option key={value} value={value}>{value.replace('-', ' ').toUpperCase()}</option>)}</select></label>
          <label className="kc-view-profile-check"><input type="checkbox" checked={kids} onChange={event => setKids(event.target.checked)} /> Kids profile</label>
          <label>Profile PIN (optional)<input type="password" inputMode="numeric" autoComplete="new-password" value={pin} onChange={event => setPin(event.target.value)} minLength={4} maxLength={8} placeholder="4–8 digits" /></label>
          <div className="kc-view-profile-form-actions"><button className="kc-btn kc-btn-primary" type="submit" disabled={busy || loading}>{busy ? 'Creating…' : 'Create profile'}</button></div>
        </form>
      )}
    </section>
  );
}
