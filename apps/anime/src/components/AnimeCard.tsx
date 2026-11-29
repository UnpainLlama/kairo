import { Link } from "react-router-dom";
import type { AnimeTitle } from "../lib/types";

export function AnimeCard({ anime, compact = false }: { anime: AnimeTitle; compact?: boolean }) {
  return (
    <Link className={`anime-card${compact ? " anime-card--compact" : ""}`} to={`/anime/${encodeURIComponent(anime.id)}`}>
      <div className="anime-card__poster">
        {anime.coverImage ? <img src={anime.coverImage} alt={`${anime.title} poster`} loading="lazy" /> : <div className="anime-card__empty">No artwork</div>}
        {anime.score !== undefined && <span className="anime-card__score">★ {Math.round(anime.score)}%</span>}
      </div>
      <div className="anime-card__meta">
        <strong title={anime.title}>{anime.title}</strong>
        <span>{[anime.format, anime.year ?? anime.seasonYear, anime.episodes ? `${anime.episodes} eps` : null].filter(Boolean).join(" · ") || anime.status || "Anime"}</span>
      </div>
    </Link>
  );
}
