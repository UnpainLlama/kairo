import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowRight, Bookmark, CalendarDays, Check, ChevronDown, ChevronRight,
  Clapperboard, ExternalLink, ListVideo, Play, Plus, Star, Users,
} from "lucide-react";
import { AnimeCard } from "../components/AnimeCard";
import { useAnimeData } from "../hooks/useAnimeData";
import { normalizeAnimeDetail, normalizeAnimeList, stripHtml } from "../lib/normalize";
import { isAnimeSaved, toggleSavedAnime } from "../lib/watchHistory";
import { PageHeading, RequestState } from "./StateViews";

type Row = Record<string, unknown>;
function row(value: unknown): Row | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Row : null;
}
const str = (value: unknown) => typeof value === "string" ? value : "";

function DetailSidePanel({ title, items, loading, to }: {
  title: string; items: ReturnType<typeof normalizeAnimeList>["items"]; loading: boolean; to: string;
}) {
  return (
    <section className="miruro-detail-side-panel">
      <div className="miruro-detail-side-panel__heading">
        <h2><ChevronRight size={14} />{title}</h2>
        <Link to={to} aria-label={"View all " + title}><ArrowRight size={14} /></Link>
      </div>
      {loading ? <div className="miruro-detail-side-skeletons">{Array.from({ length: 4 }, (_, index) => <div className="miruro-detail-side-skeleton" key={index} />)}</div>
        : items.length ? <div className="miruro-detail-side-list">
          {items.slice(0, 5).map((item) => (
            <Link to={"/" + encodeURIComponent(item.id)} key={item.id} className="miruro-detail-side-item">
              <span className="miruro-detail-side-item__poster">{item.coverImage && <img src={item.coverImage} alt="" loading="lazy" />}</span>
              <span className="miruro-detail-side-item__copy">
                <strong><i className="anime-status-dot is-live" />{item.title}</strong>
                <small>{[item.format, item.year ?? item.seasonYear].filter(Boolean).join(" · ") || "Anime"}</small>
              </span>
            </Link>
          ))}
        </div> : <p className="miruro-detail-side-empty">No related titles are available.</p>}
    </section>
  );
}

