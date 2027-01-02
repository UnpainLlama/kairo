import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, ChevronLeft, ChevronRight, Play, Plus, Star } from 'lucide-react';
import { apiGet, ApiError } from '../lib/api';
import { useAccountScope } from '../hooks/useAccountScope';
import { loadMovieProgress } from '../lib/movieProgress';
import type { MovieSummary } from '../lib/movies';
import type { MediaGenre, MediaPage, MediaQueryType, MediaSummary } from '../lib/media';
import { isMediaReleased, mediaHref, uniqueMediaSummaries } from '../lib/media';
import { MovieRail, RowSkeleton } from '../components/MovieCard';
import TvEpisodeProgressRail from '../components/TvEpisodeProgressRail';
import { loadTvEpisodeProgress } from '../lib/tvEpisodeProgress';
import type { TvEpisodeProgressEntry } from '../lib/tvEpisodeProgressStorage';
import { MediaRail } from '../components/MediaCard';
import { TitleModal } from '../components/TitleDetail';
import { MyListProvider, useMyList } from '../lib/useMyList';
import { normalizeAnimeList, normalizeLatestAnimeEpisodes, type AnimeEpisodeLite, type AnimeTitleLite } from '../lib/animeCatalog';
import { readAnimeLocalActivity, type AnimeWatchHistoryEntry } from '../lib/animeLocalActivity';
import '../styles-netflix.css';

type HomeData={trending:MediaSummary[];popular:MediaSummary[];topRated:MediaSummary[];upcoming:MediaSummary[];nowPlaying:MediaSummary[];airingToday:MediaSummary[];genres:MediaGenre[];failedSections:number};
const EMPTY:HomeData={trending:[],popular:[],topRated:[],upcoming:[],nowPlaying:[],airingToday:[],genres:[],failedSections:0};
const GENRE_ROWS=8;
function mediaFilter(value:string|null):MediaQueryType{return value==='movie'||value==='tv'?value:'all';}

async function loadHome(signal:AbortSignal,type:MediaQueryType):Promise<HomeData>{
 const params=(kind:string,mediaType=type)=>new URLSearchParams({type:mediaType,kind,page:'1'}).toString();
 const genreRequests=type==='all'?[apiGet<{items:MediaGenre[]}>('/media/genres?type=movie&language=en-US',signal),apiGet<{items:MediaGenre[]}>('/media/genres?type=tv&language=en-US',signal)]:[apiGet<{items:MediaGenre[]}>('/media/genres?type='+type+'&language=en-US',signal)];
 const results=await Promise.allSettled([
  apiGet<MediaPage>('/media/discover?'+params('trending_week'),signal),
  apiGet<MediaPage>('/media/discover?'+params('popular'),signal),
  apiGet<MediaPage>('/media/discover?'+params('top_rated'),signal),
  apiGet<MediaPage>('/media/discover?'+params('upcoming'),signal),
  apiGet<MediaPage>('/media/discover?'+params('now_playing'),signal),
  type==='movie'?Promise.resolve({items:[],page:1,totalPages:0,totalResults:0} satisfies MediaPage):apiGet<MediaPage>('/media/discover?'+params('airing_today','tv'),signal),
  Promise.all(genreRequests)
 ]);
 if(signal.aborted)throw new DOMException('Aborted','AbortError');
 const failedSections=results.filter(r=>r.status==='rejected').length;
 if(failedSections===results.length){const failed=results.find(r=>r.status==='rejected');throw failed?.status==='rejected'?failed.reason:new Error('Could not load titles.');}
 const value=<T,>(i:number,fallback:T):T=>{const r=results[i];return r?.status==='fulfilled'?r.value as T:fallback;};
 const genreGroups=value<{items:MediaGenre[]}[]>(6,[]);
 const movieGenres=genreGroups[0]?.items??[],tvGenres=genreGroups[1]?.items??[];
 const genres=type==='all'?Array.from({length:Math.max(movieGenres.length,tvGenres.length)},(_,i)=>[movieGenres[i],tvGenres[i]]).flat().filter((g):g is MediaGenre=>Boolean(g)):genreGroups.flatMap(g=>g.items);
 return {trending:uniqueMediaSummaries(value(0,{items:[]}).items),popular:uniqueMediaSummaries(value(1,{items:[]}).items),topRated:uniqueMediaSummaries(value(2,{items:[]}).items),upcoming:uniqueMediaSummaries(value(3,{items:[]}).items),nowPlaying:uniqueMediaSummaries(value(4,{items:[]}).items),airingToday:uniqueMediaSummaries(value(5,{items:[]}).items),genres,failedSections};
}

