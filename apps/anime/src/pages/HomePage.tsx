import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, Clapperboard, Info, ListVideo, Play, Plus, Star } from "lucide-react";
import { useAnimeData } from "../hooks/useAnimeData";
import { resolveScheduleTimeZone, saveAnimePreferences, useAnimePreferences } from "../lib/preferences";
import { RequestState } from "./StateViews";
import { normalizeAnimeDetail, normalizeAnimeList, normalizeLatestEpisodeFeed, stripHtml } from "../lib/normalize";
import type { AnimeEpisodeRelease, AnimeTitle } from "../lib/types";
import { isAnimeSaved, toggleSavedAnime } from "../lib/watchHistory";

function SidePanel({ title, items, loading, to, icon: Icon }: {
  title: string; items: AnimeTitle[]; loading?: boolean; to: string; icon: typeof ChevronRight;
}) {
  return (
    <section className="anime-side-panel">
      <div className="anime-side-panel__heading">
        <h2><Icon size={14} aria-hidden="true" />{title}</h2>
      </div>
      {loading ? <div className="anime-home-side-skeletons" aria-label={"Loading " + title}>
        {Array.from({ length: 5 }, (_, index) => <div className="anime-home-side-skeleton" key={index}><i /><span><b /><b /><b /></span></div>)}
        <div className="anime-home-side-skeleton__more" />
      </div> : items.length ? <div className="anime-side-list">
        {items.slice(0, 5).map((anime) => {
          const backdrop = anime.bannerImage ?? anime.coverImage;
          const year = anime.year ?? anime.seasonYear;
          const tone = (anime.status ?? "").toLowerCase().includes("upcoming")
            || (anime.status ?? "").toLowerCase().includes("not_yet")
            ? "is-upcoming"
            : "is-live";
          return <Link
            className="anime-side-item"
            key={anime.id}
            to={"/" + encodeURIComponent(anime.id)}
            style={backdrop ? { "--anime-side-backdrop": 'url("' + backdrop + '")' } as CSSProperties : undefined}
          >
            <span className="anime-side-item__poster">
              {anime.coverImage ? <img src={anime.coverImage} alt="" loading="lazy" decoding="async" /> : <span>—</span>}
            </span>
            <span className="anime-side-item__copy">
              <strong><i className={"anime-status-dot " + tone} />{anime.title}</strong>
              {anime.nativeTitle && anime.nativeTitle !== anime.title && <small className="anime-side-item__native">{anime.nativeTitle}</small>}
              <span className="anime-side-item__facts">
                {anime.format && <i><Clapperboard size={9} />{anime.format}</i>}
                {year && <i><CalendarDays size={9} />{year}</i>}
                {anime.episodes && anime.episodes > 0 && <i><ListVideo size={9} />{anime.episodes}</i>}
                {anime.score !== undefined && <i><Star size={9} />{Math.round(anime.score)}</i>}
              </span>
            </span>
          </Link>;
        })}
      </div> : <div className="anime-side-panel__empty">No titles available right now.</div>}
      <Link className="anime-side-panel__more" to={to} aria-label={"View all " + title}>
        <ChevronDown size={15} />
      </Link>
    </section>
  );
}

function episodeAge(value?: string): string {
  if (!value) return "Recently aired";
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return "Recently aired";
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60_000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return minutes + "m ago";
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return hours + "h ago";
  return Math.floor(hours / 24) + "d ago";
}

function episodeDestination(episode: AnimeEpisodeRelease): string {
  // ZokoAnime supports Sub, HSub and Dub when AnimeSchedule provides a MAL ID.
  // Keep Dub cards on the title page only when no MAL playback identity exists.
  return episode.airType === "sub" || Boolean(episode.malId)
    ? "/watch/" + encodeURIComponent(episode.route) + "/" + episode.episodeNumber
    : "/" + encodeURIComponent(episode.route);
}

