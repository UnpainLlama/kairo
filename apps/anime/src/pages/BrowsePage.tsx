import { useMemo } from "react";
import { useParams, useSearchParams } from "react-router-dom";
import { AnimeSection } from "../components/AnimeSection";
import { useAnimeData } from "../hooks/useAnimeData";
import { normalizeAnimeList, normalizeNameList } from "../lib/normalize";
import { PageHeading, RequestState } from "./StateViews";

const categories: Record<string, string> = { trending: "Trending anime", popular: "Popular anime", top: "Top-rated anime", upcoming: "Upcoming anime", recent: "Recently airing" };
export function BrowsePage() {
  const { category = "" } = useParams();
  const [params, setParams] = useSearchParams();
  const page = Math.max(1, Number(params.get("page") ?? "1") || 1);
  const title = categories[category] ?? "Browse anime";
  const path = useMemo(() => {
    const query = new URLSearchParams(params); query.set("page", String(page)); query.set("per_page", "24");
    const hasFilters = ["genre","tag","year","season","format","status","sort"].some((key) => query.has(key));
    return category && !hasFilters ? `/browse/${encodeURIComponent(category)}?${query}` : `/browse?${query}`;
  }, [category, params, page]);
  const request = useAnimeData<unknown>(path);
  const list = normalizeAnimeList(request.data);
  const genresRequest = useAnimeData<unknown>("/genres");
  const genres = normalizeNameList(genresRequest.data);
  function update(key: string, value: string) { const next = new URLSearchParams(params); if (value) next.set(key, value); else next.delete(key); if (key !== "page") next.delete("page"); setParams(next); }

  return <main className="anime-content-page">
    <PageHeading title={title} description="Explore Kitsu titles and narrow the catalogue by season, format, status or genre." />
    <div className="anime-filters">
      <label>Genre<select value={params.get("genre") ?? ""} onChange={(event) => update("genre", event.target.value)}><option value="">All genres</option>{(genres.length ? genres : ["Action","Adventure","Comedy","Drama","Fantasy","Mystery","Romance","Sci-Fi"]).map((v) => <option key={v}>{v}</option>)}</select></label>
      <label>Year<select value={params.get("year") ?? ""} onChange={(event) => update("year", event.target.value)}><option value="">Any year</option>{Array.from({length:36},(_,i)=>String(new Date().getFullYear()-i)).map((v)=><option key={v}>{v}</option>)}</select></label>
      <label>Season<select value={params.get("season") ?? ""} onChange={(event) => update("season", event.target.value)}><option value="">Any season</option>{["WINTER","SPRING","SUMMER","FALL"].map((v)=><option key={v}>{v}</option>)}</select></label>
      <label>Format<select value={params.get("format") ?? ""} onChange={(event) => update("format", event.target.value)}><option value="">All formats</option>{["TV","MOVIE","OVA","ONA","SPECIAL"].map((v)=><option key={v}>{v}</option>)}</select></label>
      <label>Status<select value={params.get("status") ?? ""} onChange={(event) => update("status", event.target.value)}><option value="">Any status</option><option value="RELEASING">Airing</option><option value="FINISHED">Finished</option><option value="NOT_YET_RELEASED">Upcoming</option></select></label>
      <label>Sort<select value={params.get("sort") ?? "POPULARITY_DESC"} onChange={(event) => update("sort", event.target.value)}><option value="POPULARITY_DESC">Popularity</option><option value="SCORE_DESC">Score</option><option value="TRENDING_DESC">Trending</option><option value="START_DATE_DESC">Newest</option><option value="TITLE_ROMAJI">Title</option></select></label>
    </div>
    <RequestState loading={request.loading} error={request.error} empty={!request.loading && !request.error && list.items.length === 0} />
    {list.items.length > 0 && <AnimeSection title={title} items={list.items} />}
    {list.items.length > 0 && <div className="anime-pagination"><button disabled={page <= 1} onClick={() => update("page", String(page - 1))}>Previous</button><span>Page {page}{list.total ? ` · ${list.total.toLocaleString()} titles` : ""}</span><button disabled={!list.hasNextPage} onClick={() => update("page", String(page + 1))}>Next</button></div>}
  </main>;
}
