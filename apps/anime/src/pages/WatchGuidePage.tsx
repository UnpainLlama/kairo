import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import Hls from "hls.js";
import {
  ArrowRight, Check, ChevronRight, Ellipsis, ListVideo, Play, Plus, Radio, Star, Users,
} from "lucide-react";
import { useAnimeData } from "../hooks/useAnimeData";
import { useAnimePreferences } from "../lib/preferences";
import { normalizeAnimeDetail, normalizeAnimeList, stripHtml } from "../lib/normalize";
import {
  buildZokoAnimeEmbedUrl,
  defaultPlaybackProvider,
  type AudioLanguage,
  type PlaybackProvider,
} from "../lib/playbackProviders";
import { isAnimeSaved, toggleSavedAnime, recordWatchProgress } from "../lib/watchHistory";

type Row = Record<string, unknown>;
type HlsQuality = { value: number; label: string };

function row(value: unknown): Row | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Row : null;
}
const str = (value: unknown) => typeof value === "string" ? value : "";

function HlsPlayer({ src, title, onProgress, onError }: {
  src: string;
  title: string;
  onProgress: (currentTime: number, duration: number) => void;
  onError: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hlsRef = useRef<Hls | null>(null);
  const [qualities, setQualities] = useState<HlsQuality[]>([]);
  const [quality, setQuality] = useState("-1");

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;
    setQualities([]);
    setQuality("-1");

    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = src;
      const onVideoError = () => onError();
      video.addEventListener("error", onVideoError);
      return () => {
        video.removeEventListener("error", onVideoError);
        video.removeAttribute("src");
        video.load();
      };
    }

    if (!Hls.isSupported()) {
      onError();
      return;
    }

    const hls = new Hls({ enableWorker: true, lowLatencyMode: false, capLevelToPlayerSize: true });
    hlsRef.current = hls;
    hls.on(Hls.Events.MANIFEST_PARSED, () => {
      const available = hls.levels.map((level, index) => ({
        value: index,
        label: level.height ? level.height + "p" : Math.round(level.bitrate / 1000) + " kbps",
      }));
      setQualities(available);
    });
    hls.on(Hls.Events.ERROR, (_event, data) => {
      if (data.fatal) onError();
    });
    hls.loadSource(src);
    hls.attachMedia(video);

    return () => {
      hls.destroy();
      hlsRef.current = null;
      video.removeAttribute("src");
      video.load();
    };
  }, [src, onError]);

  const changeQuality = (value: string) => {
    setQuality(value);
    if (hlsRef.current) hlsRef.current.currentLevel = Number(value);
  };

  return (
    <div className="miruro-hls-player">
      <video
        ref={videoRef}
        controls
        playsInline
        preload="metadata"
        aria-label={title}
        onTimeUpdate={(event) => onProgress(event.currentTarget.currentTime, event.currentTarget.duration)}
        onError={onError}
      />
      {qualities.length > 1 && <label className="miruro-player-quality">
        <span>Quality</span>
        <select aria-label="Playback quality" value={quality} onChange={(event) => changeQuality(event.target.value)}>
          <option value="-1">Auto</option>
          {qualities.slice().reverse().map((option) => <option value={option.value} key={option.value}>{option.label}</option>)}
        </select>
      </label>}
    </div>
  );
}

