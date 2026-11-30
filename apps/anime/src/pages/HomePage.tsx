import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CalendarDays, Check, Clock3, Flame, Info, Play, Plus, TrendingUp } from "lucide-react";
import { useAnimeData } from "../hooks/useAnimeData";
import { AnimeSection } from "../components/AnimeSection";
import { AnimeCard } from "../components/AnimeCard";
import { RequestState } from "./StateViews";
import { normalizeAnimeList, stripHtml } from "../lib/normalize";
import type { AnimeTitle } from "../lib/types";
import {
  getContinueWatching, isAnimeSaved, toggleSavedAnime,
  type WatchHistoryEntry,
} from "../lib/watchHistory";

type HomePayload = { spotlight?: unknown; trending?: unknown; popular?: unknown };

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

function ContinueCard({ entry }: { entry: WatchHistoryEntry }) {
  return (
    <Link className="anime-continue-card" to={"/watch/" + encodeURIComponent(entry.animeId) + "/" + entry.episodeNumber}>
      <span className="anime-continue-card__poster">
        {(entry.bannerImage || entry.coverImage) ? <img src={entry.bannerImage || entry.coverImage} alt="" loading="lazy" decoding="async" /> : <span>NO ARTWORK</span>}
        <span className="anime-continue-card__play"><Play size={19} fill="currentColor" /></span>
        <i><b style={{ width: entry.progressPercent + "%" }} /></i>
      </span>
      <span className="anime-continue-card__copy">
        <strong>{entry.animeTitle}</strong>
        <small>Episode {entry.episodeNumber}{entry.episodeTitle && entry.episodeTitle !== "Episode " + entry.episodeNumber ? " · " + entry.episodeTitle : ""}</small>
      </span>
    </Link>
  );
}

export function HomePage() {
  const request = useAnimeData<HomePayload>("/home");
  const airingRequest = useAnimeData<unknown>("/browse?status=RELEASING&sort=TRENDING_DESC&page=1&per_page=6");
  const upcomingRequest = useAnimeData<unknown>("/browse/upcoming?page=1&per_page=6");
  const spotlight = useMemo(() => normalizeAnimeList(request.data?.spotlight).items, [request.data]);
  const trending = useMemo(() => normalizeAnimeList(request.data?.trending).items, [request.data]);
  const popular = useMemo(() => normalizeAnimeList(request.data?.popular).items, [request.data]);
  const airing = useMemo(() => normalizeAnimeList(airingRequest.data).items, [airingRequest.data]);
  const upcoming = useMemo(() => normalizeAnimeList(upcomingRequest.data).items, [upcomingRequest.data]);
  const heroItems = useMemo(() => {
    const source = spotlight.length ? spotlight : trending.length ? trending : popular;
    const seen = new Set<string>();
    return source.filter((item) => {
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    }).slice(0, 9);
  }, [spotlight, trending, popular]);
  const [activeSlide, setActiveSlide] = useState(0);
  const hero = heroItems.length ? heroItems[activeSlide % heroItems.length] : undefined;
  const [continueItems, setContinueItems] = useState<WatchHistoryEntry[]>(() => getContinueWatching());
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setActiveSlide(0);
  }, [heroItems.length]);
  useEffect(() => {
    setSaved(hero ? isAnimeSaved(hero.id) : false);
  }, [hero?.id]);
  useEffect(() => {
    const refresh = () => setContinueItems(getContinueWatching());
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  const heroBackground = hero?.bannerImage ?? hero?.coverImage;
  const heroDescription = hero?.description ? stripHtml(hero.description).replace(/\s+/g, " ").slice(0, 260) : "";
  const heroFacts = hero ? [
    hero.episodes ? hero.episodes.toLocaleString() + " Episodes" : null,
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
            <p>{heroDescription || "Find your next series and continue exploring the anime catalogue."}</p>
            <div className="anime-hero__actions anime-hero__actions--miruro">
              <Link className="anime-button anime-button--primary" to={"/watch/" + encodeURIComponent(hero.id) + "/1"}><Play size={15} fill="currentColor" /> Watch Now</Link>
              <Link className="anime-button anime-button--secondary" to={"/" + encodeURIComponent(hero.id)}><Info size={15} /> Details</Link>
              <button className={"anime-hero-save" + (saved ? " is-saved" : "")} type="button" onClick={saveHero} aria-label={saved ? "Remove from My List" : "Add to My List"} title={saved ? "Remove from My List" : "Add to My List"}>
                {saved ? <Check size={18} /> : <Plus size={20} />}
              </button>
            </div>
          </> : <RequestState loading={request.loading} error={request.error} empty={!request.loading && !request.error} emptyText="Featured anime will appear here." />}
        </div>
        {heroItems.length > 1 && <div className="anime-hero-dots" aria-label="Featured anime">
          {heroItems.map((item, index) => <button key={item.id} type="button" className={index === activeSlide % heroItems.length ? "is-active" : ""} onClick={() => setActiveSlide(index)} aria-label={"Show featured title " + (index + 1)} aria-current={index === activeSlide % heroItems.length ? "true" : undefined} />)}
        </div>}
      </section>

      <div className="anime-home__below">
        <section className="anime-continue-section">
          <div className="anime-section__heading">
            <h2><Clock3 size={17} /> Continue Watching</h2>
            <Link to="/history">View all <ArrowRight size={13} /></Link>
          </div>
          {continueItems.length ? (
            <div className="anime-continue-track">{continueItems.slice(0, 8).map((entry) => <ContinueCard key={entry.animeId + "-" + entry.episodeNumber} entry={entry} />)}</div>
          ) : (
            <div className="anime-continue-empty">
              <span><Play size={15} fill="currentColor" /></span>
              <div><strong>Your next episode starts here</strong><small>Episodes you open will be saved here so you can continue later.</small></div>
              <Link to="/browse/trending">Explore anime <ArrowRight size={13} /></Link>
            </div>
          )}
        </section>

        <div className="anime-home__content anime-home__content--miruro">
          <section className="anime-home__main">
            <div className="anime-section-intro">
              <div><span>POPULAR RIGHT NOW</span><h2><Flame size={18} /> Trending anime</h2></div>
              <Link to="/browse/trending">View all <ArrowRight size={14} /></Link>
            </div>
            <RequestState loading={request.loading} error={request.error} />
            {!request.loading && !request.error && !trending.length && <div className="anime-state">No trending titles are available right now.</div>}
            <div className="anime-trending-list">
              {trending.slice(0, 8).map((anime) => <AnimeCard key={anime.id} anime={anime} layout="row" />)}
            </div>
          </section>
          <aside className="anime-home__aside">
            <SidePanel title="Top Airing" eyebrow="POPULAR THIS WEEK" items={airing} to="/browse?status=RELEASING&sort=TRENDING_DESC" icon={TrendingUp} />
            <SidePanel title="Upcoming" eyebrow="COMING SOON" items={upcoming} to="/browse/upcoming" icon={CalendarDays} />
          </aside>
        </div>
        <AnimeSection title="Popular anime" items={popular} to="/browse/popular" />
      </div>
    </main>
  );
}