export function DetailPage() {
  const { id = "" } = useParams();
  const legacyKitsuId = /^\\d+$/.test(id);
  const detailPath = !id
    ? null
    : legacyKitsuId
      ? "/detail/" + encodeURIComponent(id)
      : "/animeschedule/detail/" + encodeURIComponent(id);

  const request = useAnimeData<unknown>(detailPath);
  const anime = useMemo(() => normalizeAnimeDetail(request.data), [request.data]);
  const episodePath = anime
    ? legacyKitsuId
      ? "/episodes/" + encodeURIComponent(id)
      : "/episodes/animeschedule/" + encodeURIComponent(id)
    : null;
  const episodeRequest = useAnimeData<unknown>(episodePath);
  const episodeData = row(episodeRequest.data);
  const providerEpisodes = useMemo(() => Array.isArray(episodeData?.episodes)
    ? episodeData.episodes.map(row).filter((item): item is Row => item !== null)
    : [], [episodeData?.episodes]);
  const providerMaxEpisode = providerEpisodes.reduce((maximum, item) => {
    const number = Number(item.number);
    return Number.isSafeInteger(number) && number > maximum ? number : maximum;
  }, 0);
  const episodeCount = Math.min(500, Math.max(Math.floor(anime?.episodes ?? 0), providerMaxEpisode));
  const [showAllEpisodes, setShowAllEpisodes] = useState(false);
  const [saved, setSaved] = useState(false);
  const relatedGenre = anime?.genres[0];
  const moreLikeGenre = anime?.genres[1] ?? anime?.genres[0];
  const relatedRequest = useAnimeData<unknown>(
    anime && relatedGenre
      ? "/animeschedule/catalogue?" + new URLSearchParams({ genre: relatedGenre, page: "1", sort: "POPULARITY_DESC" }).toString()
      : null,
  );
  const moreLikeRequest = useAnimeData<unknown>(
    anime && moreLikeGenre
      ? "/animeschedule/catalogue?" + new URLSearchParams({
        genre: moreLikeGenre,
        page: anime.genres.length > 1 ? "1" : "2",
        sort: "POPULARITY_DESC",
      }).toString()
      : null,
  );
  const related = useMemo(
    () => normalizeAnimeList(relatedRequest.data).items.filter((item) => item.id !== id).slice(0, 3),
    [relatedRequest.data, id],
  );
  const moreLike = useMemo(() => {
    const excluded = new Set([id, ...related.map((item) => item.id)]);
    return normalizeAnimeList(moreLikeRequest.data).items.filter((item) => !excluded.has(item.id)).slice(0, 8);
  }, [moreLikeRequest.data, id, related]);

  useEffect(() => {
    setSaved(anime ? isAnimeSaved(anime.id) : false);
    setShowAllEpisodes(false);
  }, [anime?.id]);

  const facts: [string, string][] = [];
  if (anime?.format) facts.push(["Type", anime.format]);
  if (anime?.status) facts.push(["Status", anime.status.replaceAll("_", " ").toLowerCase()]);
  if (anime?.season || anime?.seasonYear) facts.push(["Season", [anime.season, anime.seasonYear].filter(Boolean).join(" ")]);
  if (anime?.episodes !== undefined && anime.episodes > 0) facts.push(["Episodes", String(anime.episodes)]);
  if (anime?.duration) facts.push(["Duration", anime.duration + " min"]);
  if (anime?.year) facts.push(["Aired", String(anime.year)]);
  if (anime?.countryOfOrigin) facts.push(["Country", anime.countryOfOrigin]);
  if (anime?.score !== undefined) facts.push(["AnimeSchedule score", Math.round(anime.score) + "%"]);
  if (anime?.popularity) facts.push(["Popularity", anime.popularity.toLocaleString() + " users"]);
  if (anime?.studios.length) facts.push(["Studios", anime.studios.join(", ")]);

  const showEpisodes = showAllEpisodes ? episodeCount : Math.min(episodeCount, 8);
  const episodeRows = Array.from({ length: showEpisodes }, (_, index) => {
    const number = index + 1;
    const match = providerEpisodes.find((item) => Number(item.number) === number);
    return {
      id: str(match?.id) || "episode-" + number,
      number,
      title: str(match?.title) || "Episode " + number,
    };
  });

  function saveAnime() {
    if (!anime) return;
    setSaved(toggleSavedAnime(anime));
  }

  return (
    <main className="anime-detail-page miruro-detail-page">
      <RequestState loading={request.loading} error={request.error} />
      {!request.loading && !request.error && !anime && <PageHeading title="Anime not found" description="This title could not be loaded from the catalogue." />}
      {anime && <>
        <section className="miruro-detail-hero" style={anime.bannerImage ? {
          backgroundImage: "linear-gradient(90deg,rgba(8,8,8,.94) 0%,rgba(8,8,8,.82) 42%,rgba(8,8,8,.42) 100%), linear-gradient(0deg,#080808 0%,transparent 45%), url(\"" + anime.bannerImage + "\")",
        } : undefined}>
          <div className="miruro-detail-hero__poster">
            {anime.coverImage ? <img src={anime.coverImage} alt={anime.title + " poster"} fetchPriority="high" decoding="async" /> : <span>No artwork</span>}
          </div>
          <div className="miruro-detail-hero__copy">
            <h1>{anime.title}</h1>
            {anime.nativeTitle && anime.nativeTitle !== anime.title && <p className="miruro-detail-hero__native">{anime.nativeTitle}</p>}
            <div className="miruro-detail-hero__metadata">
              {anime.status && <span className="miruro-detail-status"><i />{anime.status.replaceAll("_", " ").toLowerCase()}</span>}
              {anime.format && <span><Clapperboard size={11} />{anime.format}</span>}
              {anime.season && <span><CalendarDays size={11} />{anime.season.toLowerCase()} {anime.seasonYear}</span>}
              {anime.duration && <span>{anime.duration} min</span>}
            </div>
            <div className="miruro-detail-hero__actions">
              <Link className="miruro-action-primary" to={"/watch/" + encodeURIComponent(anime.id) + "/1"}><Play size={15} fill="currentColor" />Watch Now</Link>
              <button className="miruro-action-secondary" type="button" onClick={saveAnime}>
                {saved ? <Check size={14} /> : <Plus size={15} />}{saved ? "In My List" : "Add to List"}
              </button>
            </div>
            <div className="miruro-detail-synopsis">
              <strong>Synopsis</strong>
              <p>{anime.description ? stripHtml(anime.description) : "Synopsis not available from AnimeSchedule."}</p>
              {anime.description && <span>AnimeSchedule catalogue</span>}
            </div>
          </div>
        </section>

        <section className="miruro-detail-episodes">
          <div className="miruro-detail-section-heading">
            <h2>Episodes</h2>
            <span>{episodeCount || "—"} {episodeCount === 1 ? "episode" : "episodes"}</span>
          </div>
          <RequestState loading={episodeRequest.loading && !anime.malId && episodeCount === 0} error={!anime.malId ? episodeRequest.error : null} />
          {episodeRows.length ? <div className="miruro-detail-episode-grid">
            {episodeRows.map((episode) => (
              <Link to={"/watch/" + encodeURIComponent(anime.id) + "/" + episode.number} className="miruro-detail-episode" key={episode.id}>
                <span className="miruro-detail-episode__art">
                  {anime.bannerImage || anime.coverImage ? <img src={anime.bannerImage || anime.coverImage} alt="" loading="lazy" /> : null}
                  <b>EP {episode.number}</b>
                  <i><Play size={15} fill="currentColor" /></i>
                  {anime.duration && <small>{anime.duration}m</small>}
                </span>
                <strong>{episode.title}</strong>
              </Link>
            ))}
          </div> : <p className="miruro-detail-empty">Episode information is not available for this title yet.</p>}
          {episodeCount > 8 && <button className="miruro-detail-show-all" type="button" onClick={() => setShowAllEpisodes((value) => !value)}>
            {showAllEpisodes ? "Show fewer episodes" : "Show all " + episodeCount + " episodes"}<ChevronDown size={13} />
          </button>}
        </section>

        <div className="miruro-detail-lower">
          <aside className="miruro-detail-about">
            <section className="miruro-about-card">
              <div className="miruro-detail-section-heading"><h2>About this anime</h2></div>
              <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
              {anime.genres.length > 0 && <div className="miruro-detail-taxonomy">
                <h3>Genres</h3><div>{anime.genres.map((genre) => <span key={genre}>{genre}</span>)}</div>
              </div>}
              {anime.malId || anime.anidbId || anime.siteUrl ? <div className="miruro-detail-external">
                <h3>External links</h3>
                {anime.siteUrl && <a href={anime.siteUrl} target="_blank" rel="noreferrer">AnimeSchedule <ExternalLink size={11} /></a>}
                {anime.malId && <a href={"https://myanimelist.net/anime/" + anime.malId} target="_blank" rel="noreferrer">MyAnimeList <ExternalLink size={11} /></a>}
                {anime.anidbId && <a href={"https://anidb.net/anime/" + anime.anidbId} target="_blank" rel="noreferrer">AniDB <ExternalLink size={11} /></a>}
              </div> : null}
            </section>
          </aside>
          <section className="miruro-detail-related">
            <div className="miruro-detail-section-heading">
              <div><h2>Related</h2><p>Titles sharing a genre with {anime.title}</p></div>
              <span>{related.length} entries</span>
            </div>
            {relatedRequest.loading ? <div className="miruro-detail-related-skeletons">{Array.from({ length: 3 }, (_, index) => <span key={index} />)}</div>
              : related.length ? <div className="miruro-detail-related-grid">{related.map((item) => <AnimeCard key={item.id} anime={item} />)}</div>
                : <p className="miruro-detail-empty">No related titles are available yet.</p>}
          </section>
        </div>

        {moreLike.length > 0 && <section className="miruro-detail-more">
          <div className="miruro-detail-section-heading"><h2>More like this</h2><Link to="/browse/trending">Explore more <ArrowRight size={13} /></Link></div>
          <div className="miruro-detail-more-track">{moreLike.map((item) => <AnimeCard key={item.id} anime={item} />)}</div>
        </section>}

        <div className="miruro-detail-footnote">
          <span><Users size={12} /> {anime.popularity ? anime.popularity.toLocaleString() + " users track this title" : "Anime catalogue information"}</span>
          <span>Anime data by <a href="https://animeschedule.net" target="_blank" rel="noreferrer">AnimeSchedule</a></span>
        </div>
      </>}
    </main>
  );
}
