import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CalendarDays, Check, Flame, Info, Play, Plus, TrendingUp } from "lucide-react";
import { useAnimeData } from "../hooks/useAnimeData";
import { AnimeCard } from "../components/AnimeCard";
import { RequestState } from "./StateViews";
import { normalizeAnimeDetail, normalizeAnimeList, normalizeLatestEpisodes, stripHtml } from "../lib/normalize";
import type { AnimeTitle } from "../lib/types";
import { isAnimeSaved, toggleSavedAnime } from "../lib/watchHistory";

function SidePanel({ title, eyebrow, items, to, icon: Icon }: {
  title: string; eyebrow: string; items: AnimeTitle[]; to: string; icon: typeof Flame;
}) {
  return (
    <section className="anime-side-panel">
      <div className="anime-side-panel__heading"><div><span>{eyebrow}</span><h2><Icon size={15} aria-hidden="true" />{title}</h2></div><Link to={to} aria-label={"View all " + title}><ArrowRight size={16} /></Link></div>
      {items.length ? <div className="anime-side-list">
        {items.slice(0, 5).map((anime, index) => (
          <Link className="anime-side-item" key={anime.id} to={"/" + encodeURIComponent(anime.id)}>
            <span className="anime-side-item__rank">{String(index + 1).padStart(2, "0")}</span>
            <span className="anime-side-item__poster">{anime.coverImage ? <img src={anime.coverImage} alt="" loading="lazy" decoding="async" /> : <span>—</span>}</span>
            <span className="anime-side-item__copy"><strong>{anime.title}</strong><small>{[anime.format, anime.year ?? anime.seasonYear].filter(Boolean).join(" · ") || "Anime"}</small></span>
          </Link>
        ))}
      </div> : <div className="anime-side-panel__empty">No titles available right now.</div>}
    </section>
  );
}

export function HomePage() {
  const featuredRequest = useAnimeData<unknown>("/animeschedule/catalogue?page=1&sort=POPULARITY_DESC");
  const airingRequest = useAnimeData<unknown>("/animeschedule/catalogue?status=RELEASING&sort=POPULARITY_DESC&page=1");
  const upcomingRequest = useAnimeData<unknown>("/animeschedule/catalogue?status=NOT_YET_RELEASED&sort=START_DATE_DESC&page=1");
  const latestEpisodesRequest = useAnimeData<unknown>("/animeschedule/latest-episodes?limit=12&tz=Africa%2FJohannesburg");

  const featured = useMemo(() => normalizeAnimeList(featuredRequest.data).items, [featuredRequest.data]);
  const airing = useMemo(() => normalizeAnimeList(airingRequest.data).items, [airingRequest.data]);
  const upcoming = useMemo(() => normalizeAnimeList(upcomingRequest.data).items, [upcomingRequest.data]);
  const latestEpisodes = useMemo(() => normalizeLatestEpisodes(latestEpisodesRequest.data), [latestEpisodesRequest.data]);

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
  const heroDetailRequest = useAnimeData<unknown>(
    heroCandidate ? "/animeschedule/detail/" + encodeURIComponent(heroCandidate.id) : null,
  );
  const detailedHero = normalizeAnimeDetail(heroDetailRequest.data);
  const hero = detailedHero?.id === heroCandidate?.id ? detailedHero : heroCandidate;
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setActiveSlide(0);
  }, [heroItems.length]);
  useEffect(() => {
    setSaved(hero ? isAnimeSaved(hero.id) : false);
  }, [hero?.id]);

  const heroBackground = hero?.bannerImage ?? hero?.coverImage;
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
          </> : <RequestState loading={featuredRequest.loading} error={featuredRequest.error} empty={!featuredRequest.loading && !featuredRequest.error} emptyText="Featured anime will appear here." />}
        </div>
        {heroItems.length > 1 && <div className="anime-hero-dots" aria-label="Featured anime">
          {heroItems.map((item, index) => <button key={item.id} type="button" className={index === activeSlide % heroItems.length ? "is-active" : ""} onClick={() => setActiveSlide(index)} aria-label={"Show featured title " + (index + 1)} aria-current={index === activeSlide % heroItems.length ? "true" : undefined} />)}
        </div>}
      </section>

      <div className="anime-home__below anime-home__below--miruro">
        <section className="anime-home__main">
          <div className="anime-home-latest-heading">
            <h2>Latest Episodes</h2>
            <Link to="/schedule">View schedule <ArrowRight size={13} /></Link>
          </div>
          <RequestState loading={latestEpisodesRequest.loading} error={latestEpisodesRequest.error} empty={!latestEpisodesRequest.loading && !latestEpisodesRequest.error && latestEpisodes.length === 0} emptyText="Recently aired episodes will appear here." />
          {latestEpisodes.length > 0 && <div className="anime-home-latest-grid anime-home-episodes-grid">
            {latestEpisodes.map((episode) => {
              const episodeLabel = episode.subtractedEpisodeNumber && episode.subtractedEpisodeNumber < episode.episodeNumber
                ? "Episodes " + episode.subtractedEpisodeNumber + "–" + episode.episodeNumber
                : "Episode " + episode.episodeNumber;
              const date = episode.episodeDate ? new Date(episode.episodeDate) : null;
              const dateLabel = date && Number.isFinite(date.getTime())
                ? new Intl.DateTimeFormat("en-ZA", { timeZone: "Africa/Johannesburg", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(date)
                : "Recently aired";
              return <Link className="anime-latest-episode-card" key={episode.route + "-" + episode.episodeNumber} to={"/watch/" + encodeURIComponent(episode.route) + "/" + episode.episodeNumber}>
                <span className="anime-latest-episode-card__poster">
                  {episode.coverImage ? <img src={episode.coverImage} alt={episode.title + " poster"} loading="lazy" decoding="async" /> : <span>NO ARTWORK</span>}
                  <i><Play size={17} fill="currentColor" /></i>
                  <b>{episodeLabel}</b>
                </span>
                <strong>{episode.title}</strong>
                <small>{dateLabel}</small>
              </Link>;
            })}
          </div>}
        </section>
        <aside className="anime-home__aside">
          <SidePanel title="Top Airing" eyebrow="POPULAR THIS WEEK" items={airing} to="/browse?status=RELEASING&sort=POPULARITY_DESC" icon={TrendingUp} />
          <SidePanel title="Upcoming" eyebrow="COMING SOON" items={upcoming} to="/browse/upcoming" icon={CalendarDays} />
        </aside>
      </div>
    </main>
  );
}
