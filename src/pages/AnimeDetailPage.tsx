import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Clapperboard, ListVideo, Play, Star } from 'lucide-react';
import { normalizeAnimeTitle, stripAnimeHtml, type AnimeTitleLite } from '../lib/animeCatalog';

export default function AnimeDetailPage() {
  const { id = '' } = useParams();
  const [anime, setAnime] = useState<AnimeTitleLite | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setAnime(null);
    setLoading(true);
    setError('');
    fetch('/api/anime/animeschedule/detail/' + encodeURIComponent(id), {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
      cache: 'no-store',
      signal: controller.signal,
    }).then(async response => {
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) throw new Error(payload?.error?.message ?? 'This Anime title could not be loaded.');
      return payload;
    }).then(payload => {
      if (!controller.signal.aborted) {
        const normalized = normalizeAnimeTitle(payload?.data?.media ?? payload?.data?.anime ?? payload?.data);
        if (!normalized) throw new Error('The Anime provider returned an invalid title record.');
        setAnime(normalized);
      }
    }).catch(caught => {
      if (!controller.signal.aborted) setError(caught instanceof Error ? caught.message : 'This Anime title could not be loaded.');
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [id]);

  const synopsis = anime?.description ? stripAnimeHtml(anime.description) : '';
  const facts = anime ? [
    anime.year ?? anime.seasonYear,
    anime.format,
    anime.status?.replaceAll('_', ' ').toLowerCase(),
    anime.episodes ? anime.episodes + ' episodes' : undefined,
  ].filter(Boolean) : [];

  return (
    <article className="kairo-anime-detail">
      {anime?.bannerImage && <div className="kairo-anime-detail-backdrop" style={{ backgroundImage: 'linear-gradient(90deg,rgba(6,7,9,.95),rgba(6,7,9,.6) 53%,rgba(6,7,9,.15)),linear-gradient(0deg,#090a0c,transparent 58%),url("' + anime.bannerImage + '")' }} />}
      <div className="kairo-anime-detail-content">
        <Link to="/browse?genre=anime" className="kairo-anime-detail-back"><ArrowLeft size={16}/> Browse Anime</Link>
        {loading && <div className="kairo-anime-detail-state" role="status">Loading title details…</div>}
        {error && <div className="kairo-anime-detail-state" role="alert"><h1>Title unavailable</h1><p>{error}</p><Link to="/browse?genre=anime">Return to Browse</Link></div>}
        {anime && <>
          <div className="kairo-anime-detail-layout">
            <div className="kairo-anime-detail-poster">
              {anime.coverImage ? <img src={anime.coverImage} alt={anime.title + ' poster'} /> : <span>No artwork</span>}
            </div>
            <div className="kairo-anime-detail-copy">
              <span className="kairo-browse-kicker">ANIME · ANIMESCHEDULE</span>
              <h1>{anime.title}</h1>
              {anime.nativeTitle && anime.nativeTitle !== anime.title && <p className="kairo-anime-detail-native">{anime.nativeTitle}</p>}
              <div className="kairo-anime-detail-facts">
                {facts.map(fact => <span key={String(fact)}>{fact}</span>)}
                {anime.score !== undefined && <span><Star size={13} fill="currentColor"/> {Math.round(anime.score)}%</span>}
              </div>
              {anime.genres.length > 0 && <div className="kairo-anime-detail-genres">{anime.genres.map(genre => <span key={genre}>{genre}</span>)}</div>}
              <p className="kairo-anime-detail-synopsis">{synopsis || 'Synopsis information is not available for this title.'}</p>
              <div className="kairo-anime-detail-actions">
                <Link className="kairo-detail-play" to={'/anime/watch/' + encodeURIComponent(anime.id) + '/1'}><Play size={17} fill="currentColor"/> Watch now</Link>
                <span className="kairo-detail-source"><Clapperboard size={14}/> AnimeSchedule catalogue</span>
              </div>
              <div className="kairo-anime-detail-meta">
                {anime.year && <span><CalendarDays size={14}/> {anime.year}</span>}
                {anime.episodes && <span><ListVideo size={14}/> {anime.episodes} episodes</span>}
              </div>
            </div>
          </div>
        </>}
      </div>
    </article>
  );
}
