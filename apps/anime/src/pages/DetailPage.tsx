import { Link, useParams } from "react-router-dom";
import { AnimeSection } from "../components/AnimeSection";
import { useAnimeData } from "../hooks/useAnimeData";
import { normalizeAnimeDetail, normalizeAnimeList, stripHtml } from "../lib/normalize";
import { PageHeading, RequestState } from "./StateViews";

export function DetailPage() {
  const { id = "" } = useParams(); const validId = /^\d+$/.test(id);
  const request = useAnimeData<unknown>(validId ? `/detail/${encodeURIComponent(id)}` : null);
  const relationRequest = useAnimeData<unknown>(validId ? `/detail/${encodeURIComponent(id)}/relations` : null);
  const recommendationRequest = useAnimeData<unknown>(validId ? `/detail/${encodeURIComponent(id)}/recommendations` : null);
  const anime = normalizeAnimeDetail(request.data);
  const relations = normalizeAnimeList(relationRequest.data).items;
  const recommendations = normalizeAnimeList(recommendationRequest.data).items;
  if (!validId) return <main className="anime-content-page"><PageHeading title="Anime not found" description="Miruro anime pages use numeric AniList identifiers." /></main>;

  return <main className="anime-detail-page"><RequestState loading={request.loading} error={request.error} />
    {anime && <>
      <section className="anime-detail-hero" style={anime.bannerImage ? { backgroundImage: `linear-gradient(90deg, rgba(8,8,10,.98) 0%, rgba(8,8,10,.78) 58%, rgba(8,8,10,.25) 100%), url("${anime.bannerImage}")` } : undefined}>
        <div className="anime-detail-hero__poster">{anime.coverImage&&<img src={anime.coverImage} alt={`${anime.title} poster`} />}</div>
        <div className="anime-detail-hero__info"><span className="anime-eyebrow">ANIME DETAILS</span><h1>{anime.title}</h1>
          {anime.romajiTitle&&anime.romajiTitle!==anime.title&&<p className="anime-detail-romanji">{anime.romajiTitle}</p>}
          <div className="anime-detail-facts">{[anime.format,anime.status,anime.seasonYear,anime.episodes?`${anime.episodes} episodes`:null,anime.score!==undefined?`Score ${Math.round(anime.score)}%`:null].filter(Boolean).map((f)=><span key={String(f)}>{f}</span>)}</div>
          <p className="anime-detail-description">{anime.description?stripHtml(anime.description):"Synopsis not available from the provider."}</p>
          <div className="anime-genre-list">{anime.genres.map((g)=><span key={g}>{g}</span>)}</div>
          <div className="anime-hero__actions"><Link className="anime-button anime-button--primary" to={`/watch/${anime.id}/1`}>Episode guide</Link><Link className="anime-button anime-button--secondary" to="/browse">Browse more</Link></div>
        </div>
      </section>
      <div className="anime-home__sections"><RequestState loading={relationRequest.loading} error={relationRequest.error} empty={!relationRequest.loading&&!relationRequest.error&&!relations.length} emptyText="No related titles are listed."/><AnimeSection title="Related anime" items={relations}/>
        <RequestState loading={recommendationRequest.loading} error={recommendationRequest.error} empty={!recommendationRequest.loading&&!recommendationRequest.error&&!recommendations.length} emptyText="No recommendations are available."/><AnimeSection title="You may also like" items={recommendations}/></div>
    </>}
  </main>;
}
