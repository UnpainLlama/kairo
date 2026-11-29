import { Link, useParams } from "react-router-dom";
import { useAnimeData } from "../hooks/useAnimeData";
import { normalizeAnimeDetail } from "../lib/normalize";
import { RequestState, PageHeading } from "./StateViews";
type UnknownRecord=Record<string,unknown>;
function record(value:unknown):UnknownRecord|null{return typeof value==="object"&&value!==null&&!Array.isArray(value)?value as UnknownRecord:null;}

export function WatchGuidePage() {
  const {id=""}=useParams(); const valid=/^\d+$/.test(id);
  const request=useAnimeData<unknown>(valid?`/episodes/${encodeURIComponent(id)}`:null);
  const titleRequest=useAnimeData<unknown>(valid?`/detail/${encodeURIComponent(id)}`:null);
  const anime=normalizeAnimeDetail(titleRequest.data); const root=record(request.data);
  const providers=record(root?.providers)??record(record(root?.results)?.providers)??{};
  const rows=Object.entries(providers).map(([name,value])=>({name,value:record(value)})).filter((v)=>v.value!==null);
  return <main className="anime-content-page"><PageHeading eyebrow="EPISODE GUIDE" title={anime?.title??"Episode guide"} description="Choose an episode and a provider. Playback will be enabled after the embed contract is verified."/>
    <RequestState loading={request.loading||titleRequest.loading} error={request.error??titleRequest.error}/>
    {!rows.length&&!request.loading&&!request.error&&<div className="anime-state">No episode providers are currently returning episode lists for this title.</div>}
    {rows.map(({name,value})=>{const eps=record(value?.episodes);const sub=Array.isArray(eps?.sub)?eps.sub:[];const dub=Array.isArray(eps?.dub)?eps.dub:[];return <section className="anime-provider-block" key={name}><h2>{name}</h2>
      {([{label:"Sub",rows:sub},{label:"Dub",rows:dub}] as const).map((group)=>group.rows.length>0&&<div key={group.label} className="anime-episode-group"><h3>{group.label}</h3><div className="anime-episode-list">
        {group.rows.map((item,index)=>{const ep=record(item);const slug=typeof ep?.id==="string"?ep.id.split("/").filter(Boolean).at(-1)??"":"";const number=String(ep?.number??ep?.episodeNumber??index+1);return <div className="anime-episode-item" key={slug||number}><span>Episode {number}</span><span>{String(ep?.title??"")}</span><Link to={`/watch/${id}/${number}?provider=${encodeURIComponent(name)}&category=${group.label.toLowerCase()}&slug=${encodeURIComponent(slug)}`}>Select</Link></div>;})}
      </div></div>)}</section>;})}
    <p className="anime-note">This step exposes episode listings only. The separate Miruro embed and M3U8 playback flows still require verification before a player is enabled.</p>
  </main>;
}