export function HomePage() {
  const preferences = useAnimePreferences();
  const episodeAirType = preferences.latestEpisodesAirType;
  const featuredRequest = useAnimeData<unknown>("/animeschedule/catalogue?page=1&sort=POPULARITY_DESC");
  const airingRequest = useAnimeData<unknown>("/animeschedule/catalogue?status=RELEASING&sort=POPULARITY_DESC&page=1");
  const upcomingRequest = useAnimeData<unknown>("/animeschedule/catalogue?status=NOT_YET_RELEASED&sort=START_DATE_DESC&page=1");
  const [episodePage, setEpisodePage] = useState(1);
  const latestEpisodesPath = "/animeschedule/latest-episodes?" + new URLSearchParams({
    airType: episodeAirType,
    page: String(episodePage),
    limit: "12",
    tz: resolveScheduleTimeZone(preferences.scheduleTimeZone),
  }).toString();
  const latestEpisodesRequest = useAnimeData<unknown>(latestEpisodesPath);

  const featured = useMemo(() => normalizeAnimeList(featuredRequest.data).items, [featuredRequest.data]);
  const airing = useMemo(() => normalizeAnimeList(airingRequest.data).items, [airingRequest.data]);
  const upcoming = useMemo(() => normalizeAnimeList(upcomingRequest.data).items, [upcomingRequest.data]);
  const episodeFeed = useMemo(() => normalizeLatestEpisodeFeed(latestEpisodesRequest.data), [latestEpisodesRequest.data]);
  const episodeFeedMatchesRequest = episodeFeed.airType === episodeAirType && episodeFeed.page === episodePage;
  const latestEpisodes = episodeFeedMatchesRequest ? episodeFeed.episodes : [];

  const heroItems = useMemo(() => {
    const seen = new Set<string>();
    return featured.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    }).slice(0, 9);
  }, [featured]);

  const [activeSlide, setActiveSlide] = useState(0);
  const heroCandidate = heroItems.length ? heroItems[activeSlide % heroItems.length] : undefined;
  const heroArtworkPath = heroCandidate
    ? "/animeschedule/hero/" + encodeURIComponent(heroCandidate.id) + "?" + new URLSearchParams({
      title: heroCandidate.title,
      romaji: heroCandidate.romajiTitle ?? "",
      native: heroCandidate.nativeTitle ?? "",
      year: String(heroCandidate.year ?? heroCandidate.seasonYear ?? ""),
      format: heroCandidate.format ?? "",
    }).toString()
    : null;
  const heroDetailRequest = useAnimeData<unknown>(heroArtworkPath);
  const detailedHero = normalizeAnimeDetail(heroDetailRequest.data);
  // Keep catalogue metadata for the hero copy; the dedicated endpoint supplies backdrop art only.
  const hero = heroCandidate;
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setActiveSlide(0);
  }, [heroItems.length]);
  useEffect(() => {
    setSaved(hero ? isAnimeSaved(hero.id) : false);
  }, [hero?.id]);

  const heroBackground = detailedHero && heroCandidate && detailedHero.id === heroCandidate.id ? detailedHero.bannerImage : undefined;
  const heroDescription = hero?.description ? stripHtml(hero.description).replace(/\s+/g, " ").slice(0, 260) : "";
  const heroFacts = hero ? [
    hero.episodes && hero.episodes > 0 ? hero.episodes.toLocaleString() + " Episodes" : null,
    hero.year ?? hero.seasonYear,
    ...hero.genres.slice(0, 3),
  ].filter(Boolean) : [];

  function saveHero() {
    if (!hero) return;
    setSaved(toggleSavedAnime(hero));
  }

  return (
    <main className="anime-home anime-home--miruro">
      <section
        className={"anime-hero anime-hero--miruro" + (heroBackground ? " has-artwork" : "")}
        style={heroBackground ? {
          backgroundImage:
            "linear-gradient(0deg, rgba(8,8,8,1) 0%, rgba(8,8,8,.82) 17%, rgba(8,8,8,.14) 68%, rgba(8,8,8,.08) 100%), linear-gradient(90deg, rgba(0,0,0,.48), transparent 72%), url(\"" + heroBackground + "\")",
        } : undefined}
      >
        <div className="anime-hero__content anime-hero__content--miruro">
          {hero ? <>
            <span className="anime-eyebrow">FEATURED ANIME</span>
            <h1>{hero.title}</h1>
            <div className="anime-hero__facts anime-hero__facts--miruro">
              {heroFacts.map((fact) => <span key={String(fact)}>{fact}</span>)}
            </div>
            <p>{heroDescription || "Discover your next series from the AnimeSchedule catalogue."}</p>
            <div className="anime-hero__actions anime-hero__actions--miruro">
              <Link className="anime-button anime-button--primary" to={"/watch/" + encodeURIComponent(hero.id) + "/1"}><Play size={15} fill="currentColor" /> Watch Now</Link>
              <Link className="anime-button anime-button--secondary" to={"/" + encodeURIComponent(hero.id)}><Info size={15} /> Details</Link>
              <button className={"anime-hero-save" + (saved ? " is-saved" : "")} type="button" onClick={saveHero} aria-label={saved ? "Remove from My List" : "Add to My List"} title={saved ? "Remove from My List" : "Add to My List"}>
                {saved ? <Check size={18} /> : <Plus size={20} />}
              </button>
            </div>
          </> : featuredRequest.loading ? <span className="anime-home-hero-loading" aria-label="Loading featured anime" /> : <RequestState loading={false} error={featuredRequest.error} empty={!featuredRequest.error} emptyText="Featured anime will appear here." />}
        </div>
        {heroItems.length > 1 && <div className="anime-hero-dots" aria-label="Featured anime">
          {heroItems.map((item, index) => <button key={item.id} type="button" className={index === activeSlide % heroItems.length ? "is-active" : ""} onClick={() => setActiveSlide(index)} aria-label={"Show featured title " + (index + 1)} aria-current={index === activeSlide % heroItems.length ? "true" : undefined} />)}
        </div>}
      </section>

      <div className="anime-home__below anime-home__below--miruro">
        <section className="anime-home__main">
          <div className="anime-home-latest-heading">
            <h2>Latest Episodes</h2>
            <div className="anime-latest-episode-controls">
              <div className="anime-segmented" role="group" aria-label="Latest episode audio">
                <button type="button" className={episodeAirType === "sub" ? "is-active" : ""} aria-pressed={episodeAirType === "sub"} onClick={() => { saveAnimePreferences({ latestEpisodesAirType: "sub" }); setEpisodePage(1); }}>Sub</button>
                <button type="button" className={episodeAirType === "dub" ? "is-active" : ""} aria-pressed={episodeAirType === "dub"} onClick={() => { saveAnimePreferences({ latestEpisodesAirType: "dub" }); setEpisodePage(1); }}>Dub</button>
              </div>
              {episodeFeedMatchesRequest && episodeFeed.totalPages > 1 && <nav className="anime-latest-episode-pagination" aria-label="Latest episode pages">
                <button type="button" aria-label="Previous feed page" disabled={episodePage <= 1 || latestEpisodesRequest.loading} onClick={() => setEpisodePage((page) => Math.max(1, page - 1))}><ChevronLeft size={13} /></button>
                <span>{episodeFeed.page} / {episodeFeed.totalPages}</span>
                <button type="button" aria-label="Next feed page" disabled={!episodeFeed.hasNextPage || latestEpisodesRequest.loading} onClick={() => setEpisodePage((page) => page + 1)}><ChevronRight size={13} /></button>
              </nav>}
            </div>
          </div>
          {episodeAirType === "dub" && <p className="anime-latest-episode-note">Dub releases are listed here; use the anime details page to start playback when a MAL mapping is available.</p>}
          {!latestEpisodesRequest.loading && <RequestState loading={false} error={latestEpisodesRequest.error} empty={!latestEpisodesRequest.error && latestEpisodes.length === 0} emptyText={"No recently aired " + episodeAirType.toUpperCase() + " episodes were found."} />}
          {latestEpisodesRequest.loading && latestEpisodes.length === 0 && <div className="anime-home-latest-grid anime-home-episodes-grid anime-home-skeleton-grid" aria-label="Loading latest episodes">
            {Array.from({ length: 12 }, (_, index) => <div className="anime-home-skeleton-card" key={index}><span /><i /><i /><i /></div>)}
          </div>}
          {latestEpisodes.length > 0 && <div className="anime-home-latest-grid anime-home-episodes-grid">
            {latestEpisodes.map((episode) => {
              const episodeLabel = episode.subtractedEpisodeNumber && episode.subtractedEpisodeNumber < episode.episodeNumber
                ? episode.subtractedEpisodeNumber + "–" + episode.episodeNumber
                : String(episode.episodeNumber);
              return <Link className="anime-latest-episode-card" key={episode.route + "-" + episode.episodeNumber + "-" + episode.airType} to={episodeDestination(episode)}>
                <span className="anime-latest-episode-card__poster">
                  {episode.coverImage ? <img src={episode.coverImage} alt={episode.title + " poster"} loading="lazy" decoding="async" /> : <span>NO ARTWORK</span>}
                  <i>{episode.airType === "sub" ? <Play size={17} fill="currentColor" /> : <Info size={17} />}</i>
                  <b>EP {episodeLabel}</b>
                  <small>{episodeAge(episode.episodeDate)}</small>
                </span>
                <span className="anime-latest-episode-card__facts">
                  {episode.averageScore && <i><Star size={9} />{Math.round(episode.averageScore)}</i>}
                  {episode.format && <i>{episode.format}</i>}
                  {episode.year && <i>{episode.year}</i>}
                </span>
                <strong><i className={"anime-status-dot " + (episode.airType === "sub" ? "is-live" : "is-upcoming")} /><span>{episode.title}</span></strong>
                {episode.nativeTitle && episode.nativeTitle !== episode.title && <small className="anime-latest-episode-card__native">{episode.nativeTitle}</small>}
              </Link>;
            })}
          </div>}

        </section>
        <aside className="anime-home__aside">
          <SidePanel title="Top Airing" items={airing} loading={airingRequest.loading} to="/browse?status=RELEASING&sort=POPULARITY_DESC" icon={ChevronRight} />
          <SidePanel title="Upcoming" items={upcoming} loading={upcomingRequest.loading} to="/browse/upcoming" icon={ChevronRight} />
        </aside>
      </div>
    </main>
  );
}
