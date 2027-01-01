import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Play, Plus, Star, ThumbsUp } from 'lucide-react';
import { normalizeAnimeList, normalizeAnimeTitle, stripAnimeHtml, type AnimeTitleLite } from '../lib/animeCatalog';
import { readAnimeLocalActivity, toggleAnimeLiked, toggleAnimeSaved, type SavedAnimeEntry } from '../lib/animeLocalActivity';

type EpisodeMetadata = { id: string; number: number; title: string; synopsis?: string; imageUrl?: string; durationSeconds?: number; availableLanguages: string[] };
type EpisodeResponse = { episodes?: EpisodeMetadata[]; total?: number; hasNextPage?: boolean; episodeProvider?: string };

export default function AnimeDetailPage({ id: idProp }: { id?: string } = {}) {
  const params = useParams();
  const id = idProp ?? params.id ?? params.externalId ?? '';
  const [anime, setAnime] = useState<AnimeTitleLite | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const [liked, setLiked] = useState(false);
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
    setLiked(activity.liked.some(item => item.id === id));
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
    const refresh = () => {
      const activity = readAnimeLocalActivity();
      setSaved(activity.saved.some(item => item.id === id));
      setLiked(activity.liked.some(item => item.id === id));
    };
    window.addEventListener('kairo:anime-activity-change', refresh);
    window.addEventListener('storage', refresh);
    return () => { window.removeEventListener('kairo:anime-activity-change', refresh); window.removeEventListener('storage', refresh); };
  }, [id]);

  const synopsis = anime?.description ? stripAnimeHtml(anime.description) : '';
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

  function toggleLike() {
    if (!anime) return;
    const entry: SavedAnimeEntry = {
      id: anime.id, title: anime.title,
      ...(anime.coverImage ? { coverImage: anime.coverImage } : {}),
      ...(anime.bannerImage ? { bannerImage: anime.bannerImage } : {}),
      ...(anime.format ? { format: anime.format } : {}),
      ...((anime.year ?? anime.seasonYear) ? { year: anime.year ?? anime.seasonYear } : {}),
    };
    setLiked(toggleAnimeLiked(entry));
  }

  if (loading) return <div className="nf nf-bleed nf-detail-page kairo-anime-detail-page"><Link to="/browse?genre=anime" className="nf-back"><ArrowLeft size={17}/> Browse Anime</Link><div className="nf-modal"><div className="nf-detail"><div className="nf-detail-hero nf-skel"/><div className="nf-detail-pad"><span className="nf-skel nf-skel-line"/><span className="nf-skel nf-skel-line short"/></div></div></div></div>;
  if (error || !anime) return <div className="nf nf-bleed nf-detail-page kairo-anime-detail-page"><Link to="/browse?genre=anime" className="nf-back"><ArrowLeft size={17}/> Browse Anime</Link><div className="nf-modal"><div className="nf-detail"><div className="nf-detail-pad nf-detail-error" role="alert"><h2>Anime title unavailable</h2><p>{error || 'This title could not be found.'}</p><Link to="/browse?genre=anime" className="nf-btn play">Return to Browse</Link></div></div></div></div>;

  return (
    <div className="nf nf-bleed nf-detail-page kairo-anime-detail-page">
      <Link to="/browse?genre=anime" className="nf-back"><ArrowLeft size={17}/> Browse Anime</Link>
      <div className="nf-modal">
        <div className="nf-detail">
          <div className="nf-detail-hero">
            {(anime.bannerImage || anime.coverImage) && <img src={anime.bannerImage || anime.coverImage} alt="" referrerPolicy="no-referrer"/>}
            <div className="nf-detail-fade"/>
            <div className="nf-detail-head">
              <p className="nf-bb-tag">ANIME · ANIMESCHEDULE</p>
              <h1>{anime.title}</h1>
              {anime.nativeTitle && anime.nativeTitle !== anime.title && <p className="nf-detail-tagline">{anime.nativeTitle}</p>}
              <div className="nf-detail-actions">
                <Link className="nf-btn play" to={'/anime/watch/' + encodeURIComponent(anime.id) + '/1'}><Play size={18} fill="currentColor"/> Watch now</Link>
                <button type="button" className="nf-round big" aria-pressed={saved} aria-label={saved ? 'Remove from My List' : 'Add to My List'} onClick={toggleList}>
                  {saved ? <Check size={20}/> : <Plus size={20}/>}
                </button>
                <button type="button" className="nf-round big" aria-pressed={liked} aria-label={liked ? 'Remove Anime like' : 'Like Anime'} onClick={toggleLike}>
                  <ThumbsUp size={19} fill={liked ? 'currentColor' : 'none'}/>
                </button>
                <span className="nf-box">ANIME</span>
              </div>
            </div>
          </div>

          <div className="nf-detail-pad nf-detail-cols">
            <div className="nf-detail-main">
              <p className="nf-detail-meta">
                {anime.score !== undefined && <b>{Math.round(anime.score)}% rated</b>}
                {anime.year && <span>{anime.year}</span>}
                {anime.season && <span>{anime.season}</span>}
                {anime.format && <span>{anime.format}</span>}
                {anime.status && <span>{anime.status.replaceAll('_',' ').toLowerCase()}</span>}
                {anime.episodes && <span>{anime.episodes} episodes</span>}
              </p>
              <p className="nf-detail-overview">{synopsis || 'Synopsis information is not available for this title.'}</p>
              {anime.genres.length > 0 && <div className="kairo-anime-detail-genres">{anime.genres.map(genre => <span key={genre}>{genre}</span>)}</div>}
              {episodeProvider && <p className="nf-detail-note">Episode metadata: {episodeProvider}</p>}
            </div>
            <dl className="nf-detail-side">
              {anime.nativeTitle && anime.nativeTitle !== anime.title && <div><dt>Native title:</dt><dd>{anime.nativeTitle}</dd></div>}
              {anime.year && <div><dt>Year:</dt><dd>{anime.year}</dd></div>}
              {anime.episodes && <div><dt>Episodes:</dt><dd>{anime.episodes}</dd></div>}
              {anime.format && <div><dt>Format:</dt><dd>{anime.format}</dd></div>}
              {anime.status && <div><dt>Status:</dt><dd>{anime.status.replaceAll('_',' ').toLowerCase()}</dd></div>}
            </dl>
          </div>

          <section className="nf-detail-pad kairo-anime-detail-section" aria-labelledby="kairo-anime-episodes">
            <div className="nf-tv-section-head kairo-anime-detail-section-head">
              <h2 id="kairo-anime-episodes" className="nf-detail-h2">Episodes</h2>
              <span>{episodeTotal || anime.episodes || '—'} episodes</span>
            </div>
            {episodesError && <div className="nf-detail-note" role="alert">{episodesError}</div>}
            {episodesLoading && episodes.length === 0 && <div className="nf-message" role="status">Loading episode guide…</div>}
            {!episodesLoading && !episodesError && episodes.length === 0 && <div className="nf-message">No episode metadata is available from the configured providers.</div>}
            {visibleEpisodes.length > 0 && <ol className="nf-tv-episode-list kairo-anime-episode-list">
              {visibleEpisodes.map(episode => <li key={episode.number}>
                <Link className="nf-tv-episode-row" to={'/anime/watch/' + encodeURIComponent(anime.id) + '/' + episode.number}>
                  <span className="nf-tv-episode-number">{episode.number}</span>
                  <span className="nf-tv-episode-art">
                    {episode.imageUrl || anime.bannerImage || anime.coverImage
                      ? <img src={episode.imageUrl || anime.bannerImage || anime.coverImage} alt="" loading="lazy"/>
                      : <span>No image</span>}
                  </span>
                  <span className="nf-tv-episode-copy">
                    <span className="nf-tv-episode-heading"><b>{episode.title || 'Episode ' + episode.number}</b><small>{episode.durationSeconds ? Math.round(episode.durationSeconds / 60) + ' min' : 'Runtime unavailable'}{episode.availableLanguages?.length ? ' · ' + episode.availableLanguages.map(value => value.toUpperCase()).join(' / ') : ''}</small></span>
                    <span className="nf-tv-episode-overview">{episode.synopsis ? stripAnimeHtml(episode.synopsis) : 'Episode synopsis is not available.'}</span>
                  </span>
                </Link>
              </li>)}
            </ol>}
            <div className="kairo-anime-detail-pagination">
              {episodes.length > 8 && <button className="nf-btn list" type="button" onClick={() => setShowAllEpisodes(value => !value)}>{showAllEpisodes ? 'Show fewer' : 'Show all loaded'}</button>}
              {episodeHasNext && <button className="nf-btn info" type="button" disabled={episodesLoading} onClick={() => {setShowAllEpisodes(true);setEpisodePage(value => value + 1);}}>{episodesLoading ? 'Loading…' : 'Load more episodes'}</button>}
            </div>
          </section>

          {relatedLoading && <div className="nf-detail-pad nf-detail-note" role="status">Loading related Anime…</div>}
          {!relatedLoading && related.length > 0 && <section className="nf-detail-pad kairo-anime-related" aria-labelledby="kairo-related-anime">
            <div className="nf-tv-section-head"><h2 id="kairo-related-anime" className="nf-detail-h2">Related Anime</h2><Link to="/browse?genre=anime">Browse all</Link></div>
            <div className="kairo-home-anime-grid">{related.map(item => <Link className="kairo-home-anime-card" key={item.id} to={'/title/anime/' + encodeURIComponent(item.id)}>
              <span>{item.coverImage ? <img src={item.coverImage} alt="" loading="lazy"/> : <i/>}</span><strong>{item.title}</strong><small>{[item.format,item.year??item.seasonYear].filter(Boolean).join(' · ') || 'Anime'}</small>
            </Link>)}</div>
          </section>}
        </div>
      </div>
    </div>
  );
}
