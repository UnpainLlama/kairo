import { Link, useParams } from "react-router-dom";
import { useAnimeData } from "../hooks/useAnimeData";
import { normalizeAnimeDetail, stripHtml } from "../lib/normalize";
import { PageHeading, RequestState } from "./StateViews";

export function DetailPage() {
  const { id = "" } = useParams();
  const validId = /^\d+$/.test(id);
  const request = useAnimeData<unknown>(validId ? `/detail/${encodeURIComponent(id)}` : null);
  const anime = normalizeAnimeDetail(request.data);

  if (!validId) {
    return <main className="anime-content-page"><PageHeading title="Anime not found" description="Kitsu anime pages use numeric Kitsu identifiers." /></main>;
  }

  return <main className="anime-detail-page"><RequestState loading={request.loading} error={request.error} />
    {anime && <>
      <section className="anime-detail-hero" style={anime.bannerImage ? { backgroundImage: `linear-gradient(90deg, rgba(8,8,10,.98) 0%, rgba(8,8,10,.78) 58%, rgba(8,8,10,.25) 100%), url("${anime.bannerImage}")` } : undefined}>
        <div className="anime-detail-hero__poster">{anime.coverImage && <img src={anime.coverImage} alt={`${anime.title} poster`} />}</div>
        <div className="anime-detail-hero__info"><span className="anime-eyebrow">ANIME DETAILS · KITSU</span><h1>{anime.title}</h1>
          {anime.romajiTitle && anime.romajiTitle !== anime.title && <p className="anime-detail-romanji">{anime.romajiTitle}</p>}
          <div className="anime-detail-facts">{[anime.format, anime.status, anime.seasonYear, anime.episodes ? `${anime.episodes} episodes` : null, anime.score !== undefined ? `Score ${Math.round(anime.score)}%` : null].filter(Boolean).map((fact) => <span key={String(fact)}>{fact}</span>)}</div>
          <p className="anime-detail-description">{anime.description ? stripHtml(anime.description) : "Synopsis not available from Kitsu."}</p>
          <div className="anime-genre-list">{anime.genres.map((genre) => <span key={genre}>{genre}</span>)}</div>
          <div className="anime-hero__actions">
            {anime.anilistId
              ? <Link className="anime-button anime-button--primary" to={`/watch/${anime.id}/1?anilistId=${encodeURIComponent(anime.anilistId)}`}>Episode guide</Link>
              : <span className="anime-button anime-button--secondary" aria-disabled="true" title="No AniList cross-reference is available for this title">Episode guide unavailable</span>}
            <Link className="anime-button anime-button--secondary" to="/browse">Browse more</Link>
            {anime.siteUrl && <a className="anime-button anime-button--secondary" href={anime.siteUrl} target="_blank" rel="noreferrer">Kitsu page</a>}
          </div>
          {anime.mappingSource && <p className="anime-note">ID mapping source: {anime.mappingSource === "kitsu+arm" ? "Kitsu + ARM" : anime.mappingSource.toUpperCase()}</p>}
          {!anime.anilistId && <p className="anime-note">No AniList compatibility ID was found in Kitsu or ARM, so the current Miruro episode lookup is unavailable for this title.</p>}
        </div>
      </section>
    </>}
  </main>;
}
