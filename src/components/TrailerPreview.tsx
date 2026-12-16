import { useState } from 'react';
import type { MediaTrailer } from '../lib/media';

export default function TrailerPreview({ title, trailers }: { title: string; trailers: MediaTrailer[] }) {
  const [active, setActive] = useState<MediaTrailer | null>(null);
  if (!trailers.length) return null;
  return (
    <section className="nf-detail-pad nf-trailers" aria-labelledby="nf-trailers-title">
      <h2 id="nf-trailers-title" className="nf-detail-h2">Trailers and clips</h2>
      <div className="nf-trailer-list">
        {trailers.map(trailer => (
          <button type="button" className="nf-trailer-card" key={trailer.id} onClick={() => setActive(trailer)}>
            <span className="nf-trailer-play" aria-hidden="true">▶</span>
            <span><b>{trailer.name}</b><small>{trailer.official ? 'Official' : 'YouTube'} · {trailer.type}</small></span>
          </button>
        ))}
      </div>
      {active && (
        <div className="nf-trailer-overlay" role="dialog" aria-modal="true" aria-label={title + ' ' + active.name} onMouseDown={event => { if (event.target === event.currentTarget) setActive(null); }}>
          <div className="nf-trailer-dialog">
            <div className="nf-trailer-dialog-head"><b>{active.name}</b><button type="button" onClick={() => setActive(null)} aria-label="Close trailer">Close</button></div>
            <div className="nf-trailer-video">
              <iframe
                src={'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(active.key) + '?autoplay=1&rel=0'}
                title={title + ' — ' + active.name}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                referrerPolicy="strict-origin-when-cross-origin"
                allowFullScreen
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
