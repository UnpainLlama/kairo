import { useMemo, useState } from "react";
import { AnimeSection } from "../components/AnimeSection";
import { useAnimeData } from "../hooks/useAnimeData";
import { normalizeAnimeList } from "../lib/normalize";
import { PageHeading, RequestState } from "./StateViews";
function currentSeason(): string { const month = new Date().getMonth(); if (month <= 2) return "WINTER"; if (month <= 5) return "SPRING"; if (month <= 8) return "SUMMER"; return "FALL"; }
export function SeasonalPage() {
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [season, setSeason] = useState(currentSeason());
  const path = useMemo(() => `/seasonal?year=${year}&season=${season}`, [year, season]);
  const request = useAnimeData<unknown>(path); const list = normalizeAnimeList(request.data);
  return <main className="anime-content-page"><PageHeading title="Seasonal anime" description="Browse anime released in a particular season." />
    <div className="anime-season-controls"><label>Year<select value={year} onChange={(event)=>setYear(event.target.value)}>{Array.from({length:20},(_,i)=>String(new Date().getFullYear()+1-i)).map((v)=><option key={v}>{v}</option>)}</select></label>
      <label>Season<select value={season} onChange={(event)=>setSeason(event.target.value)}>{["WINTER","SPRING","SUMMER","FALL"].map((v)=><option key={v}>{v}</option>)}</select></label></div>
    <RequestState loading={request.loading} error={request.error} empty={!request.loading&&!request.error&&list.items.length===0} />{list.items.length>0&&<AnimeSection title={`${season} ${year}`} items={list.items}/>}
  </main>;
}
