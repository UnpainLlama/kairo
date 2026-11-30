import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { Search, SlidersHorizontal } from "lucide-react";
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
    if (query.trim().length < 2) return "/browse/trending?page=1&per_page=24";
    const filters = new URLSearchParams();
    filters.set("query", query.trim());
    filters.set("page", String(page));
    filters.set("per_page", "24");
    for (const key of filterKeys) {
      const value = params.get(key);
      if (value) filters.set(key, value);
    }
    return `/search?${filters.toString()}`;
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
  function changePage(nextPage: number) { const next = new URLSearchParams(params); next.set("page", String(nextPage)); setParams(next); }
  function resetFilters() {
    const next = new URLSearchParams();
    if (query.trim()) next.set("q", query.trim());
    setParams(next);
  }

  return (
    <main className="anime-content-page anime-search-page">
      <div className="anime-page-heading">
        <span><Search size={13} /> KAIRO DISCOVERY</span>
        <h1>Search</h1>
        <p>Simple when you want it, specific when you need it. Search the Kitsu anime catalogue.</p>
      </div>

      <div className="anime-search-tabs" aria-label="Search type">
        <button className="is-active" type="button">Anime</button>
        <button type="button" disabled title="Staff search is not available from the current catalogue provider">Staff</button>
        <button type="button" disabled title="Character search is not available from the current catalogue provider">Characters</button>
      </div>

      <form className="anime-search-form anime-search-form--wide" onSubmit={(event) => { event.preventDefault(); update("q", query); }}>
        <Search size={18} aria-hidden="true" />
        <label className="sr-only" htmlFor="anime-search">Search anime titles</label>
        <input id="anime-search" value={query} onChange={(event) => update("q", event.target.value)} placeholder="Search for an anime..." autoComplete="off" />
        <button type="submit">Search</button>
      </form>

      <section className="anime-filter-panel">
        <div className="anime-filter-panel__title"><span><SlidersHorizontal size={15} /> Filters</span><button onClick={resetFilters} type="button">Clear all</button></div>
        <div className="anime-filters anime-filters--search">
          <label>Genres<select value={params.get("genre") ?? ""} onChange={(event) => update("genre", event.target.value)}><option value="">All genres</option>{genres.map((v) => <option key={v}>{v}</option>)}</select></label>
          <label>Tags<input value={params.get("tag") ?? ""} onChange={(event) => update("tag", event.target.value)} placeholder="Filter by tag" /></label>
          <label>Formats<select value={params.get("format") ?? ""} onChange={(event) => update("format", event.target.value)}><option value="">All formats</option>{["TV","MOVIE","OVA","ONA","SPECIAL"].map((v)=><option key={v}>{v}</option>)}</select></label>
          <label>Status<select value={params.get("status") ?? ""} onChange={(event) => update("status", event.target.value)}><option value="">Any status</option><option value="RELEASING">Airing</option><option value="FINISHED">Finished</option><option value="NOT_YET_RELEASED">Upcoming</option></select></label>
          <label>Year<select value={params.get("year") ?? ""} onChange={(event) => update("year", event.target.value)}><option value="">Any year</option>{Array.from({length:36},(_,i)=>String(new Date().getFullYear()-i)).map((v)=><option key={v}>{v}</option>)}</select></label>
          <label>Sort<select value={params.get("sort") ?? "POPULARITY_DESC"} onChange={(event) => update("sort", event.target.value)}><option value="POPULARITY_DESC">Most popular</option><option value="TRENDING_DESC">Trending</option><option value="SCORE_DESC">Highest rated</option><option value="START_DATE_DESC">Newest</option><option value="TITLE_ROMAJI">Title</option></select></label>
        </div>
      </section>

      <div className="anime-results-heading"><span>{query ? `RESULTS FOR “${query}”` : "POPULAR TITLES"}</span>{list.total !== undefined && <span>{list.total.toLocaleString()} results</span>}</div>
      <RequestState loading={request.loading || genresRequest.loading} error={request.error ?? genresRequest.error} empty={!request.loading && !request.error && list.items.length === 0} emptyText={query ? "No titles matched this search." : "No trending titles are available."} />
      {list.items.length > 0 && <div className="anime-poster-grid">
        {list.items.map((anime) => <AnimeCard key={anime.id} anime={anime} />)}
      </div>}
      {list.items.length > 0 && query && <div className="anime-pagination"><button type="button" disabled={page <= 1} onClick={() => changePage(page - 1)}>Previous</button><span>Page {page}{list.total ? ` · ${list.total.toLocaleString()} titles` : ""}</span><button type="button" disabled={!list.hasNextPage} onClick={() => changePage(page + 1)}>Next</button></div>}
    </main>
  );
}
