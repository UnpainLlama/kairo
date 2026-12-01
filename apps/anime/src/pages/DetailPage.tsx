import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Clapperboard, ExternalLink, Play, Star } from "lucide-react";
import { AnimeCard } from "../components/AnimeCard";
import { useAnimeData } from "../hooks/useAnimeData";
import { normalizeAnimeDetail, normalizeAnimeList, stripHtml } from "../lib/normalize";
import { PageHeading, RequestState } from "./StateViews";

type Row = Record<string, unknown>;
function row(value: unknown): Row | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Row : null;
}
const str = (value: unknown) => typeof value === "string" ? value : "";

export function DetailPage() {
  const { id = "" } = useParams();
  const legacyKitsuId = /^\d+$/.test(id);
  const detailPath = !id
    ? null
    : legacyKitsuId
      ? "/detail/" + encodeURIComponent(id)
      : "/animeschedule/detail/" + encodeURIComponent(id);

  const request = useAnimeData<unknown>(detailPath);
  const anime = normalizeAnimeDetail(request.data);
  const episodePath = anime
    ? legacyKitsuId
      ? "/episodes/" + encodeURIComponent(id)
      : "/episodes/animeschedule/" + encodeURIComponent(id)
    : null;
  const episodeRequest = useAnimeData<unknown>(episodePath);
  const episodeData = row(episodeRequest.data);
  const providerEpisodes = Array.isArray(episodeData?.episodes)
    ? episodeData.episodes.map(row).filter((item): item is Row => item !== null)
    : [];
  const providerMaxEpisode = providerEpisodes.reduce((maximum, item) => {
    const number = Number(item.number);
    return Number.isSafeInteger(number) && number > maximum ? number : maximum;
  }, 0);
  const episodeCount = Math.min(500, Math.max(Math.floor(anime?.episodes ?? 0), providerMaxEpisode));
  const episodes: Row[] = Array.from({ length: episodeCount }, (_, index) => {
    const number = index + 1;
    const matched = providerEpisodes.find((item) => Number(item.number) === number);
    return {
      ...(matched ?? {}),
      id: str(matched?.id) || "episode-" + number,
      number,
      title: str(matched?.title) || "Episode " + number,
    };
  });
  const genre = anime?.genres[0];
  const relatedRequest = useAnimeData<unknown>(
    genre && anime
      ? "/animeschedule/catalogue?" + new URLSearchParams({ genre, page: "1" }).toString()
      : null,
  );
  const related = normalizeAnimeList(relatedRequest.data).items.filter((item) => item.id !== id).slice(0, 6);

  const facts: [string, string][] = [];
  if (anime?.format) facts.push(["Format", anime.format]);
  if (anime?.status) facts.push(["Status", anime.status.replaceAll("_", " ")]);
  if (anime?.season || anime?.seasonYear) facts.push(["Season", [anime.season, anime.seasonYear].filter(Boolean).join(" ")]);
  if (anime?.episodes !== undefined && anime.episodes > 0) facts.push(["Episodes", String(anime.episodes)]);
  if (anime?.duration) facts.push(["Duration", anime.duration + " min"]);
  if (anime?.score !== undefined) facts.push([legacyKitsuId ? "Kitsu score" : "AnimeSchedule score", Math.round(anime.score) + "%"]);
  if (anime?.popularity) facts.push(["Tracked by", anime.popularity.toLocaleString() + " users"]);

  return (
    <main className="anime-detail-page">
      <div className="anime-detail-back"><Link to="/browse/trending"><ArrowLeft size={14} /> Back to discovery</Link></div>
      <RequestState loading={request.loading} error={request.error} />
      {!request.loading && !request.error && !anime && <PageHeading title="Anime not found" description="This title could not be loaded from the catalogue." />}
      {anime && <>
        <section className="anime-detail-hero" style={anime.bannerImage ? { backgroundImage: "linear-gradient(90deg, rgba(7,9,13,.98) 0%, rgba(7,9,13,.9) 48%, rgba(7,9,13,.34) 100%), url(\"" + anime.bannerImage + "\")" } : undefined}>
          <div className="anime-detail-hero__poster">{anime.coverImage ? <img src={anime.coverImage} alt={anime.title + " poster"} fetchPriority="high" decoding="async" /> : <span>No artwork</span>}</div>
          <div className="anime-detail-hero__info">
            <span className="anime-eyebrow">KAIRO ANIME · {legacyKitsuId ? "LEGACY KITSU RECORD" : "ANIMESCHEDULE CATALOGUE"}</span>
            <h1>{anime.title}</h1>
            {(anime.romajiTitle || anime.nativeTitle) && <p className="anime-detail-romanji">{[anime.romajiTitle, anime.nativeTitle].filter((value) => value && value !== anime.title).join(" · ")}</p>}
            <div className="anime-detail-facts">
              {anime.status && <span className="anime-status-pill"><i /> {anime.status.replaceAll("_", " ")}</span>}
              {anime.format && <span>{anime.format}</span>}
              {anime.season && <span>{anime.season.toLowerCase()} {anime.seasonYear}</span>}
              {anime.duration && <span>{anime.duration} min / ep</span>}
              {anime.score !== undefined && <span><Star size={12} fill="currentColor" /> {Math.round(anime.score)}%</span>}
            </div>
            <p className="anime-detail-description">{anime.description ? stripHtml(anime.description) : "Synopsis not available from the catalogue."}</p>
            <div className="anime-genre-list">{anime.genres.map((value) => <span key={value}>{value}</span>)}</div>
            <div className="anime-hero__actions">
              <Link className="anime-button anime-button--primary" to={"/watch/" + encodeURIComponent(anime.id) + "/" + (episodes[0]?.number ?? 1)}><Play size={15} fill="currentColor" /> Watch now</Link>
              {anime.siteUrl && <a className="anime-button anime-button--secondary" href={anime.siteUrl} target="_blank" rel="noreferrer">{legacyKitsuId ? "Kitsu details" : "AnimeSchedule details"} <ExternalLink size={13} /></a>}
            </div>
            {anime.mappingSource && <p className="anime-note">Catalogue identity: {anime.mappingSource === "animeschedule" ? "AnimeSchedule route" : anime.mappingSource === "kitsu+arm" ? "Kitsu + ARM" : anime.mappingSource.toUpperCase()}</p>}
          </div>
        </section>

        <div className="anime-detail-layout">
          <div className="anime-detail-main">
            <section className="anime-detail-block">
              <div className="anime-block-heading"><div><span>THE STORY</span><h2>Synopsis</h2></div></div>
              <p>{anime.description ? stripHtml(anime.description) : "No synopsis is available for this title."}</p>
            </section>
            <section className="anime-detail-block anime-episodes-block">
              <div className="anime-block-heading"><div><span>WATCH THE SERIES</span><h2>Episodes</h2></div><span className="anime-block-count">{episodes.length ? episodes.length + " available" : "Provider list"}</span></div>
              <div className="anime-provider-label"><Clapperboard size={14} /> Playback sources
                {anime.malId && <span>MEGAVID · PRIMARY · SUB / DUB</span>}
                {str(episodeData?.mediaId) && <span>ANIMEPARADISE · ALTERNATE · SUB</span>}
                {!anime.malId && !str(episodeData?.mediaId) && <span>NO SOURCE MATCH</span>}
              </div>
              {!episodeCount && <RequestState loading={episodeRequest.loading} error={anime.malId ? undefined : episodeRequest.error} empty={!episodeRequest.loading && !episodeRequest.error} emptyText="No episode list was matched by either playback source." />}
              {episodeRequest.error && anime.malId && <p className="anime-note">AnimeParadise is unavailable for this title right now; Megavid remains available by MAL ID.</p>}
              {episodes.length > 0 && <div className="anime-episode-grid">{episodes.map((episode) => {
                const number = Number(episode.number);
                return <Link className="anime-detail-episode" key={str(episode.id) || number} to={"/watch/" + encodeURIComponent(anime.id) + "/" + number}>
                  <span className="anime-detail-episode__number">{String(number).padStart(2, "0")}</span>
                  <span className="anime-detail-episode__copy"><strong>{str(episode.title) || "Episode " + number}</strong><small>Episode {number}</small></span>
                  <Play size={15} />
                </Link>;
              })}</div>}
              <p className="anime-note">Catalogue details and MAL mappings come from AnimeSchedule. Megavid is the primary Sub/Dub player; AnimeParadise is an additional Sub source when an episode match is available.</p>
            </section>
            {related.length > 0 && <section className="anime-detail-block"><div className="anime-block-heading"><div><span>YOU MAY ALSO LIKE</span><h2>Related titles</h2></div></div><div className="anime-poster-grid anime-poster-grid--related">{related.map((item) => <AnimeCard key={item.id} anime={item} />)}</div></section>}
          </div>
          <aside className="anime-detail-aside">
            <section className="anime-about-card">
              <div className="anime-block-heading"><div><span>CATALOGUE INFORMATION</span><h2>About this anime</h2></div></div>
              <dl>{facts.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
              {anime.siteUrl && <a className="anime-about-external" href={anime.siteUrl} target="_blank" rel="noreferrer">Open catalogue page <ExternalLink size={13} /></a>}
              <div className="anime-about-mappings"><span>External IDs</span>
                {anime.malId && <a href={"https://myanimelist.net/anime/" + anime.malId} target="_blank" rel="noreferrer">MyAnimeList <ExternalLink size={11} /></a>}
                {anime.anidbId && <a href={"https://anidb.net/anime/" + anime.anidbId} target="_blank" rel="noreferrer">AniDB <ExternalLink size={11} /></a>}
                {!anime.malId && !anime.anidbId && <small>No public external IDs</small>}
              </div>
            </section>
          </aside>
        </div>
      </>}
    </main>
  );
}