function WatchSidePanel({ title, items, loading, to }: {
  title: string;
  items: ReturnType<typeof normalizeAnimeList>["items"];
  loading: boolean;
  to: string;
}) {
  return (
    <section className="miruro-watch-side-panel">
      <div className="miruro-watch-side-panel__heading">
        <h2><ChevronRight size={14} />{title}</h2>
        <Link to={to} aria-label={"Browse " + title}><ArrowRight size={13} /></Link>
      </div>
      {loading ? <div className="miruro-watch-side-skeletons">{Array.from({ length: 4 }, (_, index) => <span key={index} />)}</div>
        : items.length ? <div className="miruro-watch-side-list">
          {items.slice(0, 5).map((item) => (
            <Link to={"/" + encodeURIComponent(item.id)} key={item.id} className="miruro-watch-side-item">
              <span className="miruro-watch-side-item__poster">{item.coverImage && <img src={item.coverImage} alt="" loading="lazy" />}</span>
              <span className="miruro-watch-side-item__copy">
                <strong><i className="anime-status-dot is-live" />{item.title}</strong>
                <small>{[item.format, item.year ?? item.seasonYear].filter(Boolean).join(" · ") || "Anime"}</small>
                <span className="miruro-watch-side-item__score">
                  {item.score !== undefined && <><Star size={9} fill="currentColor" />{Math.round(item.score)}</>}
                  {item.episodes !== undefined && <><ListVideo size={9} />{item.episodes}</>}
                </span>
              </span>
            </Link>
          ))}
        </div> : <p className="miruro-watch-side-empty">No titles available.</p>}
      <Link className="miruro-watch-side-more" to={to} aria-label={"See more " + title}><ChevronRight size={14} /></Link>
    </section>
  );
}

