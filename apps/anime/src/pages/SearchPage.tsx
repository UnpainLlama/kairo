import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { AnimeSection } from "../components/AnimeSection";
import { useAnimeData } from "../hooks/useAnimeData";
import { normalizeAnimeList } from "../lib/normalize";
import { PageHeading, RequestState } from "./StateViews";

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  const page = Math.max(1, Number(params.get("page") ?? "1") || 1);
  const path = useMemo(() => query.trim().length >= 2 ? `/search?query=${encodeURIComponent(query.trim())}&page=${page}&per_page=24` : "/browse/trending?page=1&per_page=24", [query, page]);
  const request = useAnimeData<unknown>(path);
  const list = normalizeAnimeList(request.data);
  function setQuery(value: string) { const next = new URLSearchParams(params); next.set("q", value); next.delete("page"); setParams(next, { replace: true }); }
  function changePage(nextPage: number) { const next = new URLSearchParams(params); next.set("page", String(nextPage)); setParams(next); }

  return <main className="anime-content-page">
    <PageHeading title="Search anime" description="Find series, films and specials across the Miruro catalogue." />
    <form className="anime-search-form" onSubmit={(event) => { event.preventDefault(); setQuery(query); }}>
      <label className="sr-only" htmlFor="anime-search">Search anime titles</label><input id="anime-search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search anime titles…" autoComplete="off" /><button type="submit">Search</button>
    </form>
    <RequestState loading={request.loading} error={request.error} empty={!request.loading && !request.error && list.items.length === 0} emptyText={query ? "No titles matched this search." : "No trending titles are available."} />
    {list.items.length > 0 && <AnimeSection title={query ? `Results for “${query}”` : "Trending anime"} items={list.items} />}
    {query && list.items.length > 0 && <div className="anime-pagination"><button type="button" disabled={page <= 1} onClick={() => changePage(page - 1)}>Previous</button><span>Page {page}{list.total ? ` · ${list.total.toLocaleString()} titles` : ""}</span><button type="button" disabled={!list.hasNextPage} onClick={() => changePage(page + 1)}>Next</button></div>}
  </main>;
}
