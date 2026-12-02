import { Link } from "react-router-dom";
import type { CSSProperties } from "react";
import type { AnimeTitle } from "../lib/types";

function PosterImage({ anime }: { anime: AnimeTitle }) {
  return anime.coverImage
    ? <img src={anime.coverImage} alt={anime.title + " poster"} loading="lazy" decoding="async" />
    : <div className="anime-card__empty">No artwork</div>;
}
function statusTone(status?: string): string {
  const value = (status ?? "").toLowerCase();
  if (value.includes("releas") || value.includes("air")) return "is-live";
  if (value.includes("upcoming") || value.includes("not_yet")) return "is-upcoming";
  return "is-catalogue";
}
export function AnimeCard({ anime, compact = false, layout = "poster" }: {
  anime: AnimeTitle; compact?: boolean; layout?: "poster" | "row";
}) {
  if (layout === "row") {
    return (
      <Link className="anime-row-card" to={"/" + encodeURIComponent(anime.id)}
        style={anime.bannerImage ? { "--anime-row-backdrop": 'url("' + anime.bannerImage + '")' } as CSSProperties : undefined}>
        <span className="anime-row-card__wash" aria-hidden="true" />
        <span className="anime-row-card__poster"><PosterImage anime={anime} /></span>
        <span className="anime-row-card__content">
          <strong>{anime.title}</strong>
          {anime.nativeTitle && anime.nativeTitle !== anime.title && <small className="anime-row-card__native-title">{anime.nativeTitle}</small>}
          <span className="anime-row-card__facts">
            <i className={"anime-status-dot " + statusTone(anime.status)} />
            {anime.score !== undefined && <span>★ {Math.round(anime.score)}%</span>}
            {anime.format && <span>{anime.format}</span>}
            {(anime.year ?? anime.seasonYear) && <span>{anime.year ?? anime.seasonYear}</span>}
          </span>
          <span className="anime-row-card__meta">
            {anime.episodes ? anime.episodes + " episodes" : "Episode count unavailable"}
            {anime.status ? " · " + anime.status.replaceAll("_", " ").toLowerCase() : ""}
          </span>
          {anime.description && <span className="anime-row-card__description">{anime.description.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()}</span>}
        </span>
      </Link>
    );
  }
  const facts = [anime.format, anime.year ?? anime.seasonYear, anime.episodes ? anime.episodes + " eps" : null].filter(Boolean);
  return (
    <Link className={"anime-card" + (compact ? " anime-card--compact" : "")} to={"/" + encodeURIComponent(anime.id)}>
      <div className="anime-card__poster"><PosterImage anime={anime} /></div>
      <div className="anime-card__meta">
        <span className="anime-card__facts">{facts.map((fact) => <i key={String(fact)}>{fact}</i>)}</span>
        <strong title={anime.title}><i className={"anime-status-dot " + statusTone(anime.status)} />{anime.title}</strong>
        {anime.nativeTitle && anime.nativeTitle !== anime.title && <small className="anime-card__native-title">{anime.nativeTitle}</small>}
      </div>
    </Link>
  );
}