function GenreRow({genre}:{genre:MediaGenre}){
 const holder=useRef<HTMLDivElement>(null);const [items,setItems]=useState<MediaSummary[]|null>(null);const [visible,setVisible]=useState(false);const typeLabel=genre.mediaType==='tv'?'TV Shows':'Movies';
 useEffect(()=>{const node=holder.current;if(!node||typeof IntersectionObserver==='undefined'){setVisible(true);return;}const observer=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting)){setVisible(true);observer.disconnect();}},{rootMargin:'500px 0px'});observer.observe(node);return()=>observer.disconnect();},[]);
 useEffect(()=>{if(!visible)return;const controller=new AbortController();const query=new URLSearchParams({type:genre.mediaType,kind:'popular',page:'1',genres:genre.externalId});apiGet<MediaPage>('/media/discover?'+query.toString(),controller.signal).then(page=>{if(!controller.signal.aborted)setItems(uniqueMediaSummaries(page.items));}).catch(()=>{if(!controller.signal.aborted)setItems([]);});return()=>controller.abort();},[visible,genre.externalId,genre.mediaType]);
 return <div ref={holder}>{items===null?<RowSkeleton title={genre.name+' '+typeLabel}/>:<MediaRail title={genre.name+' '+typeLabel} items={items} to={'/movies/browse/genre-'+genre.mediaType+'-'+genre.externalId}/>}</div>;
}

