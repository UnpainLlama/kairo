import { useMemo, useState } from "react";
import { useAnimeData } from "../hooks/useAnimeData";
import { normalizeAnimeList } from "../lib/normalize";
import { AnimeCard } from "../components/AnimeCard";
import { PageHeading, RequestState } from "./StateViews";

export function SchedulePage() {
  const [page,setPage]=useState(1); const path=useMemo(()=>`/schedule?page=${page}&per_page=24`,[page]);
  const request=useAnimeData<unknown>(path); const list=normalizeAnimeList(request.data);
  return <main className="anime-content-page"><PageHeading title="Airing schedule" description="See what is airing across the anime catalogue."/>
    <RequestState loading={request.loading} error={request.error} empty={!request.loading&&!request.error&&!list.items.length}/>
    {list.items.length>0&&<div className="anime-grid">{list.items.map((anime)=><AnimeCard key={anime.id} anime={anime}/>)}</div>}
    {list.items.length>0&&<div className="anime-pagination"><button disabled={page<=1} onClick={()=>setPage((v)=>v-1)}>Previous</button><span>Page {page}</span><button disabled={!list.hasNextPage} onClick={()=>setPage((v)=>v+1)}>Next</button></div>}
  </main>;
}
