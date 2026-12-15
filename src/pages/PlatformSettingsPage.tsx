import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, CircleAlert, Clapperboard, Tv, Youtube } from 'lucide-react';
import { apiGet, isAbort } from '../lib/api';
import { AccountPage } from './StaticPages';
import type { PlatformSection, PlatformSectionsResponse } from '../lib/platformSections';

type SettingsTab = 'account' | 'sections';

function stateLabel(status: PlatformSection['status']): string {
  return status === 'enabled' ? 'Available' : status === 'disabled' ? 'Disabled' : 'Unavailable';
}

export default function PlatformSettingsPage() {
  const [tab, setTab] = useState<SettingsTab>('account');
  const [sections, setSections] = useState<PlatformSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusError, setStatusError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    apiGet<PlatformSectionsResponse>('/platform/sections', controller.signal)
      .then((response) => {
        if (!controller.signal.aborted) setSections(Array.isArray(response.sections) ? response.sections : []);
      })
      .catch((error: unknown) => {
        if (!isAbort(error) && !controller.signal.aborted) setStatusError('Section availability could not be checked.');
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);

  return (
    <main className="kc-platform-settings">
      <header className="kc-page-head">
        <span className="kc-section-kicker">KAIRO PLATFORM</span>
        <h1>Settings</h1>
        <p>Manage your Kairo account and view the availability of its media sections.</p>
      </header>
      <nav className="kc-settings-tabs" aria-label="Settings categories">
        <button type="button" className={tab === 'account' ? 'active' : ''} aria-current={tab === 'account' ? 'page' : undefined} onClick={() => setTab('account')}>Account</button>
        <button type="button" className={tab === 'sections' ? 'active' : ''} aria-current={tab === 'sections' ? 'page' : undefined} onClick={() => setTab('sections')}>Sections</button>
      </nav>
      {tab === 'account' ? <AccountPage title="Account" /> : (
        <section className="kc-settings-sections" aria-labelledby="kc-settings-sections-title">
          <h2 id="kc-settings-sections-title">Section availability</h2>
          <p>Section availability is managed by Kairo. A catalogue or service outage does not disable the rest of the platform.</p>
          {statusError && <p className="kc-settings-error" role="alert"><CircleAlert size={16} />{statusError}</p>}
          {loading && <p role="status">Checking section availability…</p>}
          {!loading && !statusError && sections.map((section) => {
            const Icon = section.id === 'movies' ? Clapperboard : section.id === 'anime' ? Tv : Youtube;
            const href = section.id === 'movies' ? '/movies' : section.id === 'anime' ? '/anime' : '/youtube';
            return (
              <article className="kc-settings-section-row" key={section.id}>
                <span className="kc-settings-section-icon"><Icon size={20} aria-hidden="true" /></span>
                <div className="kc-settings-section-copy">
                  <strong>{section.label}</strong>
                  <span>{section.status === 'enabled' ? 'Section enabled' : stateLabel(section.status)}</span>
                  {section.catalogueStatus && <small>{section.catalogueLabel ?? 'Catalogue'}: {stateLabel(section.catalogueStatus)}</small>}
                </div>
                <span className={'kc-settings-state is-' + section.status}>
                  {section.status === 'enabled' ? <CheckCircle2 size={15} /> : <CircleAlert size={15} />}
                  {stateLabel(section.status)}
                </span>
                {section.enabled && section.status === 'enabled' && (section.id === 'anime'
                  ? <a href={href} aria-label={'Open ' + section.label}><ArrowUpRight size={17} /></a>
                  : <Link to={href} aria-label={'Open ' + section.label}><ArrowUpRight size={17} /></Link>)}
              </article>
            );
          })}
          <p className="kc-settings-note">These are read-only service states, not personal preferences or controls for enabling services.</p>
        </section>
      )}
    </main>
  );
}
