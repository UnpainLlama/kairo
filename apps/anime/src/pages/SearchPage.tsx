import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { RotateCcw, Search } from "lucide-react";
import { AnimeCard } from "../components/AnimeCard";
import { useAnimeData } from "../hooks/useAnimeData";
import { normalizeAnimeList, normalizeNameList } from "../lib/normalize";
import { RequestState } from "./StateViews";

const filterKeys = ["genre", "tag", "format", "status", "year", "sort"] as const;
export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const page = Math.max(1, Number(params.get("page") ?? "1") || 1);
  const path = useMemo(() => {
    const filters = new URLSearchParams();
    filters.set("page", String(page));
    filters.set("per_page", "18");
    for (const key of filterKeys) {
      const value = params.get(key);
      if (value) filters.set(key, value);
    }
    if (query.trim().length >= 2) {
      filters.set("query", query.trim());
      return "/search?" + filters.toString();
    }
    const hasFilter = filterKeys.some((key) => Boolean(params.get(key)));
    return hasFilter ? "/browse?" + filters.toString() : "/browse/trending?" + filters.toString();
  }, [query, page, params]);
  const request = useAnimeData<unknown>(path);
  const list = normalizeAnimeList(request.data);
  const genresRequest = useAnimeData<unknown>("/genres");
  const genres = normalizeNameList(genresRequest.data);

  function update(key: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== "page") next.delete("page");
    setParams(next, { replace: key === "q" });
  }
  function changePage(nextPage: number) {
    const next = new URLSearchParams(params);
    next.set("page", String(nextPage));
    setParams(next);
  }
  function resetFilters() {
    const next = new URLSearchParams();
    if (query.trim()) next.set("q", query.trim());
    setParams(next);
  }

  return (
    <main className="anime-content-page anime-content-page--miruro anime-search-page">
      <div className="anime-page-heading anime-search-heading">
        <div><h1>Search</h1><p>Simple when you want it, extremely specific when you need it.</p></div>
        <div className="anime-search-tabs" aria-label="Search type">
          <button className="is-active" type="button" aria-current="page"><Search size={12} /> Anime</button>
          <button type="button" disabled title="Staff search is not available from the current catalogue provider">Staff</button>
          <button type="button" disabled title="Character search is not available from the current catalogue provider">Characters</button>
        </div>
      </div>

      <section className="anime-filter-row" aria-label="Search filters">
        <label>Genres<select value={params.get("genre") ?? ""} onChange={(event) => update("genre", event.target.value)}><option value="">Genres</option>{genres.map((value) => <option key={value}>{value}</option>)}</select></label>
        <label>Tags<input value={params.get("tag") ?? ""} onChange={(event) => update("tag", event.target.value)} placeholder="Tags" /></label>
        <label>Formats<select value={params.get("format") ?? ""} onChange={(event) => update("format", event.target.value)}><option value="">Formats</option>{["TV","MOVIE","OVA","ONA","SPECIAL"].map((value) => <option key={value}>{value}</option>)}</select></label>
        <label>Status<select value={params.get("status") ?? ""} onChange={(event) => update("status", event.target.value)}><option value="">Status</option><option value="RELEASING">Airing</option><option value="FINISHED">Finished</option><option value="NOT_YET_RELEASED">Upcoming</option></select></label>
        <label>Year<select value={params.get("year") ?? ""} onChange={(event) => update("year", event.target.value)}><option value="">Year</option>{Array.from({ length: 36 }, (_, index) => String(new Date().getFullYear() - index)).map((value) => <option key={value}>{value}</option>)}</select></label>
        <label>Sort<select value={params.get("sort") ?? "POPULARITY_DESC"} onChange={(event) => update("sort", event.target.value)}><option value="POPULARITY_DESC">Most Popular</option><option value="TRENDING_DESC">Trending</option><option value="SCORE_DESC">Top Rated</option><option value="START_DATE_DESC">Recently Updated</option><option value="TITLE_ROMAJI">Title</option></select></label>
        <button className="anime-filter-reset" type="button" onClick={resetFilters} aria-label="Reset filters" title="Reset filters"><RotateCcw size={16} /></button>
      </section>

      <div className="anime-results-heading anime-search-results-heading"><span>{query.trim() ? "RESULTS FOR “" + query.trim() + "”" : "POPULAR TITLES"}</span><span>Page {page}</span></div>
      <RequestState loading={request.loading || genresRequest.loading} error={request.error ?? genresRequest.error} empty={!request.loading && !request.error && list.items.length === 0} emptyText={query ? "No titles matched this search." : "No anime titles are available right now."} />
      {list.items.length > 0 && <div className="anime-poster-grid anime-search-grid">
        {list.items.map((anime) => <AnimeCard key={anime.id} anime={anime} />)}
      </div>}
      {list.items.length > 0 && <div className="anime-pagination anime-pagination--miruro">
        <button type="button" disabled={page <= 1} onClick={() => changePage(page - 1)}>Prev</button>
        <span>Page {page}{list.total ? " · " + list.total.toLocaleString() + " titles" : ""}</span>
        <button type="button" disabled={!list.hasNextPage} onClick={() => changePage(page + 1)}>Next</button>
      </div>}
    </main>
  );
}
