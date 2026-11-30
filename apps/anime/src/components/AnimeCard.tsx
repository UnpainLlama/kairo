import { Link } from "react-router-dom";
import type { CSSProperties } from "react";
import type { AnimeTitle } from "../lib/types";

function PosterImage({ anime }: { anime: AnimeTitle }) {
  return anime.coverImage
    ? <img src={anime.coverImage} alt={`${anime.title} poster`} loading="lazy" decoding="async" />
    : <div className="anime-card__empty">No artwork</div>;
}

export function AnimeCard({
  anime,
  compact = false,
  layout = "poster",
}: {
  anime: AnimeTitle;
  compact?: boolean;
  layout?: "poster" | "row";
}) {
  if (layout === "row") {
    return (
      <Link
        className="anime-row-card"
        to={`/${encodeURIComponent(anime.id)}`}
        style={anime.bannerImage ? { "--anime-row-backdrop": `url("${anime.bannerImage}")` } as CSSProperties : undefined}
      >
        <span className="anime-row-card__wash" aria-hidden="true" />
        <span className="anime-row-card__poster"><PosterImage anime={anime} /></span>
        <span className="anime-row-card__content">
          <span className="anime-row-card__facts">
            {anime.score !== undefined && <span className="anime-row-card__score">★ {Math.round(anime.score)}%</span>}
            {anime.format && <span>{anime.format}</span>}
            {(anime.year ?? anime.seasonYear) && <span>{anime.year ?? anime.seasonYear}</span>}
            {anime.status && <span>{anime.status.replaceAll("_", " ").toLowerCase()}</span>}
          </span>
          <strong>{anime.title}</strong>
          <span className="anime-row-card__meta">
            {anime.episodes ? `${anime.episodes} episodes` : "Episode count unavailable"}
            {anime.season ? ` · ${anime.season.toLowerCase()}` : ""}
          </span>
          {anime.description && <span className="anime-row-card__description">{anime.description.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()}</span>}
        </span>
      </Link>
    );
  }

  return (
    <Link className={`anime-card${compact ? " anime-card--compact" : ""}`} to={`/${encodeURIComponent(anime.id)}`}>
      <div className="anime-card__poster">
        <PosterImage anime={anime} />
        {anime.score !== undefined && <span className="anime-card__score">★ {Math.round(anime.score)}%</span>}
      </div>
      <div className="anime-card__meta">
        <strong title={anime.title}>{anime.title}</strong>
        <span>{[anime.format, anime.year ?? anime.seasonYear, anime.episodes ? `${anime.episodes} eps` : null].filter(Boolean).join(" · ") || anime.status || "Anime"}</span>
      </div>
    </Link>
  );
}
