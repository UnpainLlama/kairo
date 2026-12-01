import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import Hls from "hls.js";
import { ArrowLeft, ListVideo, Play, Radio, ShieldCheck } from "lucide-react";
import { useAnimeData } from "../hooks/useAnimeData";
import { normalizeAnimeDetail, stripHtml } from "../lib/normalize";
import {
  buildMegavidEmbedUrl,
  defaultPlaybackProvider,
  type AudioLanguage,
  type PlaybackProvider,
} from "../lib/playbackProviders";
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
  const anime = useMemo(() => normalizeAnimeDetail(titleRequest.data), [titleRequest.data]);
  const episodePath = !anime
    ? null
    : legacyKitsuId
      ? `/episodes/${encodeURIComponent(id)}`
      : `/episodes/animeschedule/${encodeURIComponent(id)}`;
  const request = useAnimeData<unknown>(episodePath);
  const providerData = row(request.data);
  const providerEpisodes = useMemo(() => Array.isArray(providerData?.episodes)
    ? providerData.episodes.map(row).filter((item): item is Row => item !== null)
    : [], [providerData?.episodes]);
  const mediaId = str(providerData?.mediaId);
  const providerTitle = str(providerData?.providerTitle);
  const selectedNumber = Math.max(1, Number(episode) || 1);

  // Keep the AnimeSchedule catalogue independent. Megavid consumes its MAL mapping;
  // AnimeParadise retains its own provider-native episode IDs as the alternate source.
  const episodes = useMemo<Row[]>(() => {
    const providerMaxEpisode = providerEpisodes.reduce((maximum, item) => {
      const number = Number(item.number);
      return Number.isSafeInteger(number) && number > maximum ? number : maximum;
    }, 0);
    const catalogueEpisodeCount = Math.floor(anime?.episodes ?? 0);
    const queueEpisodeCount = Math.min(500, Math.max(1, catalogueEpisodeCount, providerMaxEpisode, selectedNumber));
    return Array.from({ length: queueEpisodeCount }, (_, index) => {
      const number = index + 1;
      const matched = providerEpisodes.find((item) => Number(item.number) === number);
      return {
        ...(matched ?? {}),
        id: str(matched?.id) || "episode-" + number,
        number,
        title: str(matched?.title) || "Episode " + number,
      };
    });
  }, [providerEpisodes, anime?.episodes, selectedNumber]);
  const selectedEpisode = useMemo(
    () => episodes.find((item) => Number(item.number) === selectedNumber) ?? null,
    [episodes, selectedNumber],
  );
  const animeParadiseEpisode = useMemo(
    () => providerEpisodes.find((item) => Number(item.number) === selectedNumber) ?? null,
    [providerEpisodes, selectedNumber],
  );
  const animeParadiseEpisodeId = str(animeParadiseEpisode?.id);
  const hasMegavid = Boolean(anime?.malId);
  const hasAnimeParadise = Boolean(mediaId && animeParadiseEpisodeId);

  const [providerOverride, setProviderOverride] = useState<PlaybackProvider | null>(null);
  const [audioLanguage, setAudioLanguage] = useState<AudioLanguage>("sub");
  const [playbackRequested, setPlaybackRequested] = useState(false);
  const [megavidError, setMegavidError] = useState(false);
  const megavidFrameRef = useRef<HTMLIFrameElement | null>(null);
  const lastHistoryWriteRef = useRef(0);
  const selectedProvider = providerOverride ?? defaultPlaybackProvider(anime?.malId);
  const streamPath = playbackRequested && selectedProvider === "animeparadise" && mediaId && animeParadiseEpisodeId
    ? "/stream?provider=animeparadise&mediaId=" + encodeURIComponent(mediaId) + "&episodeId=" + encodeURIComponent(animeParadiseEpisodeId)
    : null;
  const streamRequest = useAnimeData<unknown>(streamPath);
  const streamUrl = str(row(streamRequest.data)?.url);
  const megavidUrl = selectedProvider === "megavid" && playbackRequested && !megavidError
    ? buildMegavidEmbedUrl(anime?.malId, selectedNumber, audioLanguage)
    : null;

  useEffect(() => {
    lastHistoryWriteRef.current = 0;
    setProviderOverride(null);
    setAudioLanguage("sub");
    setPlaybackRequested(false);
    setMegavidError(false);
  }, [id, selectedNumber]);

  const persistProgress = (currentTime: number, duration: number) => {
    if (!anime || currentTime < lastHistoryWriteRef.current + 10) return;
    lastHistoryWriteRef.current = currentTime;
    recordWatchProgress(anime, selectedNumber, str(selectedEpisode?.title) || "Episode " + selectedNumber, currentTime, duration);
  };

  const loadSelectedEpisode = () => {
    setMegavidError(false);
    setPlaybackRequested(true);
    if (anime) recordWatchProgress(anime, selectedNumber, str(selectedEpisode?.title) || "Episode " + selectedNumber, 0, 0);
  };
  useEffect(() => {
    if (selectedProvider !== "megavid" || !playbackRequested || !megavidUrl) return;

    const handleMegavidMessage = (event: MessageEvent<unknown>) => {
      if (event.origin !== "https://megavid.buzz"
        || event.source !== megavidFrameRef.current?.contentWindow) return;

      let payload: unknown = event.data;
      if (typeof payload === "string") {
        try { payload = JSON.parse(payload) as unknown; } catch { return; }
      }
      const data = row(payload);
      if (!data) return;

      const eventName = str(data.event);
      const watchingLog = data.type === "watching-log";
      if (!watchingLog && (data.channel !== "kisskh"
        || !["time", "complete", "error"].includes(eventName))) return;

      if (eventName === "error") {
        setMegavidError(true);
        return;
      }
      if (!anime) return;

      const duration = Number(data.duration);
      const currentTime = eventName === "complete"
        ? duration
        : Number(watchingLog ? data.currentTime : data.time);
      if (!Number.isFinite(currentTime) || !Number.isFinite(duration)
        || currentTime < 0 || duration <= 0
        || currentTime < lastHistoryWriteRef.current + 10) return;

      lastHistoryWriteRef.current = currentTime;
      recordWatchProgress(
        anime,
        selectedNumber,
        str(selectedEpisode?.title) || "Episode " + selectedNumber,
        currentTime,
        duration,
      );
    };

    window.addEventListener("message", handleMegavidMessage);
    return () => window.removeEventListener("message", handleMegavidMessage);
  }, [selectedProvider, playbackRequested, megavidUrl, anime, selectedNumber, selectedEpisode]);


  const selectProvider = (next: PlaybackProvider) => {
    setProviderOverride(next);
    setPlaybackRequested(false);
    setMegavidError(false);
    if (next === "animeparadise") setAudioLanguage("sub");
  };

  const chooseEpisode = (number: number) => {
    const target = episodes.find((item) => Number(item.number) === number);
    if (anime) recordWatchProgress(anime, number, str(target?.title) || "Episode " + number, 0, 0);
    navigate("/watch/" + id + "/" + number);
  };

  const playerTitle = (anime?.title ?? providerTitle ?? "Anime") + " episode " + selectedNumber;
  const canLoadSelected = selectedProvider === "megavid" ? hasMegavid : hasAnimeParadise;

  return (
    <main className="anime-watch-page">
      <div className="anime-watch-breadcrumb"><Link to={`/${id}`}><ArrowLeft size={14} /> Back to anime details</Link><span><ShieldCheck size={13} /> KAIRO PLAYER</span></div>
      <div className="anime-watch-layout">
        <div className="anime-watch-main">
          <section className="anime-watch-player-card">
            <div className="anime-watch-player-heading">
              <div><span>NOW WATCHING</span><h1>{anime?.title ?? providerTitle ?? "Anime episode"}</h1><p>Episode {selectedNumber}{selectedEpisode ? ` · ${str(selectedEpisode.title) || "Untitled episode"}` : ""}</p></div>
              <span className="anime-watch-provider"><Radio size={13} /> {selectedProvider === "megavid" ? "MEGAVID · PRIMARY" : "ANIMEPARADISE · ALTERNATE"}</span>
            </div>

            <div className="anime-watch-source-controls" aria-label="Playback source">
              <span>PLAYBACK SOURCE</span>
              <div className="anime-watch-source-options">
                <button type="button" className={selectedProvider === "megavid" ? "is-active" : ""} onClick={() => selectProvider("megavid")} disabled={!hasMegavid} aria-pressed={selectedProvider === "megavid"}>
                  Megavid <small>Primary</small>
                </button>
                <button type="button" className={selectedProvider === "animeparadise" ? "is-active" : ""} onClick={() => selectProvider("animeparadise")} disabled={!hasAnimeParadise} aria-pressed={selectedProvider === "animeparadise"}>
                  AnimeParadise <small>Alternate</small>
                </button>
              </div>
              {selectedProvider === "megavid" && <div className="anime-watch-language-options" aria-label="Audio language">
                <span>LANGUAGE</span>
                <button type="button" className={audioLanguage === "sub" ? "is-active" : ""} onClick={() => { setAudioLanguage("sub"); setPlaybackRequested(false); setMegavidError(false); }} aria-pressed={audioLanguage === "sub"}>Sub</button>
                <button type="button" className={audioLanguage === "dub" ? "is-active" : ""} onClick={() => { setAudioLanguage("dub"); setPlaybackRequested(false); setMegavidError(false); }} aria-pressed={audioLanguage === "dub"}>Dub</button>
              </div>}
              {selectedProvider === "animeparadise" && <p className="anime-watch-source-note">AnimeParadise currently provides its Sub stream through KAIRO.</p>}
              {!hasMegavid && <p className="anime-watch-source-note">Megavid needs a MAL ID mapping from AnimeSchedule for this title.</p>}
              {!hasAnimeParadise && !request.loading && <p className="anime-watch-source-note">AnimeParadise has no matched episode source for this episode.</p>}
            </div>

            <div className="anime-player">
              {megavidUrl ? <iframe
                ref={megavidFrameRef}
                className="anime-watch-embed"
                src={megavidUrl}
                title={playerTitle + " · Megavid"}
                allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              /> : selectedProvider === "animeparadise" && streamUrl
                ? <HlsPlayer src={streamUrl} title={playerTitle} onProgress={persistProgress} />
                : <div className="anime-watch-placeholder">
                  <span className="anime-watch-placeholder__play"><Play size={24} fill="currentColor" /></span>
                  {selectedProvider === "animeparadise" && streamRequest.loading
                    ? <strong>Resolving AnimeParadise stream...</strong>
                    : streamRequest.error
                      ? <strong>Alternate stream unavailable</strong>
                      : <strong>{megavidError ? "Megavid could not play this episode" : playbackRequested ? "Preparing player..." : "Ready when you are"}</strong>}
                  <p>{selectedProvider === "animeparadise"
                    ? streamRequest.error ?? (playbackRequested ? "AnimeParadise did not return a playable stream." : "Load this episode from the alternate AnimeParadise source.")
                    : megavidError ? "Megavid reported a playback error. Switch to AnimeParadise when an alternate episode match is available." : "Megavid will load in the player after you choose Play."}</p>
                  {(!playbackRequested || megavidError || (selectedProvider === "animeparadise" && Boolean(streamRequest.error))) && <button type="button" onClick={loadSelectedEpisode} disabled={!canLoadSelected}>
                    {playbackRequested ? "Retry" : "Play"} episode {selectedNumber} with {selectedProvider === "megavid" ? "Megavid" : "AnimeParadise"}
                  </button>}
                </div>}
            </div>
            {selectedProvider === "animeparadise" && <RequestState loading={streamRequest.loading} error={streamRequest.error} />}
          </section>

          <section className="anime-watch-description">
            <div className="anime-watch-description__heading"><div><span>EPISODE GUIDE</span><h2>Episode {selectedNumber}</h2></div><Link to={`/${id}`}>Anime details <ArrowLeft size={13} /></Link></div>
            <p>{str(selectedEpisode?.description) || (anime?.description ? stripHtml(anime.description) : "Episode information is not available for this title.")}</p>
            {providerTitle && <small>Matched alternate provider title: {providerTitle}</small>}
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
                <span className="anime-watch-episode__copy"><strong>{str(item.title) || "Episode " + number}</strong><small>{hasMegavid ? "Megavid · Sub / Dub" : "AnimeParadise · Sub"}</small></span>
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
      <p className="anime-watch-footnote">Catalogue details and MAL identifiers come from AnimeSchedule. Megavid is the default Sub/Dub player; AnimeParadise remains available as an alternate Sub source when its episode match exists.</p>
    </main>
  );
}
