import { useMemo } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { ArrowRight, Flame, SlidersHorizontal } from "lucide-react";
import { AnimeCard } from "../components/AnimeCard";
import { useAnimeData } from "../hooks/useAnimeData";
import { normalizeAnimeList, normalizeNameList } from "../lib/normalize";
import { PageHeading, RequestState } from "./StateViews";

const categories: Record<string, string> = {
  trending: "Trending",
  popular: "Popular anime",
  top: "Top rated",
  upcoming: "Upcoming",
  recent: "Recently airing",
};
const seasons = ["WINTER", "SPRING", "SUMMER", "FALL"];

export function BrowsePage() {
  const { category = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get("page") ?? "1") || 1);
  const title = categories[category] ?? "Browse anime";
  const path = useMemo(() => {
    const query = new URLSearchParams(params);
    query.set("page", String(page));
    query.set("per_page", "24");
    return category ? `/browse/${encodeURIComponent(category)}?${query}` : `/browse?${query}`;
  }, [category, params, page]);
  const request = useAnimeData<unknown>(path);
  const list = normalizeAnimeList(request.data);
  const genresRequest = useAnimeData<unknown>("/genres");
  const genres = normalizeNameList(genresRequest.data);

  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.delete("page");
    setParams(next);
  }
  function clearFilters() { setParams(new URLSearchParams()); }

  return (
    <main className="anime-content-page">
      <div className="anime-page-heading anime-page-heading--split">
        <div><span><Flame size={13} /> KAIRO DISCOVERY</span><h1>{title}</h1><p>Explore the catalogue and narrow your results by season, format, status or genre.</p></div>
        <Link className="anime-heading-link" to="/search">Advanced search <ArrowRight size={14} /></Link>
      </div>

      {category === "trending" && <div className="anime-season-tabs" aria-label="Filter trending by season">
        <button className={!params.get("season") ? "is-active" : ""} onClick={() => update("season", "")}>Trending</button>
        {seasons.map((season) => <button key={season} className={params.get("season") === season ? "is-active" : ""} onClick={() => update("season", season)}>{season[0] + season.slice(1).toLowerCase()}</button>)}
      </div>}

      <section className="anime-filter-panel">
        <div className="anime-filter-panel__title"><span><SlidersHorizontal size={15} /> Refine results</span><button onClick={clearFilters}>Reset filters</button></div>
        <div className="anime-filters">
          <label>Genre<select value={params.get("genre") ?? ""} onChange={(event) => update("genre", event.target.value)}><option value="">All genres</option>{(genres.length ? genres : ["Action","Adventure","Comedy","Drama","Fantasy","Mystery","Romance","Sci-Fi"]).map((v) => <option key={v}>{v}</option>)}</select></label>
          <label>Year<select value={params.get("year") ?? ""} onChange={(event) => update("year", event.target.value)}><option value="">Any year</option>{Array.from({length:36},(_,i)=>String(new Date().getFullYear()-i)).map((v)=><option key={v}>{v}</option>)}</select></label>
          <label>Season<select value={params.get("season") ?? ""} onChange={(event) => update("season", event.target.value)}><option value="">Any season</option>{seasons.map((v)=><option key={v}>{v}</option>)}</select></label>
          <label>Format<select value={params.get("format") ?? ""} onChange={(event) => update("format", event.target.value)}><option value="">All formats</option>{["TV","MOVIE","OVA","ONA","SPECIAL"].map((v)=><option key={v}>{v}</option>)}</select></label>
          <label>Status<select value={params.get("status") ?? ""} onChange={(event) => update("status", event.target.value)}><option value="">Any status</option><option value="RELEASING">Airing</option><option value="FINISHED">Finished</option><option value="NOT_YET_RELEASED">Upcoming</option></select></label>
          <label>Sort<select value={params.get("sort") ?? ""} onChange={(event) => update("sort", event.target.value)}><option value="">Most popular</option><option value="POPULARITY_DESC">Most popular</option><option value="TRENDING_DESC">Trending</option><option value="SCORE_DESC">Highest rated</option><option value="START_DATE_DESC">Newest</option><option value="TITLE_ROMAJI">Title</option></select></label>
        </div>
      </section>

      <div className="anime-results-heading"><span>{list.total !== undefined ? `${list.total.toLocaleString()} titles` : "CATALOGUE"}</span><span>Page {page}</span></div>
      <RequestState loading={request.loading} error={request.error} empty={!request.loading && !request.error && list.items.length === 0} />
      {list.items.length > 0 && <div className={category === "trending" ? "anime-browse-list" : "anime-poster-grid"}>
        {list.items.map((anime) => <AnimeCard key={anime.id} anime={anime} layout={category === "trending" ? "row" : "poster"} />)}
      </div>}
      {list.items.length > 0 && <div className="anime-pagination"><button disabled={page <= 1} onClick={() => update("page", String(page - 1))}>Previous</button><span>Page {page}{list.total ? ` · ${list.total.toLocaleString()} titles` : ""}</span><button disabled={!list.hasNextPage} onClick={() => update("page", String(page + 1))}>Next</button></div>}
    </main>
  );
}
