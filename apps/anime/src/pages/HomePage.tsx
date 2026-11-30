import { Link } from "react-router-dom";
import { ArrowRight, Flame, TrendingUp, CalendarDays } from "lucide-react";
import { useAnimeData } from "../hooks/useAnimeData";
import { AnimeSection } from "../components/AnimeSection";
import { AnimeCard } from "../components/AnimeCard";
import { RequestState } from "./StateViews";
import { normalizeAnimeList, stripHtml } from "../lib/normalize";
import type { AnimeTitle } from "../lib/types";

type HomePayload = { spotlight?: unknown; trending?: unknown; popular?: unknown };

function SidePanel({ title, eyebrow, items, to, icon: Icon }: {
  title: string; eyebrow: string; items: AnimeTitle[]; to: string; icon: typeof Flame;
}) {
  return (
    <section className="anime-side-panel">
      <div className="anime-side-panel__heading"><div><span>{eyebrow}</span><h2><Icon size={15} aria-hidden="true" />{title}</h2></div><Link to={to} aria-label={`View all ${title}`}><ArrowRight size={16} /></Link></div>
      {items.length ? <div className="anime-side-list">
        {items.slice(0, 5).map((anime, index) => (
          <Link className="anime-side-item" key={anime.id} to={`/${encodeURIComponent(anime.id)}`}>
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
  const request = useAnimeData<HomePayload>("/home");
  const airingRequest = useAnimeData<unknown>("/browse?status=RELEASING&sort=TRENDING_DESC&page=1&per_page=6");
  const upcomingRequest = useAnimeData<unknown>("/browse/upcoming?page=1&per_page=6");
  const spotlight = normalizeAnimeList(request.data?.spotlight).items;
  const trending = normalizeAnimeList(request.data?.trending).items;
  const popular = normalizeAnimeList(request.data?.popular).items;
  const airing = normalizeAnimeList(airingRequest.data).items;
  const upcoming = normalizeAnimeList(upcomingRequest.data).items;
  const hero: AnimeTitle | undefined = spotlight[0] ?? trending[0] ?? popular[0];

  return (
    <main className="anime-home">
      {hero && <section
        className="anime-hero"
        style={hero.bannerImage ? { backgroundImage: `linear-gradient(90deg, rgba(8,10,14,.97) 0%, rgba(8,10,14,.82) 42%, rgba(8,10,14,.18) 100%), url("${hero.bannerImage}")` } : undefined}
      >
        <div className="anime-hero__content">
          <span className="anime-eyebrow"><span className="anime-live-pip" /> FEATURED TITLE</span>
          <h1>{hero.title}</h1>
          <div className="anime-hero__facts">
            {[hero.format, hero.seasonYear, hero.status?.replaceAll("_", " "), hero.score !== undefined ? `Score ${Math.round(hero.score)}%` : null].filter(Boolean).map((fact) => <span key={String(fact)}>{fact}</span>)}
          </div>
          <p>{hero.description ? stripHtml(hero.description).slice(0, 280) : "Discover a new series, revisit a classic, and explore the world of anime."}</p>
          <div className="anime-hero__actions">
            <Link className="anime-button anime-button--primary" to={`/${hero.id}`}>View details <ArrowRight size={15} /></Link>
            <Link className="anime-button anime-button--secondary" to="/browse/trending">Explore trending</Link>
          </div>
        </div>
        <div className="anime-hero__index"><span>01</span><i /> FEATURED</div>
      </section>}

      <div className="anime-home__content">
        <section className="anime-home__main">
          <div className="anime-section-intro">
            <div><span>DISCOVER SOMETHING NEW</span><h2><Flame size={18} /> Trending now</h2></div>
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
      <div className="anime-home__lower">
        <AnimeSection title="Popular anime" items={popular} to="/browse/popular" />
        {spotlight.length > 1 && <AnimeSection title="More to discover" items={spotlight.slice(1)} compact />}
      </div>
    </main>
  );
}
