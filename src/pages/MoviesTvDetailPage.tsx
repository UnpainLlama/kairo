import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError, apiGet } from '../lib/api';
import type { MediaDetail } from '../lib/media';
import { mediaYear } from '../lib/media';
import '../styles-netflix.css';

function dateLabel(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isNaN(date.getTime()) ? null : date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export default function MoviesTvDetailPage() {
  const { externalId = '' } = useParams();
  const [detail, setDetail] = useState<MediaDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ApiError | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    apiGet<MediaDetail>('/media/tv/' + encodeURIComponent(externalId), controller.signal)
      .then(result => { if (!controller.signal.aborted) setDetail(result); })
      .catch(caught => {
        if (controller.signal.aborted || (caught instanceof DOMException && caught.name === 'AbortError')) return;
        setError(caught instanceof ApiError ? caught : new ApiError(0, 'MEDIA_UNAVAILABLE', 'Could not load this TV show.'));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [externalId, retry]);

  if (loading) return <div className="nf nf-detail-page"><div className="nf-modal"><div className="nf-detail-hero nf-skel" /></div></div>;
  if (error || !detail) return <div className="nf nf-detail-page"><Link to="/tv-shows" className="nf-back">Back to TV Shows</Link><div className="nf-detail-error"><h2>TV show unavailable</h2><p>{error?.message ?? 'This TV show could not be found.'}</p><button type="button" className="nf-btn play" onClick={() => setRetry(value => value + 1)}>Try again</button></div></div>;

  const year=mediaYear(detail);
  const firstAirDate=dateLabel(detail.releaseDate);
  const creators=detail.crew.filter(person=>/creator|writer/i.test(person.job??'')||/writing/i.test(person.department??'')).slice(0,4);
  return <div className="nf nf-detail-page">
    <Link to="/tv-shows" className="nf-back">Back to TV Shows</Link>
    <article className="nf-modal"><div className="nf-detail">
      <div className="nf-detail-hero">
        {detail.backdropUrl&&<img src={detail.backdropUrl} alt="" referrerPolicy="no-referrer"/>}
        <div className="nf-detail-fade"/>
        <div className="nf-detail-head"><p className="nf-bb-tag">TV SHOW</p><h1>{detail.title}</h1><div className="nf-detail-actions"><span className="nf-box">TV SHOW</span></div></div>
      </div>
      <div className="nf-detail-pad"><div className="nf-detail-cols"><div>
        <div className="nf-detail-meta">{detail.voteAverage!==null&&detail.voteAverage>0&&<b>{Math.round(detail.voteAverage*10)}% match</b>}{year&&<span>{year}</span>}{detail.status&&<span>{detail.status}</span>}{detail.numberOfSeasons!==null&&<span>{detail.numberOfSeasons} Seasons</span>}{detail.numberOfEpisodes!==null&&<span>{detail.numberOfEpisodes} Episodes</span>}</div>
        {detail.tagline&&<p className="nf-detail-tagline">{detail.tagline}</p>}
        <p className="nf-detail-overview">{detail.overview||'No synopsis is available yet.'}</p>
      </div><dl className="nf-detail-side">
        {firstAirDate&&<div><dt>First aired: </dt><dd>{firstAirDate}</dd></div>}
        {detail.episodeRuntimeMinutes&&<div><dt>Episode runtime: </dt><dd>{detail.episodeRuntimeMinutes} min</dd></div>}
        {detail.genres.length>0&&<div><dt>Genres: </dt><dd>{detail.genres.map(g=>g.name).join(', ')}</dd></div>}
        {creators.length>0&&<div><dt>Created by: </dt><dd>{creators.map(p=>p.name).join(', ')}</dd></div>}
      </dl></div>
      {detail.seasons.length>0&&<section><h2 className="nf-detail-h2">Seasons</h2><ul className="nf-tv-episode-list">{detail.seasons.map(s=><li key={s.seasonNumber}><div className="nf-tv-episode-row"><span className="nf-tv-episode-number">{s.seasonNumber}</span><span className="nf-tv-episode-art">{s.posterUrl?<img src={s.posterUrl} alt="" loading="lazy" referrerPolicy="no-referrer"/>:<span>Season</span>}</span><span className="nf-tv-episode-copy"><span className="nf-tv-episode-heading"><b>{s.name}</b><small>{s.episodeCount} episodes</small></span><span className="nf-tv-episode-overview">{s.overview}</span></span></div></li>)}</ul></section>}
      <section className="nf-about"><h2 className="nf-detail-h2">About <b>{detail.title}</b></h2><div><dt>Original title: </dt><dd>{detail.originalTitle}</dd></div>{detail.originalLanguage&&<div><dt>Original language: </dt><dd>{detail.originalLanguage.toUpperCase()}</dd></div>}{detail.productionCountries.length>0&&<div><dt>Production countries: </dt><dd>{detail.productionCountries.map(c=>c.name).join(', ')}</dd></div>}{detail.homepageUrl&&<div><dt>Official site: </dt><dd><a href={detail.homepageUrl} target="_blank" rel="noreferrer">Open website</a></dd></div>}</section>
      </div>
    </div></article>
  </div>;
}
