import { Link } from "react-router-dom";
import { useAnimeData } from "../hooks/useAnimeData";
import { AnimeSection } from "../components/AnimeSection";
import { RequestState } from "./StateViews";
import { normalizeAnimeList, stripHtml } from "../lib/normalize";
import type { AnimeTitle } from "../lib/types";

type HomePayload = { spotlight?: unknown; trending?: unknown; popular?: unknown };
export function HomePage() {
  const request = useAnimeData<HomePayload>("/home");
  const spotlight = normalizeAnimeList(request.data?.spotlight).items;
  const trending = normalizeAnimeList(request.data?.trending).items;
  const popular = normalizeAnimeList(request.data?.popular).items;
  const hero: AnimeTitle | undefined = spotlight[0] ?? trending[0] ?? popular[0];

  return (
    <main className="anime-home">
      <RequestState loading={request.loading} error={request.error} />
      {hero && <section className="anime-hero" style={hero.bannerImage ? { backgroundImage: `linear-gradient(90deg, rgba(7,7,10,.98) 0%, rgba(7,7,10,.78) 48%, rgba(7,7,10,.12) 100%), url("${hero.bannerImage}")` } : undefined}>
        <div className="anime-hero__content"><span className="anime-eyebrow">FEATURED ANIME</span><h1>{hero.title}</h1><p>{hero.description ? stripHtml(hero.description).slice(0, 250) : "Discover a new series, revisit a classic, and explore the world of anime."}</p>
          <div className="anime-hero__actions"><Link className="anime-button anime-button--primary" to={`/anime/${hero.id}`}>View details</Link><Link className="anime-button anime-button--secondary" to="/browse/trending">Explore trending</Link></div>
          <div className="anime-hero__facts">{[hero.format, hero.seasonYear, hero.status, hero.score !== undefined ? `Score ${Math.round(hero.score)}` : null].filter(Boolean).map((fact) => <span key={String(fact)}>{fact}</span>)}</div>
        </div>
      </section>}
      <div className="anime-home__sections"><AnimeSection title="Trending now" items={trending} to="/browse/trending" /><AnimeSection title="Popular anime" items={popular} to="/browse/popular" />{spotlight.length > 1 && <AnimeSection title="Spotlight" items={spotlight.slice(1)} compact />}{!request.loading && !request.error && !hero && <div className="anime-state">No featured anime is available right now.</div>}</div>
    </main>
  );
}
