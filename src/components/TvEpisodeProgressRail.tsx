import { useEffect, useId, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Info, Play } from 'lucide-react';
import { mediaEpisodeHref, mediaEpisodeWatchHref } from '../lib/media';
import type { TvEpisodeProgressEntry } from '../lib/tvEpisodeProgressStorage';
import '../styles-netflix.css';

function perPageFor(width: number): number {
  return width >= 1400 ? 6 : width >= 1100 ? 5 : width >= 800 ? 4 : width >= 500 ? 3 : 2;
}

export default function TvEpisodeProgressRail({ title = 'Continue Watching', actionLabel = 'Continue watching', items }: {
  title?: string;
  actionLabel?: string;
  items: TvEpisodeProgressEntry[];
}) {
  const headingId = useId();
  const [perPage, setPerPage] = useState(() => perPageFor(typeof window === 'undefined' ? 1400 : window.innerWidth));
  const [page, setPage] = useState(0);
  const [moved, setMoved] = useState(false);

  useEffect(() => {
    const onResize = () => setPerPage(perPageFor(window.innerWidth));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  useEffect(() => setPage(0), [perPage, items.length]);
  if (!items.length) return null;

  const pages = Math.max(1, Math.ceil(items.length / perPage));
  const offset = Math.min(page * perPage, Math.max(0, items.length - perPage));
  const go = (direction: -1 | 1) => {
    setMoved(true);
    setPage(current => (current + direction + pages) % pages);
  };

  return (
    <section className="nf-row nf-tv-progress-row" aria-labelledby={headingId}>
      <div className="nf-row-head">
        <h2 id={headingId} className="nf-row-title">{title}</h2>
        {pages > 1 && <div className="nf-pager" aria-hidden="true">{Array.from({ length: pages }, (_, index) => <i key={index} className={index === page ? 'on' : ''} />)}</div>}
      </div>
      <div className="nf-slider" style={{ '--nf-ipp': perPage } as CSSProperties}>
        {pages > 1 && moved && <button type="button" className="nf-handle prev" onClick={() => go(-1)} aria-label="Previous Continue Watching TV episodes"><ChevronLeft size={34} aria-hidden="true" /></button>}
        <div className="nf-track" style={{ '--nf-x': -offset * (100 / perPage) + '%' } as CSSProperties} role="list">
          {items.map((entry, index) => {
            const season = String(entry.episode.seasonNumber).padStart(2, '0');
            const episode = String(entry.episode.episodeNumber).padStart(2, '0');
            const label = 'S' + season + ':E' + episode;
            const progress = entry.watchProgress;
            const percent = progress.duration > 0 ? Math.max(0, Math.min(100, Math.round(progress.currentTime / progress.duration * 100))) : 0;
            const image = entry.episode.stillUrl || entry.backdropUrl || entry.posterUrl;
            const href = mediaEpisodeWatchHref(entry.externalId, entry.episode.seasonNumber, entry.episode.episodeNumber);
            const detailHref = mediaEpisodeHref(entry.externalId, entry.episode.seasonNumber, entry.episode.episodeNumber);
            const slot = index - offset;
            const edge = slot === 0 ? 'first' : slot === perPage - 1 ? 'last' : null;
            return (
              <div role="listitem" className="nf-cell" key={entry.providerId + ':' + entry.externalId + ':' + entry.episode.seasonNumber + ':' + entry.episode.episodeNumber}>
                <article className={'nf-card nf-landscape' + (edge ? ' is-' + edge : '')}>
                  <div className="nf-card-box">
                    <Link to={href} className="nf-thumb" aria-label={actionLabel + ' ' + entry.title + ', ' + label + ' ' + entry.episode.title}>
                      {image ? <img src={image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" /> : <span className="nf-thumb-fallback">{entry.title}</span>}
                      <span className="nf-thumb-title">{entry.title}</span>
                      <span className="nf-card-progress" aria-hidden="true"><i style={{ width: percent + '%' }} /></span>
                    </Link>
                    <div className="nf-panel">
                      <div className="nf-panel-actions">
                        <Link to={href} className="nf-round solid" aria-label={actionLabel + ' ' + entry.episode.title}><Play size={14} fill="currentColor" aria-hidden="true" /></Link>
                        <Link to={detailHref} className="nf-round" aria-label={'Episode details: ' + entry.title + ' ' + label}><Info size={14} aria-hidden="true" /></Link>
                      </div>
                      <p className="nf-panel-title">{entry.episode.title}</p>
                      <p className="nf-panel-meta"><b>{entry.title}</b><span>{label}</span><span>{percent}% watched</span></p>
                    </div>
                  </div>
                </article>
              </div>
            );
          })}
        </div>
        {pages > 1 && <button type="button" className="nf-handle next" onClick={() => go(1)} aria-label="Next Continue Watching TV episodes"><ChevronRight size={34} aria-hidden="true" /></button>}
      </div>
    </section>
  );
}
