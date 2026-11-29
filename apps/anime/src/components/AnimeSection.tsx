import { Link } from "react-router-dom";
import type { AnimeTitle } from "../lib/types";
import { AnimeCard } from "./AnimeCard";

export function AnimeSection({ title, items, to, compact = false }: { title: string; items: AnimeTitle[]; to?: string; compact?: boolean }) {
  if (!items.length) return null;
  return (
    <section className="anime-section">
      <div className="anime-section__heading"><h2>{title}</h2>{to && <Link to={to}>View all <span aria-hidden="true">→</span></Link>}</div>
      <div className={`anime-rail${compact ? " anime-rail--compact" : ""}`}>{items.map((anime) => <AnimeCard key={anime.id} anime={anime} compact={compact} />)}</div>
    </section>
  );
}
