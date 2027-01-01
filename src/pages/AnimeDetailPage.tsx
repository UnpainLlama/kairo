import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Check, Clapperboard, ListVideo, Play, Plus, Star } from 'lucide-react';
import { normalizeAnimeList, normalizeAnimeTitle, stripAnimeHtml, type AnimeTitleLite } from '../lib/animeCatalog';
import { readAnimeLocalActivity, toggleAnimeSaved, type SavedAnimeEntry } from '../lib/animeLocalActivity';

type EpisodeMetadata = { id: string; number: number; title: string; synopsis?: string; imageUrl?: string; durationSeconds?: number; availableLanguages: string[] };
type EpisodeResponse = { episodes?: EpisodeMetadata[]; total?: number; hasNextPage?: boolean; episodeProvider?: string };

export default function AnimeDetailPage() {
  const { id = '' } = useParams();
  const [anime, setAnime] = useState<AnimeTitleLite | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [episodes, setEpisodes] = useState<EpisodeMetadata[]>([]);
  const [episodePage, setEpisodePage] = useState(1);
  const [episodeTotal, setEpisodeTotal] = useState(0);
  const [episodeHasNext, setEpisodeHasNext] = useState(false);
  const [episodeProvider, setEpisodeProvider] = useState('');
  const [episodesLoading, setEpisodesLoading] = useState(false);
  const [episodesError, setEpisodesError] = useState('');
  const [showAllEpisodes, setShowAllEpisodes] = useState(false);
  const [related, setRelated] = useState<AnimeTitleLite[]>([]);
  const [relatedLoading, setRelatedLoading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setAnime(null); setLoading(true); setError('');
    fetch('/api/anime/animeschedule/detail/' + encodeURIComponent(id), {
      credentials: 'same-origin', headers: { Accept: 'application/json' }, cache: 'no-store', signal: controller.signal,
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
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [id]);

  useEffect(() => {
    const activity = readAnimeLocalActivity();
    setSaved(activity.saved.some(item => item.id === id));
    setEpisodes([]); setEpisodePage(1); setEpisodeTotal(0); setEpisodeHasNext(false);
    setEpisodesError(''); setShowAllEpisodes(false);
  }, [id]);

  useEffect(() => {
    if (!anime) return;
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(episodePage) });
    setEpisodesLoading(true); setEpisodesError('');
    fetch('/api/anime/episodes/animeschedule/' + encodeURIComponent(anime.id) + '?' + params.toString(), {
      credentials: 'same-origin', headers: { Accept: 'application/json' }, cache: 'no-store', signal: controller.signal,
    }).then(async response => {
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) throw new Error(payload?.error?.message ?? 'Episode information is unavailable.');
      return payload.data as EpisodeResponse;
    }).then(data => {
      if (controller.signal.aborted) return;
      const next = Array.isArray(data?.episodes) ? data.episodes : [];
      setEpisodes(previous => {
        const base = episodePage === 1 ? [] : previous;
        const byNumber = new Map(base.map(item => [item.number, item]));
        next.forEach(item => { if (Number.isSafeInteger(item.number) && item.number > 0) byNumber.set(item.number, item); });
        return [...byNumber.values()].sort((left, right) => left.number - right.number);
      });
      setEpisodeTotal(Number(data?.total) || 0);
      setEpisodeHasNext(data?.hasNextPage === true);
      setEpisodeProvider(data?.episodeProvider ?? '');
    }).catch(caught => {
      if (!controller.signal.aborted) setEpisodesError(caught instanceof Error ? caught.message : 'Episode information is unavailable.');
    }).finally(() => { if (!controller.signal.aborted) setEpisodesLoading(false); });
    return () => controller.abort();
  }, [anime?.id, episodePage]);

  useEffect(() => {
    if (!anime?.genres.length) { setRelated([]); return; }
    const controller = new AbortController();
    const params = new URLSearchParams({ genre: anime.genres[0]!, page: '1', sort: 'POPULARITY_DESC' });
    setRelatedLoading(true);
    fetch('/api/anime/animeschedule/catalogue?' + params.toString(), {
      credentials: 'same-origin', headers: { Accept: 'application/json' }, cache: 'no-store', signal: controller.signal,
    }).then(async response => {
      const payload = await response.json().catch(() => null);
      if (!response.ok || !payload?.success) throw new Error('Related Anime is unavailable.');
      return payload;
    }).then(payload => {
      if (!controller.signal.aborted) setRelated(normalizeAnimeList(payload).items.filter(item => item.id !== anime.id).slice(0, 8));
    }).catch(() => { if (!controller.signal.aborted) setRelated([]); })
      .finally(() => { if (!controller.signal.aborted) setRelatedLoading(false); });
    return () => controller.abort();
  }, [anime?.id, anime?.genres.join('|')]);

  useEffect(() => {
    const refresh = () => setSaved(readAnimeLocalActivity().saved.some(item => item.id === id));
    window.addEventListener('kairo:anime-activity-change', refresh);
    window.addEventListener('storage', refresh);
    return () => { window.removeEventListener('kairo:anime-activity-change', refresh); window.removeEventListener('storage', refresh); };
  }, [id]);

  const synopsis = anime?.description ? stripAnimeHtml(anime.description) : '';
  const facts = anime ? [anime.year ?? anime.seasonYear, anime.season, anime.format, anime.status?.replaceAll('_', ' ').toLowerCase(), anime.episodes ? anime.episodes + ' episodes' : undefined].filter(Boolean) : [];
  const visibleEpisodes = showAllEpisodes ? episodes : episodes.slice(0, 8);

  function toggleList() {
    if (!anime) return;
    const entry: SavedAnimeEntry = {
      id: anime.id, title: anime.title,
      ...(anime.coverImage ? { coverImage: anime.coverImage } : {}),
      ...(anime.bannerImage ? { bannerImage: anime.bannerImage } : {}),
      ...(anime.format ? { format: anime.format } : {}),
      ...((anime.year ?? anime.seasonYear) ? { year: anime.year ?? anime.seasonYear } : {}),
    };
    setSaved(toggleAnimeSaved(entry));
  }

  return (
    <article className="kairo-anime-detail">
      {anime?.bannerImage && <div className="kairo-anime-detail-backdrop" style={{ backgroundImage: 'linear-gradient(90deg,rgba(6,7,9,.95),rgba(6,7,9,.6) 53%,rgba(6,7,9,.15)),linear-gradient(0deg,#090a0c,transparent 58%),url("' + anime.bannerImage + '")' }} />}
      <div className="kairo-anime-detail-content">
        <Link to="/browse?genre=anime" className="kairo-anime-detail-back"><ArrowLeft size={16}/> Browse Anime</Link>
        {loading && <div className="kairo-anime-detail-state" role="status">Loading title details…</div>}
        {error && <div className="kairo-anime-detail-state" role="alert"><h1>Title unavailable</h1><p>{error}</p><Link to="/browse?genre=anime">Return to Browse</Link></div>}
        {anime && <>
          <div className="kairo-anime-detail-layout">
            <div className="kairo-anime-detail-poster">{anime.coverImage ? <img src={anime.coverImage} alt={anime.title + ' poster'} /> : <span>No artwork</span>}</div>
            <div className="kairo-anime-detail-copy">
              <span className="kairo-browse-kicker">ANIME · ANIMESCHEDULE</span><h1>{anime.title}</h1>
              {anime.nativeTitle && anime.nativeTitle !== anime.title && <p className="kairo-anime-detail-native">{anime.nativeTitle}</p>}
              <div className="kairo-anime-detail-facts">{facts.map(fact => <span key={String(fact)}>{fact}</span>)}{anime.score !== undefined && <span><Star size={13} fill="currentColor"/> {Math.round(anime.score)}%</span>}</div>
              {anime.genres.length > 0 && <div className="kairo-anime-detail-genres">{anime.genres.map(genre => <span key={genre}>{genre}</span>)}</div>}
              <p className="kairo-anime-detail-synopsis">{synopsis || 'Synopsis information is not available for this title.'}</p>
              <div className="kairo-anime-detail-actions">
                <Link className="kairo-detail-play" to={'/anime/watch/' + encodeURIComponent(anime.id) + '/1'}><Play size={17} fill="currentColor"/> Watch now</Link>
                <button className="kairo-detail-list" type="button" aria-pressed={saved} onClick={toggleList}>{saved ? <Check size={17}/> : <Plus size={18}/>} {saved ? 'In My List' : 'Add to My List'}</button>
              </div>
              <div className="kairo-anime-detail-meta">{anime.year && <span><CalendarDays size={14}/> {anime.year}</span>}{anime.episodes && <span><ListVideo size={14}/> {anime.episodes} episodes</span>}{episodeProvider && <span>Episode metadata: {episodeProvider}</span>}</div>
            </div>
          </div>
          <section className="kairo-anime-detail-section">
            <div className="kairo-anime-detail-section-head"><div><span className="kairo-browse-kicker">EPISODE GUIDE</span><h2>Episodes</h2></div><span>{episodeTotal || anime.episodes || '—'} episodes</span></div>
            {episodesError && <div className="kairo-anime-detail-state is-error" role="alert">{episodesError}</div>}
            {episodesLoading && episodes.length === 0 && <div className="kairo-anime-detail-state" role="status">Loading episode guide…</div>}
            {!episodesLoading && !episodesError && episodes.length === 0 && <div className="kairo-anime-detail-state">No episode metadata is available from the configured providers.</div>}
            {visibleEpisodes.length > 0 && <div className="kairo-anime-episode-list">{visibleEpisodes.map(episode => <article className="kairo-anime-episode" key={episode.number}>
              <Link className="kairo-anime-episode-art" to={'/anime/watch/' + encodeURIComponent(anime.id) + '/' + episode.number}>
                {episode.imageUrl || anime.bannerImage || anime.coverImage ? <img src={episode.imageUrl || anime.bannerImage || anime.coverImage} alt="" loading="lazy"/> : <span/>}
                <b>EP {episode.number}</b><i><Play size={14} fill="currentColor"/></i>
              </Link>
              <div className="kairo-anime-episode-copy">
                <Link to={'/anime/watch/' + encodeURIComponent(anime.id) + '/' + episode.number}><strong>{episode.title || 'Episode ' + episode.number}</strong></Link>
                {episode.synopsis && <small>{stripAnimeHtml(episode.synopsis)}</small>}
                <span>{episode.durationSeconds ? Math.round(episode.durationSeconds / 60) + ' min' : ''}{episode.availableLanguages?.length ? ' · ' + episode.availableLanguages.map(value => value.toUpperCase()).join(' / ') : ''}</span>
              </div>
            </article>)}</div>}
            {episodes.length > 8 && <button className="kairo-anime-detail-more" type="button" onClick={() => setShowAllEpisodes(value => !value)}>{showAllEpisodes ? 'Show fewer episodes' : 'Show all loaded episodes'}</button>}
            {episodeHasNext && <button className="kairo-anime-detail-more" type="button" disabled={episodesLoading} onClick={() => {setShowAllEpisodes(true);setEpisodePage(value => value + 1);}}>{episodesLoading ? 'Loading…' : 'Load more episodes'}</button>}
          </section>
          {relatedLoading && <div className="kairo-anime-related-loading" role="status">Loading related Anime…</div>}
          {!relatedLoading && related.length > 0 && <section className="kairo-anime-detail-section">
            <div className="kairo-anime-detail-section-head"><div><span className="kairo-browse-kicker">MORE TO DISCOVER</span><h2>Related Anime</h2></div><Link to="/browse?genre=anime">Browse all</Link></div>
            <div className="kairo-home-anime-grid">{related.map(item => <Link className="kairo-home-anime-card" key={item.id} to={'/title/anime/' + encodeURIComponent(item.id)}><span>{item.coverImage ? <img src={item.coverImage} alt="" loading="lazy"/> : <i/>}</span><strong>{item.title}</strong><small>{[item.format,item.year??item.seasonYear].filter(Boolean).join(' · ') || 'Anime'}</small></Link>)}</div>
          </section>}
        </>}
      </div>
    </article>
  );
}
