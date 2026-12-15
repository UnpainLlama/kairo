import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Clapperboard, Tv, Youtube, UserRound, Settings } from 'lucide-react';
import { apiGet, isAbort } from '../lib/api';
import type { PlatformSection, PlatformSectionsResponse } from '../lib/platformSections';

type LoadState = 'loading' | 'ready' | 'error';

const SECTION_COPY = {
  movies: {
    description: 'Discover films and television, build your list and pick up where you left off.',
    action: 'Explore Movies',
  },
  anime: {
    description: 'Find series, explore seasonal releases and follow the latest episodes.',
    action: 'Explore Anime',
  },
  youtube: {
    description: 'Discover videos and creators, save videos for later and build a personal feed.',
    action: 'Explore YouTube',
  },
} as const;

function statusLabel(status: PlatformSection['status']): string {
  if (status === 'enabled') return 'Available';
  if (status === 'disabled') return 'Disabled';
  return 'Temporarily unavailable';
}

export default function KairoCenterPage() {
  const [sections, setSections] = useState<PlatformSection[]>([]);
  const [loadState, setLoadState] = useState<LoadState>('loading');

  useEffect(() => {
    const controller = new AbortController();
    apiGet<PlatformSectionsResponse>('/platform/sections', controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        setSections(Array.isArray(response.sections) ? response.sections : []);
        setLoadState('ready');
      })
      .catch((error: unknown) => {
        if (isAbort(error) || controller.signal.aborted) return;
        setLoadState('error');
      });
    return () => controller.abort();
  }, []);

  const sectionFor = (id: PlatformSection['id']) => sections.find((section) => section.id === id);
  const cards = [
    { id: 'movies' as const, Icon: Clapperboard, href: '/movies' },
    { id: 'anime' as const, Icon: Tv, href: '/anime' },
    { id: 'youtube' as const, Icon: Youtube, href: '/youtube' },
  ];

  return (
    <main className="kc-center">
      <section className="kc-center-hero">
        <span className="kc-center-eyebrow">ONE PLATFORM. YOUR STORIES.</span>
        <h1>Welcome to Kairo</h1>
        <p>Choose a space to discover, follow and enjoy the media you love.</p>
      </section>

      <section className="kc-center-sections" aria-labelledby="kc-center-sections-title">
        <div className="kc-center-section-heading">
          <div>
            <span className="kc-center-eyebrow">YOUR SPACES</span>
            <h2 id="kc-center-sections-title">Explore Kairo</h2>
          </div>
          <span className="kc-center-status" role="status">
            {loadState === 'loading' ? 'Checking availability…' : loadState === 'error' ? 'Status check unavailable' : 'Section status updated'}
          </span>
        </div>

        <div className="kc-center-grid">
          {cards.map(({ id, Icon, href }) => {
            const section = sectionFor(id);
            const status = section?.status ?? 'unavailable';
            const available = section
              ? section.enabled && section.status === 'enabled'
              : id === 'movies' && loadState === 'error';
            const copy = SECTION_COPY[id];
            const catalogueUnavailable = id === 'movies' && section?.catalogueStatus !== undefined && section.catalogueStatus !== 'enabled';
            const content = (
              <>
                <div className="kc-center-card-top">
                  <span className="kc-center-card-icon"><Icon size={27} strokeWidth={1.7} aria-hidden="true" /></span>
                  <span className={'kc-center-badge is-' + status}>{statusLabel(status)}</span>
                </div>
                <h3>{id === 'movies' ? 'Movies' : id === 'anime' ? 'Anime' : 'YouTube'}</h3>
                <p>{copy.description}</p>
                {catalogueUnavailable && <p className="kc-center-card-note">The Movies catalogue provider is not currently enabled. The section remains available.</p>}
                <span className="kc-center-card-action">{available ? copy.action : status === 'disabled' ? 'Section disabled' : 'Temporarily unavailable'} <ArrowUpRight size={17} /></span>
              </>
            );
            return available ? (
              id === 'anime'
                ? <a className="kc-center-card" key={id} href={href}>{content}</a>
                : <Link className="kc-center-card" key={id} to={href}>{content}</Link>
            ) : (
              <article className="kc-center-card is-disabled" key={id} aria-disabled="true">{content}</article>
            );
          })}
        </div>
        {loadState === 'error' && <p className="kc-center-footnote">Kairo Center and Movies remain available. Other section links are disabled until their status can be checked.</p>}
      </section>

      <section className="kc-center-footer" aria-label="Kairo account links">
        <div>
          <UserRound size={18} aria-hidden="true" />
          <span>Keep your account and preferences in one place.</span>
        </div>
        <nav>
          <Link to="/profile">Profile</Link>
          <Link to="/settings"><Settings size={15} aria-hidden="true" /> Settings</Link>
        </nav>
      </section>
    </main>
  );
}
