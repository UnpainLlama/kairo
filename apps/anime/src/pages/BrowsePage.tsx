import { useMemo } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import { CalendarDays, Flame, SlidersHorizontal } from "lucide-react";
import { AnimeCard } from "../components/AnimeCard";
import { useAnimeData } from "../hooks/useAnimeData";
import { normalizeAnimeList, normalizeNameList } from "../lib/normalize";
import { RequestState } from "./StateViews";

const categories: Record<string, string> = {
  trending: "Trending", popular: "Popular anime", top: "Top rated",
  upcoming: "Upcoming", recent: "Recently updated",
};
const seasons = ["WINTER", "SPRING", "SUMMER", "FALL"] as const;
type Season = typeof seasons[number];

function currentSeasonYear(): { season: Season; year: number } {
  const now = new Date();
  const month = now.getMonth();
  return { season: month < 3 ? "WINTER" : month < 6 ? "SPRING" : month < 9 ? "SUMMER" : "FALL", year: now.getFullYear() };
}

export function BrowsePage() {
  const { category = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const defaults = currentSeasonYear();
  const isTrending = category === "trending";
  const requestedSeason = (params.get("season") ?? "").toUpperCase();
  const selectedSeason: Season = (seasons as readonly string[]).includes(requestedSeason) ? requestedSeason as Season : defaults.season;
  const selectedYear = Math.max(1960, Math.min(2100, Number(params.get("year")) || defaults.year));
  const page = Math.max(1, Number(params.get("page") ?? "1") || 1);
  const title = categories[category] ?? "Browse anime";

  const path = useMemo(() => {
    const query = new URLSearchParams(params);
    query.set("page", String(page));
    if (isTrending) {
      query.set("season", selectedSeason);
      query.set("year", String(selectedYear));
      query.set("sort", "POPULARITY_DESC");
    } else if (category === "upcoming") {
      query.set("status", "NOT_YET_RELEASED");
      query.set("sort", "START_DATE_DESC");
    } else if (category === "recent") {
      query.set("sort", "START_DATE_DESC");
    } else if (category === "top") {
      query.set("sort", "SCORE_DESC");
    } else {
      query.set("sort", query.get("sort") || "POPULARITY_DESC");
    }
    return "/animeschedule/catalogue?" + query.toString();
  }, [category, isTrending, params, page, selectedSeason, selectedYear]);

  const request = useAnimeData<unknown>(path);
  const list = normalizeAnimeList(request.data);
  const genresRequest = useAnimeData<unknown>(isTrending ? null : "/animeschedule/categories/genres");
  const genres = normalizeNameList(genresRequest.data);

  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.delete("page");
    setParams(next);
  }

  function clearFilters() {
    setParams(new URLSearchParams());
  }

  return (
    <main className={"anime-content-page anime-content-page--miruro" + (isTrending ? " anime-trending-page" : "")}>
      {isTrending ? (
        <div className="anime-page-heading anime-trending-heading">
          <div><h1>Trending</h1><p>{selectedSeason[0] + selectedSeason.slice(1).toLowerCase()} {selectedYear} · Popularity-ranked</p></div>
          <div className="anime-trending-seasons" aria-label="Season">
            {seasons.map((season) => <button key={season} type="button" className={season === selectedSeason ? "is-active" : ""} aria-pressed={season === selectedSeason} onClick={() => update("season", season)}>{season}</button>)}
          </div>
          <label className="anime-trending-year"><CalendarDays size={14} /><select aria-label="Year" value={String(selectedYear)} onChange={(event) => update("year", event.target.value)}>
            {Array.from({ length: new Date().getFullYear() - 1959 + 1 }, (_, index) => String(new Date().getFullYear() - index)).map((year) => <option key={year}>{year}</option>)}
          </select></label>
        </div>
      ) : (
        <div className="anime-page-heading anime-page-heading--split">
          <div><span><Flame size={13} /> KAIRO DISCOVERY</span><h1>{title}</h1><p>Explore the AnimeSchedule catalogue by season, format, status or genre.</p></div>
          <Link className="anime-heading-link" to="/search">Advanced search</Link>
        </div>
      )}

      {!isTrending && <section className="anime-filter-panel">
        <div className="anime-filter-panel__title"><span><SlidersHorizontal size={15} /> Refine results</span><button type="button" onClick={clearFilters}>Reset filters</button></div>
        <div className="anime-filters">
          <label>Genre<select value={params.get("genre") ?? ""} onChange={(event) => update("genre", event.target.value)}><option value="">All genres</option>{(genres.length ? genres : ["Action","Adventure","Comedy","Drama","Fantasy","Mystery","Romance","Sci-Fi"]).map((value) => <option key={value}>{value}</option>)}</select></label>
          <label>Year<select value={params.get("year") ?? ""} onChange={(event) => update("year", event.target.value)}><option value="">Any year</option>{Array.from({ length: 36 }, (_, index) => String(new Date().getFullYear() - index)).map((value) => <option key={value}>{value}</option>)}</select></label>
          <label>Season<select value={params.get("season") ?? ""} onChange={(event) => update("season", event.target.value)}><option value="">Any season</option>{seasons.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label>Format<select value={params.get("format") ?? ""} onChange={(event) => update("format", event.target.value)}><option value="">All formats</option>{["TV","TV_SHORT","MOVIE","OVA","ONA","SPECIAL"].map((value) => <option key={value}>{value}</option>)}</select></label>
          <label>Status<select value={params.get("status") ?? ""} onChange={(event) => update("status", event.target.value)}><option value="">Any status</option><option value="RELEASING">Ongoing</option><option value="FINISHED">Finished</option><option value="NOT_YET_RELEASED">Upcoming</option></select></label>
          <label>Sort<select value={params.get("sort") ?? "POPULARITY_DESC"} onChange={(event) => update("sort", event.target.value)}><option value="POPULARITY_DESC">Most popular</option><option value="SCORE_DESC">Highest rated</option><option value="START_DATE_DESC">Release date</option><option value="TITLE_ROMAJI">Title</option></select></label>
        </div>
      </section>}

      <div className="anime-results-heading"><span>{list.total !== undefined ? list.total.toLocaleString() + " titles" : "ANIMESCHEDULE CATALOGUE"}</span><span>Page {page}</span></div>
      <RequestState loading={request.loading || genresRequest.loading} error={request.error ?? genresRequest.error} empty={!request.loading && !request.error && list.items.length === 0} />
      {list.items.length > 0 && <div className={isTrending ? "anime-browse-list anime-trending-grid" : "anime-poster-grid"}>
        {list.items.map((anime) => <AnimeCard key={anime.id} anime={anime} layout={isTrending ? "row" : "poster"} />)}
      </div>}
      {list.items.length > 0 && <div className="anime-pagination">
        <button disabled={page <= 1} onClick={() => update("page", String(page - 1))}>Previous</button>
        <span>Page {page}{list.total ? " · " + list.total.toLocaleString() + " titles" : ""}</span>
        <button disabled={!list.hasNextPage} onClick={() => update("page", String(page + 1))}>Next</button>
      </div>}
    </main>
  );
}
