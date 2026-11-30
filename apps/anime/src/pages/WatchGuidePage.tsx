import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Hls from "hls.js";
import { ArrowLeft, ListVideo, Play, Radio, ShieldCheck } from "lucide-react";
import { useAnimeData } from "../hooks/useAnimeData";
import { normalizeAnimeDetail, stripHtml } from "../lib/normalize";
import { RequestState } from "./StateViews";
import { recordWatchProgress } from "../lib/watchHistory";

type Row = Record<string, unknown>;
function row(value: unknown): Row | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Row : null;
}
const str = (value: unknown) => typeof value === "string" ? value : "";

function HlsPlayer({ src, title, onProgress }: { src: string; title: string; onProgress: (currentTime: number, duration: number) => void }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;
    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = src;
      return () => { video.removeAttribute("src"); video.load(); };
    }
    if (!Hls.isSupported()) {
      video.src = src;
      return () => { video.removeAttribute("src"); video.load(); };
    }
    const hls = new Hls({ enableWorker: true, lowLatencyMode: false });
    hls.loadSource(src);
    hls.attachMedia(video);
    return () => { hls.destroy(); video.removeAttribute("src"); video.load(); };
  }, [src]);
  return <video ref={videoRef} controls playsInline preload="metadata" aria-label={title} onTimeUpdate={(event) => onProgress(event.currentTarget.currentTime, event.currentTarget.duration)}>Your browser does not support HLS video playback.</video>;
}