export function WatchGuidePage() {
  const { id = "", episode = "1" } = useParams();
  const preferences = useAnimePreferences();
  const legacyKitsuId = /^\d+$/.test(id);
  const titlePath = !id ? null : legacyKitsuId
    ? "/detail/" + encodeURIComponent(id)
    : "/animeschedule/detail/" + encodeURIComponent(id);
  const titleRequest = useAnimeData<unknown>(titlePath);
  const anime = useMemo(() => normalizeAnimeDetail(titleRequest.data), [titleRequest.data]);
  const selectedNumber = Math.max(1, Number(episode) || 1);
  const episodeBasePath = !anime ? null : legacyKitsuId
    ? "/episodes/" + encodeURIComponent(id)
    : "/episodes/animeschedule/" + encodeURIComponent(id);
  const episodePage = Math.floor((selectedNumber - 1) / 100) + 1;
  const episodePath = episodeBasePath ? episodeBasePath + "?page=" + episodePage : null;
  const request = useAnimeData<unknown>(episodePath);
  const providerData = row(request.data);
  const providerEpisodes = useMemo(() => Array.isArray(providerData?.episodes)
    ? providerData.episodes.map(row).filter((item): item is Row => item !== null)
    : [], [providerData?.episodes]);
  const mediaId = str(providerData?.mediaId);
  const providerTitle = str(providerData?.providerTitle);
  const episodeProvider = str(providerData?.episodeProvider);
  const episodes = useMemo<Row[]>(() => providerEpisodes.map((item) => ({
    ...item,
    number: Number(item.number),
    title: str(item.title) || "Episode " + String(item.number),
  })).sort((a, b) => Number(a.number) - Number(b.number)), [providerEpisodes]);
  const selectedEpisode = useMemo(
    () => episodes.find((item) => Number(item.number) === selectedNumber)
      ?? { id: "episode-" + selectedNumber, number: selectedNumber, title: "Episode " + selectedNumber },
    [episodes, selectedNumber],
  );
  const animeParadiseEpisodeId = str(selectedEpisode.animeParadiseEpisodeId)
    || (episodeProvider === "animeparadise" ? str(selectedEpisode.id) : "");
  const hasZokoAnime = Boolean(anime?.malId);
  const hasAnimeParadise = Boolean(mediaId && animeParadiseEpisodeId);
  const isMovie = (anime?.format ?? "").toUpperCase().includes("MOVIE");
  const showEpisodeQueue = !isMovie && (episodes.length > 1 || providerData?.hasNextPage === true);

  const [providerOverride, setProviderOverride] = useState<PlaybackProvider | null>(null);
  const [audioLanguage, setAudioLanguage] = useState<AudioLanguage>(() => preferences.defaultAudioLanguage);
  const [playbackRequested, setPlaybackRequested] = useState(false);
  const [zokoAnimeError, setZokoAnimeError] = useState(false);
  const [zokoAnimeStarted, setZokoAnimeStarted] = useState(false);
  const [hlsError, setHlsError] = useState(false);
  const [streamAttempt, setStreamAttempt] = useState(0);
  const [saved, setSaved] = useState(false);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const zokoAnimeFrameRef = useRef<HTMLIFrameElement | null>(null);
  const lastHistoryWriteRef = useRef(0);
  const preferredProvider = preferences.defaultPlaybackProvider === "zokoanime"
    ? (hasZokoAnime ? "zokoanime" : defaultPlaybackProvider(anime?.malId))
    : preferences.defaultPlaybackProvider === "animeparadise"
      ? (hasAnimeParadise ? "animeparadise" : defaultPlaybackProvider(anime?.malId))
      : defaultPlaybackProvider(anime?.malId);
  const selectedProvider = providerOverride ?? preferredProvider;
  const streamPath = playbackRequested && selectedProvider === "animeparadise" && mediaId && animeParadiseEpisodeId
    ? "/stream?provider=animeparadise&mediaId=" + encodeURIComponent(mediaId) + "&episodeId=" + encodeURIComponent(animeParadiseEpisodeId)
    : null;
  const streamRequest = useAnimeData<unknown>(streamPath ? streamPath + "&attempt=" + streamAttempt : null);
  const streamUrl = str(row(streamRequest.data)?.url);
  const zokoAnimeUrl = selectedProvider === "zokoanime" && playbackRequested && !zokoAnimeError
    ? buildZokoAnimeEmbedUrl(anime?.malId, selectedNumber, audioLanguage)
    : null;

  const relatedGenre = anime?.genres[0];
  const recommendationGenre = anime?.genres[1] ?? anime?.genres[0];
  const relatedRequest = useAnimeData<unknown>(
    anime && relatedGenre
      ? "/animeschedule/catalogue?" + new URLSearchParams({ genre: relatedGenre, page: "1", sort: "POPULARITY_DESC" }).toString()
      : null,
  );
  const recommendationRequest = useAnimeData<unknown>(
    anime && recommendationGenre
      ? "/animeschedule/catalogue?" + new URLSearchParams({
        genre: recommendationGenre,
        page: anime.genres.length > 1 ? "1" : "2",
        sort: "POPULARITY_DESC",
      }).toString()
      : null,
  );
  const related = useMemo(
    () => normalizeAnimeList(relatedRequest.data).items.filter((item) => item.id !== id).slice(0, 4),
    [relatedRequest.data, id],
  );
  const recommendations = useMemo(() => {
    const excluded = new Set([id, ...related.map((item) => item.id)]);
    return normalizeAnimeList(recommendationRequest.data).items.filter((item) => !excluded.has(item.id)).slice(0, 5);
  }, [recommendationRequest.data, id, related]);

  useEffect(() => {
    lastHistoryWriteRef.current = 0;
    setProviderOverride(null);
    setAudioLanguage(preferences.defaultAudioLanguage);
    setPlaybackRequested(false);
    setZokoAnimeError(false);
    setZokoAnimeStarted(false);
    setHlsError(false);
    setDescriptionExpanded(false);
  }, [id, selectedNumber, preferences.defaultAudioLanguage, preferences.defaultPlaybackProvider]);

  useEffect(() => {
    setSaved(anime ? isAnimeSaved(anime.id) : false);
  }, [anime?.id]);

  const persistProgress = (currentTime: number, duration: number) => {
    if (!anime || currentTime < lastHistoryWriteRef.current + 10) return;
    lastHistoryWriteRef.current = currentTime;
    recordWatchProgress(anime, selectedNumber, str(selectedEpisode?.title) || "Episode " + selectedNumber, currentTime, duration);
  };

  const loadSelectedEpisode = () => {
    setZokoAnimeError(false);
    setZokoAnimeStarted(false);
    setHlsError(false);
    if (selectedProvider === "animeparadise") setStreamAttempt((value) => value + 1);
    setPlaybackRequested(true);
    if (anime) recordWatchProgress(anime, selectedNumber, str(selectedEpisode?.title) || "Episode " + selectedNumber, 0, 0);
  };

  useEffect(() => {
    if (selectedProvider !== "zokoanime" || !playbackRequested || !zokoAnimeUrl) return;

    const handleZokoAnimeMessage = (event: MessageEvent<unknown>) => {
      if (event.origin !== "https://zokoanime.video"
        || event.source !== zokoAnimeFrameRef.current?.contentWindow) return;

      let payload: unknown = event.data;
      if (typeof payload === "string") {
        try { payload = JSON.parse(payload) as unknown; } catch { return; }
      }
      const data = row(payload);
      if (!data) return;
      const eventName = (str(data.event) || str(data.type)).toLowerCase();
      if (eventName === "error") {
        setZokoAnimeError(true);
        return;
      }
      if (["ready", "loaded", "play", "playing", "progress", "complete"].includes(eventName)) setZokoAnimeStarted(true);
      if (eventName !== "progress" && eventName !== "complete") return;
      if (!anime) return;
      const duration = Number(data.duration ?? data.durationSeconds);
      const currentTime = eventName === "complete"
        ? duration
        : Number(data.currentTime ?? data.current_time ?? data.time);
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
    window.addEventListener("message", handleZokoAnimeMessage);
    return () => window.removeEventListener("message", handleZokoAnimeMessage);
  }, [selectedProvider, playbackRequested, zokoAnimeUrl, anime, selectedNumber, selectedEpisode]);

  useEffect(() => {
    if (selectedProvider !== "zokoanime" || !playbackRequested || !zokoAnimeUrl || zokoAnimeStarted) return;
    const timeout = window.setTimeout(() => setZokoAnimeError(true), 15_000);
    return () => window.clearTimeout(timeout);
  }, [selectedProvider, playbackRequested, zokoAnimeUrl, zokoAnimeStarted]);

  const onPlayerError = useCallback(() => setHlsError(true), []);
  const selectProvider = (next: PlaybackProvider) => {
    setProviderOverride(next);
    setPlaybackRequested(false);
    setZokoAnimeError(false);
    setZokoAnimeStarted(false);
    setHlsError(false);
    setAudioLanguage(next === "animeparadise" ? "sub" : preferences.defaultAudioLanguage);
  };
  const selectLanguage = (next: AudioLanguage) => {
    setAudioLanguage(next);
    setPlaybackRequested(false);
    setZokoAnimeError(false);
    setZokoAnimeStarted(false);
    setHlsError(false);
  };

  const saveAnime = () => {
    if (!anime) return;
    setSaved(toggleSavedAnime(anime));
  };

  const playerTitle = (anime?.title ?? providerTitle ?? "Anime") + " episode " + selectedNumber;
  const canLoadSelected = selectedProvider === "zokoanime" ? hasZokoAnime : hasAnimeParadise;
  const playerError = zokoAnimeError || hlsError || Boolean(streamRequest.error);
  const episodeLabel = str(selectedEpisode?.title) || "Episode " + selectedNumber;
  const episodeSynopsis = str(selectedEpisode?.synopsis);
  const synopsis = episodeSynopsis ? stripHtml(episodeSynopsis) : (anime?.description ? stripHtml(anime.description) : "");
  const synopsisPreview = descriptionExpanded ? synopsis : synopsis.slice(0, 460);
  const episodeArtwork = str(selectedEpisode?.imageUrl) || anime?.bannerImage || anime?.coverImage || "";

  return (
    <main className="anime-watch-page miruro-watch-page">
      <div className="miruro-watch-layout">
        <section className="miruro-watch-primary">
          <div className="miruro-player-frame">
            {zokoAnimeUrl ? <iframe
              ref={zokoAnimeFrameRef}
              className="anime-watch-embed"
              src={zokoAnimeUrl}
              title={playerTitle + " · ZokoAnime"}
              allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            /> : selectedProvider === "animeparadise" && streamUrl && !playerError
              ? <HlsPlayer src={streamUrl} title={playerTitle} onProgress={persistProgress} onError={onPlayerError} />
              : <div className={"miruro-player-state" + (playerError ? " is-error" : "")}
                style={episodeArtwork ? { backgroundImage: "linear-gradient(0deg, rgba(0,0,0,.78), rgba(0,0,0,.12)), url(" + JSON.stringify(episodeArtwork) + ")" } : undefined}>
                <strong>{playerError
                  ? "Unable to load the " + (selectedProvider === "zokoanime" ? "ZokoAnime" : "AnimeParadise") + " player"
                  : selectedProvider === "animeparadise" && streamRequest.loading
                    ? "Finding an available stream"
                    : playbackRequested ? "Preparing player" : "Ready to watch"}</strong>
                <p>{playerError
                  ? streamRequest.error ?? "The selected player did not respond. Try again or switch playback source."
                  : selectedProvider === "zokoanime"
                    ? "ZokoAnime · " + audioLanguage.toUpperCase()
                    : "AnimeParadise · SUB"}</p>
                {(!playbackRequested || playerError) && <button type="button" className="miruro-player-state__action" onClick={loadSelectedEpisode} disabled={!canLoadSelected} aria-label={playerError ? "Retry playback" : "Play episode " + selectedNumber}>
                  <Play size={22} fill="currentColor" />
                </button>}
              </div>}
            {zokoAnimeUrl && <span className="miruro-player-provider-tag"><Radio size={11} />ZOKOANIME</span>}
          </div>

          <div className="miruro-watch-titlebar">
            <div className="miruro-watch-titlebar__copy">
              <div className="miruro-watch-eyebrow">
                Episode {selectedNumber}
                {anime?.year ? <><i />{anime.year}</> : null}
                <i /><span className="miruro-watch-live"><i />{selectedProvider === "zokoanime" ? "ZOKOANIME" : "ANIMEPARADISE"}</span>
              </div>
              <h1>{anime?.title ?? providerTitle ?? "Anime"}</h1>
              <p>{episodeLabel}</p>
            </div>
            <div className="miruro-watch-titlebar__controls">
              {selectedProvider === "zokoanime" ? <div className="miruro-watch-language" aria-label="Audio language">
                <button type="button" className={audioLanguage === "sub" ? "is-active" : ""} onClick={() => selectLanguage("sub")} aria-pressed={audioLanguage === "sub"}>Sub</button>
                <button type="button" className={audioLanguage === "hsub" ? "is-active" : ""} onClick={() => selectLanguage("hsub")} aria-pressed={audioLanguage === "hsub"}>HSub</button>
                <button type="button" className={audioLanguage === "dub" ? "is-active" : ""} onClick={() => selectLanguage("dub")} aria-pressed={audioLanguage === "dub"}>Dub</button>
              </div> : <span className="miruro-watch-language-fixed">Sub</span>}
              <label className="miruro-watch-server">
                <Radio size={12} />
                <select aria-label="Playback source" value={selectedProvider} onChange={(event) => selectProvider(event.target.value as PlaybackProvider)}>
                  <option value="zokoanime" disabled={!hasZokoAnime}>ZokoAnime</option>
                  <option value="animeparadise" disabled={!hasAnimeParadise}>AnimeParadise</option>
                </select>
              </label>
              <button className="miruro-watch-more-button" type="button" aria-label="Retry player" onClick={loadSelectedEpisode}><Ellipsis size={17} /></button>
            </div>
          </div>

          {anime && <section className="miruro-watch-series-summary">
            <Link to={"/" + encodeURIComponent(id)} className="miruro-watch-series-summary__poster">
              {(str(selectedEpisode?.imageUrl) || anime.coverImage) && <img src={str(selectedEpisode?.imageUrl) || anime.coverImage} alt={episodeLabel + " still"} loading="lazy" />}
            </Link>
            <div className="miruro-watch-series-summary__content">
              <div className="miruro-watch-series-summary__title">
                <div>{episodeSynopsis ? <span>EPISODE SYNOPSIS</span> : <span>ABOUT THIS ANIME</span>}<h2>{episodeSynopsis ? episodeLabel : anime.title}</h2></div>
                <button type="button" onClick={saveAnime}>{saved ? <Check size={13} /> : <Plus size={13} />}{saved ? "Added to List" : "Add to List"}</button>
              </div>
              <div className="miruro-watch-series-summary__facts">
                {anime.season && <span>{anime.season.toLowerCase()} {anime.seasonYear}</span>}
                {anime.format && <span>{anime.format}</span>}
                {anime.duration && <span>{anime.duration} min</span>}
                {anime.score !== undefined && <span><Star size={10} fill="currentColor" />{Math.round(anime.score)}%</span>}
              </div>
              <p>{synopsisPreview || "Synopsis is not available from AnimeSchedule."}{synopsis.length > 460 && !descriptionExpanded ? "…" : ""}</p>
              {synopsis.length > 460 && <button className="miruro-watch-read-more" type="button" onClick={() => setDescriptionExpanded((value) => !value)}>
                {descriptionExpanded ? "Show less" : "Show more"}<ChevronRight size={11} />
              </button>}
            </div>
          </section>}

          <section className="miruro-watch-community">
            <span>THE ANIME COMMUNITY</span>
            <div className="miruro-watch-community__heading">
              <h2>Comments</h2>
              <Link to="/community">Community <ArrowRight size={12} /></Link>
            </div>
            <div className="miruro-watch-community__empty">
              <div className="miruro-watch-community__avatar"><Users size={18} /></div>
              <div><strong>Join the discussion</strong><p>Community comments are not connected in KAIRO Anime yet.</p></div>
              <Link to="/community">Community details</Link>
            </div>
          </section>
        </section>

        <aside className="miruro-watch-sidebar">
          {showEpisodeQueue && <section className="miruro-watch-side-panel miruro-watch-queue-panel">
            <div className="miruro-watch-side-panel__heading">
              <h2><ChevronRight size={14} />{anime?.title ?? "Episodes"}</h2>
              <span>{Number(providerData?.total) > 0 ? Number(providerData?.total) : episodes.length}</span>
            </div>
            <div className="miruro-watch-queue">
              {episodes.map((item) => {
                const number = Number(item.number);
                const selected = number === selectedNumber;
                return <Link className={"miruro-watch-queue-item" + (selected ? " is-active" : "")}
                  to={"/watch/" + encodeURIComponent(id) + "/" + number}
                  key={str(item.id) || number}
                  aria-current={selected ? "true" : undefined}>
                  <span className="miruro-watch-queue-item__art">
                    {(str(item.imageUrl) || anime?.coverImage) && <img src={str(item.imageUrl) || anime?.coverImage} alt="" loading="lazy" />}
                    <b>{String(number).padStart(2, "0")}</b>
                  </span>
                  <span className="miruro-watch-queue-item__copy">
                    <strong>{str(item.title) || "Episode " + number}</strong>
                    {str(item.synopsis) && <small className="miruro-watch-queue-item__synopsis">{stripHtml(str(item.synopsis))}</small>}
                    <small>{hasZokoAnime ? "ZokoAnime · Sub / HSub / Dub" : "AnimeParadise · Sub"}</small>
                  </span>
                  <Play size={12} />
                </Link>;
              })}
            </div>
            {providerData?.hasNextPage === true && <Link className="miruro-watch-side-more" to={"/watch/" + encodeURIComponent(id) + "/" + (episodePage * Number(providerData?.perPage || 100) + 1)}>
              Load next episodes <ChevronRight size={14} />
            </Link>}
          </section>}
          <WatchSidePanel
            title="Related"
            items={related}
            loading={relatedRequest.loading}
            to={"/" + encodeURIComponent(id)}
          />
          <WatchSidePanel
            title="Recommendations"
            items={recommendations}
            loading={recommendationRequest.loading}
            to="/browse/trending"
          />
          {request.error && <p className="miruro-watch-sidebar-note">{request.error}</p>}
        </aside>
      </div>
      <div className="miruro-watch-footer-note">
        <span>Anime data by <a href="https://animeschedule.net" target="_blank" rel="noreferrer">AnimeSchedule</a></span>
        <span>Playback: {selectedProvider === "zokoanime" ? "ZokoAnime" : "AnimeParadise"}</span>
      </div>
    </main>
  );
}