function Billboard({media}:{media:MediaSummary}){
 const [,setParams]=useSearchParams();
 const openTvDetails=(event:MouseEvent<HTMLAnchorElement>)=>{
  if(media.mediaType!=='tv'||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
  event.preventDefault();
  setParams(current=>{const next=new URLSearchParams(current);next.set('tvid',media.externalId);return next;});
 };
 const list=useMyList();const isMovie=media.mediaType==='movie';const inList=list.get(media).status==='watchlist';
 const year=media.releaseYear ?? media.releaseDate?.slice(0,4);
 const matchScore=media.voteAverage !== null && media.voteAverage > 0 ? Math.round(media.voteAverage * 10) : null;
 return <header className="nf-billboard">{media.backdropUrl&&<img className="nf-bb-art" src={media.backdropUrl} alt="" fetchPriority="high" referrerPolicy="no-referrer"/>}<div className="nf-bb-fade"/>
  <div className="nf-bb-info">
   <p className="nf-bb-tag"><i aria-hidden="true"/>{isMovie?'FEATURED MOVIE':'FEATURED SERIES'}</p>
   <h1 className="nf-bb-title"><Link to={mediaHref(media)}>{media.title}</Link></h1>
   <div className="nf-bb-meta">{year&&<span>{year}</span>}{matchScore !== null && <span><Star size={13} fill="currentColor"/> {matchScore}% match</span>}<span>{isMovie?'Film':'TV series'}</span></div>
   {media.overview&&<p className="nf-bb-text">{media.overview}</p>}
   <div className="nf-bb-buttons">{isMovie?<Link to={mediaHref(media)+'/watch'} className="nf-btn play"><Play size={18} fill="currentColor" aria-hidden="true"/> Play</Link>:<Link to={mediaHref(media)} className="nf-btn play" onClick={openTvDetails}>View details</Link>}<button type="button" className="nf-btn list" aria-pressed={inList} aria-busy={!list.ready||list.busy} disabled={!list.ready||list.busy} onClick={()=>void list.update(media,{status:inList?null:'watchlist'})}>{inList?<Check size={18} aria-hidden="true"/>:<Plus size={18} aria-hidden="true"/>} My List</button></div>
   {list.error&&<p className="nf-detail-note" role="alert">{list.error} <button type="button" onClick={list.retry}>Retry</button></p>}
  </div>
 </header>;
}


function episodeAge(value?: string): string {
 if (!value) return 'Recently aired';
 const timestamp = new Date(value).getTime();
 if (!Number.isFinite(timestamp)) return 'Recently aired';
 const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
 if (minutes < 1) return 'Just now';
 if (minutes < 60) return minutes + 'm ago';
 const hours = Math.floor(minutes / 60);
 return hours < 24 ? hours + 'h ago' : Math.floor(hours / 24) + 'd ago';
}

function episodeHref(episode: AnimeEpisodeLite): string {
 return episode.airType === 'sub' || Boolean(episode.malId)
  ? '/anime/watch/' + encodeURIComponent(episode.route) + '/' + episode.episodeNumber
  : '/title/anime/' + encodeURIComponent(episode.id);
}

function LatestAnimeEpisodes() {
 const [airType,setAirType]=useState<'sub'|'dub'>('sub');
 const [page,setPage]=useState(1);
 const [episodes,setEpisodes]=useState<AnimeEpisodeLite[]>([]);
 const [totalPages,setTotalPages]=useState(1);
 const [hasNext,setHasNext]=useState(false);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 const [retry,setRetry]=useState(0);
 useEffect(()=>{
  const controller=new AbortController();
  setLoading(true);setError('');
  const timezone=Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Kigali';
  const query=new URLSearchParams({airType,page:String(page),limit:'12',tz:timezone});
  fetch('/api/anime/animeschedule/latest-episodes?'+query.toString(),{credentials:'same-origin',headers:{Accept:'application/json'},cache:'no-store',signal:controller.signal})
   .then(async response=>{const payload=await response.json().catch(()=>null);if(!response.ok||!payload?.success)throw new Error(payload?.error?.message??'Latest Anime episodes are unavailable.');return payload;})
   .then(payload=>{if(controller.signal.aborted)return;const feed=normalizeLatestAnimeEpisodes(payload);setEpisodes(feed.airType===airType&&feed.page===page?feed.episodes:[]);setTotalPages(feed.totalPages);setHasNext(feed.hasNextPage);})
   .catch(caught=>{if(!controller.signal.aborted)setError(caught instanceof Error?caught.message:'Latest Anime episodes are unavailable.');})
   .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return()=>controller.abort();
 },[airType,page,retry]);
 function setType(value:'sub'|'dub'){setAirType(value);setPage(1);}
 return <section className="kairo-home-anime-feed" aria-labelledby="kairo-latest-episodes-heading">
  <div className="kairo-home-section-head">
   <div><span className="kairo-home-eyebrow">ANIME SCHEDULE</span><h2 id="kairo-latest-episodes-heading">Latest Episodes</h2></div>
   <div className="kairo-home-feed-controls">
    <div className="kairo-home-segment" role="group" aria-label="Episode audio">
     <button type="button" aria-pressed={airType==='sub'} className={airType==='sub'?'active':''} onClick={()=>setType('sub')}>Sub</button>
     <button type="button" aria-pressed={airType==='dub'} className={airType==='dub'?'active':''} onClick={()=>setType('dub')}>Dub</button>
    </div>
    {totalPages>1&&<div className="kairo-home-feed-pagination">
     <button type="button" aria-label="Previous episode page" disabled={page<=1||loading} onClick={()=>setPage(current=>Math.max(1,current-1))}><ChevronLeft size={16}/></button>
     <span>{page} / {totalPages}</span>
     <button type="button" aria-label="Next episode page" disabled={!hasNext||loading} onClick={()=>setPage(current=>current+1)}><ChevronRight size={16}/></button>
    </div>}
   </div>
  </div>
  {airType==='dub'&&<p className="kairo-home-feed-note">Dub releases are listed here; playback is available when an AnimeSchedule MyAnimeList mapping is present.</p>}
  {error&&<div className="kairo-home-feed-state" role="alert"><span>{error}</span><button type="button" onClick={()=>setRetry(value=>value+1)}>Retry</button></div>}
  {loading&&episodes.length===0&&<div className="kairo-home-episode-grid" aria-label="Loading latest episodes" role="status">{Array.from({length:6},(_,index)=><div className="kairo-home-episode-skeleton" key={index}/>)}</div>}
  {!loading&&!error&&episodes.length===0&&<div className="kairo-home-feed-state">No recently aired {airType.toUpperCase()} episodes were found.</div>}
  {episodes.length>0&&<div className="kairo-home-episode-grid">
   {episodes.map(episode=>{
    const numberLabel=episode.subtractedEpisodeNumber&&episode.subtractedEpisodeNumber<episode.episodeNumber?episode.subtractedEpisodeNumber+'–'+episode.episodeNumber:String(episode.episodeNumber);
    return <Link to={episodeHref(episode)} className="kairo-home-episode-card" key={episode.route+'-'+episode.episodeNumber+'-'+episode.airType}>
     <span className="kairo-home-episode-art">{episode.coverImage?<img src={episode.coverImage} alt="" loading="lazy" decoding="async"/>:<span className="kairo-home-episode-placeholder"/>}
      <b>EP {numberLabel}</b><small>{episodeAge(episode.episodeDate)}</small>
     </span>
     <span className="kairo-home-episode-facts">{episode.format&&<i>{episode.format}</i>}{episode.year&&<i>{episode.year}</i>}{episode.averageScore!==undefined&&<i>★ {Math.round(episode.averageScore)}%</i>}</span>
     <strong>{episode.title}</strong>
     {episode.nativeTitle&&episode.nativeTitle!==episode.title&&<small className="kairo-home-episode-native">{episode.nativeTitle}</small>}
    </Link>;
   })}
  </div>}
 </section>;
}

function PopularAnimeSection() {
 const [items,setItems]=useState<AnimeTitleLite[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState('');
 useEffect(()=>{
  const controller=new AbortController();
  fetch('/api/anime/animeschedule/catalogue?page=1&sort=POPULARITY_DESC',{credentials:'same-origin',headers:{Accept:'application/json'},cache:'no-store',signal:controller.signal})
   .then(async response=>{const payload=await response.json().catch(()=>null);if(!response.ok||!payload?.success)throw new Error(payload?.error?.message??'Popular Anime is unavailable.');return payload;})
   .then(payload=>{if(!controller.signal.aborted)setItems(normalizeAnimeList(payload).items.slice(0,12));})
   .catch(caught=>{if(!controller.signal.aborted)setError(caught instanceof Error?caught.message:'Popular Anime is unavailable.');})
   .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  return()=>controller.abort();
 },[]);
 if(error||(!loading&&!items.length))return null;
 return <section className="kairo-home-popular-anime" aria-labelledby="kairo-popular-anime-heading">
  <div className="kairo-home-section-head"><div><span className="kairo-home-eyebrow">DISCOVER MORE</span><h2 id="kairo-popular-anime-heading">Popular Anime</h2></div><Link to="/browse?genre=anime">Browse Anime <ArrowRight size={15}/></Link></div>
  {loading?<div className="kairo-home-anime-grid">{Array.from({length:6},(_,index)=><div className="kairo-home-anime-skeleton" key={index}/>)}</div>:
   <div className="kairo-home-anime-grid">{items.map(item=><Link to={'/title/anime/'+encodeURIComponent(item.id)} className="kairo-home-anime-card" key={item.id}>
    <span>{item.coverImage?<img src={item.coverImage} alt="" loading="lazy" decoding="async"/>:<i/>}</span><strong>{item.title}</strong><small>{[item.format,item.year??item.seasonYear].filter(Boolean).join(' · ')||'Anime'}</small>
   </Link>)}</div>}
 </section>;
}


function AnimeContinueWatchingRail() {
 const [items,setItems]=useState<AnimeWatchHistoryEntry[]>([]);
 useEffect(()=>{
  const refresh=()=>setItems(readAnimeLocalActivity().history.filter(item=>Number(item.progressPercent)<98&&Number(item.positionSeconds)>0).slice(0,12));
  refresh();
  window.addEventListener('storage',refresh);
  window.addEventListener('focus',refresh);
  window.addEventListener('kairo:anime-activity-change',refresh);
  return()=>{
   window.removeEventListener('storage',refresh);
   window.removeEventListener('focus',refresh);
   window.removeEventListener('kairo:anime-activity-change',refresh);
  };
 },[]);
 if(!items.length)return null;
 return <section className="kairo-home-anime-feed" aria-labelledby="kairo-anime-continue-heading">
  <div className="kairo-home-section-head"><div><span className="kairo-home-eyebrow">PICK UP WHERE YOU LEFT OFF</span><h2 id="kairo-anime-continue-heading">Continue Watching Anime</h2></div><Link to="/library?filter=continue">View Library <ArrowRight size={15}/></Link></div>
  <div className="kairo-home-continue-anime-grid">
   {items.map(item=>{
    const percent=Math.max(0,Math.min(100,Number(item.progressPercent)||0));
    return <Link className="kairo-home-continue-anime-card" to={'/anime/watch/'+encodeURIComponent(item.animeId)+'/'+item.episodeNumber} key={item.animeId+':'+item.episodeNumber}>
     <span className="kairo-home-continue-anime-art">{item.coverImage?<img src={item.coverImage} alt="" loading="lazy" decoding="async"/>:<i/>}<b>EP {item.episodeNumber}</b><span className="kairo-home-continue-progress"><i style={{width:percent+'%'}}/></span></span>
     <strong>{item.animeTitle}</strong><small>{item.episodeTitle||'Episode '+item.episodeNumber} · {Math.round(percent)}% watched</small>
    </Link>;
   })}
  </div>
 </section>;
}

function HomeContent(){
 const [params]=useSearchParams();const type=mediaFilter(params.get('type'));const [data,setData]=useState<HomeData>(EMPTY);const [loading,setLoading]=useState(true);const [error,setError]=useState<ApiError|null>(null);const [refresh,setRefresh]=useState(0);const {accountId,mediaScopeId,resolved:accountResolved,error:accountError,retry:retryAccount}=useAccountScope();const [continueWatching,setContinueWatching]=useState<MovieSummary[]>([]);const [progressLoading,setProgressLoading]=useState(true);const [progressError,setProgressError]=useState('');const [progressRetry,setProgressRetry]=useState(0);const [continueTv,setContinueTv]=useState<TvEpisodeProgressEntry[]>([]);const [tvProgressLoading,setTvProgressLoading]=useState(true);const [tvProgressError,setTvProgressError]=useState('');const [tvProgressRetry,setTvProgressRetry]=useState(0);
 const load=useCallback((signal:AbortSignal)=>{setLoading(true);setError(null);loadHome(signal,type).then(result=>{if(!signal.aborted)setData(result);}).catch(caught=>{if(signal.aborted||(caught instanceof DOMException&&caught.name==='AbortError'))return;setError(caught instanceof ApiError?caught:new ApiError(0,'MEDIA_UNAVAILABLE','Could not load titles.'));setData(EMPTY);}).finally(()=>{if(!signal.aborted)setLoading(false);});},[type]);
 useEffect(()=>{const controller=new AbortController();load(controller.signal);return()=>controller.abort();},[load,refresh]);
 useEffect(()=>{if(!accountResolved||type==='tv'){setContinueWatching([]);setProgressLoading(false);return;}const controller=new AbortController();setProgressLoading(true);setProgressError('');if(accountError){setContinueWatching([]);setProgressError('Account status could not be verified, so synced Movie progress is unavailable.');setProgressLoading(false);return()=>controller.abort();}loadMovieProgress(mediaScopeId,controller.signal,24,true).then(entries=>{if(!controller.signal.aborted)setContinueWatching(entries.map(entry=>({...entry,watchProgress:entry.watchProgress})));}).catch(caught=>{if(!controller.signal.aborted)setProgressError(caught instanceof Error?caught.message:'Could not load Continue Watching.');}).finally(()=>{if(!controller.signal.aborted)setProgressLoading(false);});return()=>controller.abort();},[accountId,mediaScopeId,accountResolved,accountError,progressRetry,type]);
 useEffect(()=>{if(!accountResolved||type==='movie'){setContinueTv([]);setTvProgressLoading(false);return;}const controller=new AbortController();setTvProgressLoading(true);setTvProgressError('');if(accountError){setContinueTv([]);setTvProgressError('Account status could not be verified, so synced TV progress is unavailable.');setTvProgressLoading(false);return()=>controller.abort();}loadTvEpisodeProgress(mediaScopeId,controller.signal,24,true).then(entries=>{if(!controller.signal.aborted)setContinueTv(entries);}).catch(caught=>{if(!controller.signal.aborted)setTvProgressError(caught instanceof Error?caught.message:'Could not load Continue Watching TV episodes.');}).finally(()=>{if(!controller.signal.aborted)setTvProgressLoading(false);});return()=>controller.abort();},[accountId,mediaScopeId,accountResolved,accountError,tvProgressRetry,type]);
 const featured=data.trending.find(item=>item.backdropUrl)??data.popular.find(item=>item.backdropUrl)??null;const disabled=error?.code==='MOVIES_DISABLED';const typeLabel=type==='tv'?'TV Shows':type==='movie'?'Movies':'Titles';const nowLabel=type==='tv'?'Currently Airing':type==='movie'?'New Releases':'New Releases & Airing';const browseHref=(category:string)=>'/browse?category='+encodeURIComponent(category)+(type==='all'?'':'&type='+type);const topTenLabel='Top Picks For You';const topTen=uniqueMediaSummaries(data.trending.filter(item=>isMediaReleased(item))).slice(0,10);
 return <div className="nf nf-bleed nf-home">{featured?<Billboard media={featured}/>:loading?<div className="nf-billboard nf-skel" role="status" aria-label="Loading featured title"/>:<div className="nf-top-space"/>}
 {error&&<div className="nf-message" role="alert"><h2>{disabled?'Movies are not available yet':'Something went wrong'}</h2><p>{disabled?'Please check back soon.':error.message}</p>{!disabled&&<button type="button" className="nf-btn play" onClick={()=>setRefresh(v=>v+1)}>Try again</button>}</div>}
 <div className="nf-rows">
  {data.failedSections>0&&!loading&&<p className="nf-detail-note" role="status">{data.failedSections} Movies/TV sections could not load. Other sections remain available.</p>}
  {loading&&<RowSkeleton title={topTenLabel}/>}
  {!loading&&<MediaRail title={topTenLabel} items={topTen} to={browseHref('trending')}/>}
  <LatestAnimeEpisodes/>
  <PopularAnimeSection/>
  <AnimeContinueWatchingRail/>
  {type!=='tv'&&progressLoading&&<RowSkeleton title={type==='all'?'Continue Watching Movies':'Continue Watching'}/>}
  {type!=='tv'&&!progressLoading&&continueWatching.length>0&&<MovieRail title={type==='all'?'Continue Watching Movies':'Continue Watching'} items={continueWatching} to="/my-list"/>}
  {type!=='tv'&&progressError&&<p className="nf-detail-note" role="status">{progressError} <button type="button" onClick={()=>accountError?retryAccount():setProgressRetry(v=>v+1)}>Retry</button></p>}
  {type!=='movie'&&tvProgressLoading&&<RowSkeleton title={type==='all'?'Continue Watching TV':'Continue Watching'}/>}
  {type!=='movie'&&!tvProgressLoading&&continueTv.length>0&&<TvEpisodeProgressRail title={type==='all'?'Continue Watching TV':'Continue Watching'} items={continueTv}/>}
  {type!=='movie'&&tvProgressError&&<p className="nf-detail-note" role="status">{tvProgressError} <button type="button" onClick={()=>accountError?retryAccount():setTvProgressRetry(v=>v+1)}>Retry</button></p>}
  {loading&&['Popular '+typeLabel,'Top Rated '+typeLabel].map(label=><RowSkeleton key={label} title={label}/>)}
  {!loading&&<>
   <MediaRail title={'Popular '+typeLabel} items={data.popular} to={browseHref('popular')}/>
   <MediaRail title={'Trending '+typeLabel} items={data.trending.slice(10)} to={browseHref('trending')}/>
   <MediaRail title={'Top Rated '+typeLabel} items={data.topRated} to={browseHref('top-rated')}/>
   <MediaRail title={nowLabel} items={type==='tv'?data.airingToday:data.nowPlaying} to={browseHref(type==='tv'?'airing-today':'now-playing')}/>
   {type==='all'&&<MediaRail title="Airing Today" items={data.airingToday} to={browseHref('airing-today')}/>}
   <MediaRail title="Coming Soon" items={data.upcoming} to={browseHref('upcoming')}/>
   {data.genres.slice(0,GENRE_ROWS).map(genre=><GenreRow key={genre.mediaType+':'+genre.externalId} genre={genre}/>)}
   <MediaRail title="New & Popular" items={data.trending} to="/new-and-popular"/>
  </>}
 </div>
 {!loading&&!error&&!featured&&<div className="nf-message"><h2>No {type==='all'?'titles':typeLabel.toLowerCase()} available right now.</h2><p>Search for a title or try again later.</p><Link to="/search" className="nf-btn play">Search</Link></div>}</div>;
}

export default function MoviesHomePage(){return <MyListProvider><HomeContent/><TitleModal/></MyListProvider>;}