export function WatchGuidePage() {
  const { id = "", episode = "1" } = useParams();
  const navigate = useNavigate();
  const legacyKitsuId = /^\d+$/.test(id);
  const titlePath = !id
    ? null
    : legacyKitsuId
      ? `/detail/${encodeURIComponent(id)}`
      : `/animeschedule/detail/${encodeURIComponent(id)}`;
  const titleRequest = useAnimeData<unknown>(titlePath);
  const anime = normalizeAnimeDetail(titleRequest.data);
  const episodePath = !anime
    ? null
    : legacyKitsuId
      ? `/episodes/${encodeURIComponent(id)}`
      : `/episodes/animeschedule/${encodeURIComponent(id)}`;
  const request = useAnimeData<unknown>(episodePath);
  const providerData = row(request.data);
  const episodes = Array.isArray(providerData?.episodes) ? providerData.episodes.map(row).filter((item): item is Row => item !== null) : [];
  const mediaId = str(providerData?.mediaId);
  const provider = str(providerData?.provider) || "animeparadise";
  const selectedNumber = Math.max(1, Number(episode) || 1);
  const selectedEpisode = episodes.find((item) => Number(item.number) === selectedNumber) ?? null;
  const selectedEpisodeId = str(selectedEpisode?.id);
  const [playbackRequested, setPlaybackRequested] = useState(false);
  const lastHistoryWriteRef = useRef(0);
  const streamPath = playbackRequested && mediaId && selectedEpisodeId
    ? "/stream?provider=" + encodeURIComponent(provider) + "&mediaId=" + encodeURIComponent(mediaId) + "&episodeId=" + encodeURIComponent(selectedEpisodeId)
    : null;
  const streamRequest = useAnimeData<unknown>(streamPath);
  const streamUrl = str(row(streamRequest.data)?.url);
  const providerTitle = str(providerData?.providerTitle);

  useEffect(() => { lastHistoryWriteRef.current = 0; }, [id, selectedNumber]);

  const persistProgress = (currentTime: number, duration: number) => {
    if (!anime || currentTime < lastHistoryWriteRef.current + 10) return;
    lastHistoryWriteRef.current = currentTime;
    recordWatchProgress(anime, selectedNumber, str(selectedEpisode?.title) || "Episode " + selectedNumber, currentTime, duration);
  };

  const loadSelectedEpisode = () => {
    setPlaybackRequested(true);
    if (anime) recordWatchProgress(anime, selectedNumber, str(selectedEpisode?.title) || "Episode " + selectedNumber, 0, 0);
  };

  const chooseEpisode = (number: number) => {
    const target = episodes.find((item) => Number(item.number) === number);
    if (anime) recordWatchProgress(anime, number, str(target?.title) || "Episode " + number, 0, 0);
    setPlaybackRequested(true);
    navigate("/watch/" + id + "/" + number);
  };

  return (
    <main className="anime-watch-page">
      <div className="anime-watch-breadcrumb"><Link to={`/${id}`}><ArrowLeft size={14} /> Back to anime details</Link><span><ShieldCheck size={13} /> KAIRO PLAYER</span></div>
      <div className="anime-watch-layout">
        <div className="anime-watch-main">
          <section className="anime-watch-player-card">
            <div className="anime-watch-player-heading">
              <div><span>NOW WATCHING</span><h1>{anime?.title ?? providerTitle ?? "Anime episode"}</h1><p>Episode {selectedNumber}{selectedEpisode ? ` · ${str(selectedEpisode.title) || "Untitled episode"}` : ""}</p></div>
              <span className="anime-watch-provider"><Radio size={13} /> ANIMEPARADISE</span>
            </div>
            <div className="anime-player">
              {streamUrl ? <HlsPlayer src={streamUrl} title={(anime?.title ?? providerTitle ?? "Anime") + " episode " + selectedNumber} onProgress={persistProgress} /> : <div className="anime-watch-placeholder">
                <span className="anime-watch-placeholder__play"><Play size={24} fill="currentColor" /></span>
                {streamRequest.loading ? <strong>Resolving stream...</strong> : streamRequest.error ? <strong>Stream unavailable</strong> : <strong>Ready when you are</strong>}
                <p>{streamRequest.error ?? (playbackRequested ? "The provider did not return a playable stream." : "Playback is requested only after you choose an episode.")}</p>
                {!playbackRequested && <button type="button" onClick={loadSelectedEpisode} disabled={!selectedEpisodeId || !mediaId}>Load episode {selectedNumber}</button>}
              </div>}
            </div>
            <RequestState loading={streamRequest.loading} error={streamRequest.error} />
          </section>
          <section className="anime-watch-description">
            <div className="anime-watch-description__heading"><div><span>EPISODE GUIDE</span><h2>Episode {selectedNumber}</h2></div><Link to={`/${id}`}>Anime details <ArrowLeft size={13} /></Link></div>
            <p>{str(selectedEpisode?.description) || (anime?.description ? stripHtml(anime.description) : "Episode information is not available for this title.")}</p>
            {providerTitle && <small>Matched provider title: {providerTitle}</small>}
          </section>
        </div>
        <aside className="anime-watch-sidebar">
          <div className="anime-watch-queue-heading"><div><span>PLAYBACK QUEUE</span><h2><ListVideo size={17} /> Episodes</h2></div><strong>{episodes.length}</strong></div>
          <div className="anime-watch-queue">
            <RequestState loading={request.loading || titleRequest.loading} error={request.error ?? titleRequest.error} empty={!request.loading && !request.error && episodes.length === 0} emptyText="No episodes were found for this title." />
            {episodes.map((item) => {
              const number = Number(item.number);
              const selected = number === selectedNumber;
              return <button className={`anime-watch-episode${selected ? " is-active" : ""}`} key={str(item.id) || number} type="button" onClick={() => chooseEpisode(number)} aria-current={selected ? "true" : undefined}>
                <span className="anime-watch-episode__number">{String(number).padStart(2, "0")}</span>
                <span className="anime-watch-episode__copy"><strong>{str(item.title) || "Episode " + number}</strong><small>{selected ? "Selected episode" : "AnimeParadise · Sub"}</small></span>
                <Play size={14} />
              </button>;
            })}
          </div>
        </aside>
      </div>
      {anime && <section className="anime-watch-series">
        <Link className="anime-watch-series__poster" to={`/${id}`}>{anime.coverImage ? <img src={anime.coverImage} alt="" loading="lazy" /> : null}</Link>
        <div><span>ABOUT THIS SERIES</span><h2>{anime.title}</h2><p>{anime.description ? stripHtml(anime.description).slice(0, 380) : "Synopsis not available."}</p><div>{[anime.format, anime.seasonYear, anime.status].filter(Boolean).map((value) => <small key={String(value)}>{value}</small>)}</div></div>
        <Link className="anime-button anime-button--secondary" to={`/${id}`}>Details</Link>
      </section>}
      <p className="anime-watch-footnote">Catalogue details are provided by AnimeSchedule. Episode discovery and playback are provided by AnimeParadise; stream URLs are requested on demand and proxied through the Anime Worker.</p>
    </main>
  );
}
