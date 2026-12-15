import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { hideTvEpisodeProgressFromContinue, type TvEpisodeProgressEntry } from '../lib/tvEpisodeProgress';
import '../styles-netflix.css';

export default function TvEpisodeProgressRail({ items, accountId }: {
  items: TvEpisodeProgressEntry[];
  accountId: string | null;
}) {
  const [visibleItems, setVisibleItems] = useState(items);
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState('');
  useEffect(() => setVisibleItems(items), [items]);

  if (!visibleItems.length) return null;

  const remove = async (entry: TvEpisodeProgressEntry) => {
    const key = entry.showId + ':' + entry.seasonNumber + ':' + entry.episodeNumber;
    if (removing) return;
    setRemoving(key);
    setError('');
    try {
      if (accountId) {
        const response = await fetch(
          '/api/v1/me/tv/progress/' + encodeURIComponent(entry.showId) + '/' +
            entry.seasonNumber + '/' + entry.episodeNumber + '/dismiss',
          { method: 'POST', credentials: 'same-origin', headers: { Accept: 'application/json' } },
        );
        const payload = await response.json().catch(() => null);
        if (!response.ok || !payload?.success) throw new Error(payload?.error?.message ?? 'Could not hide this episode from Continue Watching.');
      }
      hideTvEpisodeProgressFromContinue(accountId, entry.showId, entry.seasonNumber, entry.episodeNumber);
      setVisibleItems(current => current.filter(item =>
        item.showId !== entry.showId || item.seasonNumber !== entry.seasonNumber || item.episodeNumber !== entry.episodeNumber
      ));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not hide this episode from Continue Watching.');
    } finally {
      setRemoving(null);
    }
  };

  return (
    <section className="nf-row nf-tv-progress-row" aria-label="Continue watching TV episodes">
      <div className="nf-row-head"><h2 className="nf-row-title">Continue Watching Episodes</h2></div>
      {error && <p className="nf-detail-note" role="alert">{error}</p>}
      <div className="nf-tv-progress-grid">
        {visibleItems.map(entry => {
          const key = entry.showId + ':' + entry.seasonNumber + ':' + entry.episodeNumber;
          const percent = Math.max(0, Math.min(100, Math.round(
            entry.watchProgress.currentTime / entry.watchProgress.duration * 100,
          )));
          const href = '/movies/tv/' + encodeURIComponent(entry.showId) + '/season/' +
            entry.seasonNumber + '/episode/' + entry.episodeNumber + '/watch';
          return (
            <article className="nf-tv-progress-card" key={key}>
              <Link to={href} className="nf-tv-progress-link" aria-label={'Resume ' + entry.showTitle + ', ' + entry.episodeTitle}>
                <span className="nf-tv-progress-art">
                  {entry.stillUrl || entry.posterUrl
                    ? <img src={entry.stillUrl || entry.posterUrl || undefined} alt="" loading="lazy" referrerPolicy="no-referrer" />
                    : <span>{entry.showTitle}</span>}
                  <span className="nf-tv-progress-bar" aria-hidden="true"><i style={{ width: percent + '%' }} /></span>
                </span>
                <span className="nf-tv-progress-copy">
                  <small>{entry.showTitle}</small>
                  <b>{entry.episodeTitle}</b>
                  <span>Season {entry.seasonNumber} · Episode {entry.episodeNumber}</span>
                </span>
              </Link>
              <button
                type="button"
                className="nf-tv-progress-remove"
                aria-label={'Remove ' + entry.showTitle + ', ' + entry.episodeTitle + ' from Continue Watching'}
                title="Remove from Continue Watching"
                disabled={removing !== null}
                onClick={() => void remove(entry)}
              ><X size={15} aria-hidden="true" /></button>
            </article>
          );
        })}
      </div>
    </section>
  );
}
