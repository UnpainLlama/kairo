import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";
import { useNavigate, useParams } from "react-router-dom";
import { useAnimeData } from "../hooks/useAnimeData";
import { normalizeAnimeDetail } from "../lib/normalize";
import { RequestState, PageHeading } from "./StateViews";

type UnknownRecord = Record<string, unknown>;
function record(value: unknown): UnknownRecord | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? value as UnknownRecord
    : null;
}

function HlsPlayer({ src, title }: { src: string; title: string }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = src;
      return () => {
        video.removeAttribute("src");
        video.load();
      };
    }

    if (!Hls.isSupported()) {
      video.src = src;
      return () => {
        video.removeAttribute("src");
        video.load();
      };
    }

    const hls = new Hls({ enableWorker: true, lowLatencyMode: false });
    hls.loadSource(src);
    hls.attachMedia(video);
    return () => {
      hls.destroy();
      video.removeAttribute("src");
      video.load();
    };
  }, [src]);

  return (
    <div className="anime-player">
      <video ref={videoRef} controls playsInline preload="metadata" aria-label={title}>
        Your browser does not support HLS video playback.
      </video>
    </div>
  );
}

export function WatchGuidePage() {
  const { id = "", episode = "1" } = useParams();
  const navigate = useNavigate();
  const validKitsuId = /^\d+$/.test(id);
  const request = useAnimeData<unknown>(validKitsuId ? "/episodes/" + encodeURIComponent(id) : null);
  const titleRequest = useAnimeData<unknown>(validKitsuId ? "/detail/" + encodeURIComponent(id) : null);
  const anime = normalizeAnimeDetail(titleRequest.data);
  const providerData = record(request.data);
  const episodes = Array.isArray(providerData?.episodes)
    ? providerData.episodes.map(record).filter((item): item is UnknownRecord => item !== null)
    : [];
  const mediaId = typeof providerData?.mediaId === "string" ? providerData.mediaId : "";
  const provider = typeof providerData?.provider === "string" ? providerData.provider : "animeparadise";
  const selectedNumber = Number(episode);
  const selectedEpisode = episodes.find((item) => Number(item.number) === selectedNumber) ?? null;
  const selectedEpisodeId = typeof selectedEpisode?.id === "string" ? selectedEpisode.id : "";
  const [playbackRequested, setPlaybackRequested] = useState(false);
  const streamPath = playbackRequested && mediaId && selectedEpisodeId
    ? "/stream?provider=" + encodeURIComponent(provider)
      + "&mediaId=" + encodeURIComponent(mediaId)
      + "&episodeId=" + encodeURIComponent(selectedEpisodeId)
    : null;
  const streamRequest = useAnimeData<unknown>(streamPath);
  const streamData = record(streamRequest.data);
  const streamUrl = typeof streamData?.url === "string" ? streamData.url : "";
  const providerTitle = typeof providerData?.providerTitle === "string" ? providerData.providerTitle : "";
  const mappingSource = typeof providerData?.mappingSource === "string" ? providerData.mappingSource : "";

  const chooseEpisode = (number: number) => {
    setPlaybackRequested(true);
    navigate("/watch/" + id + "/" + number);
  };

  return (
    <main className="anime-content-page">
      <PageHeading
        eyebrow="KAIRO ANIME · PLAYBACK"
        title={anime?.title ?? "Episode guide"}
        description={providerTitle
          ? "Episodes supplied by " + provider + " · matched provider title: " + providerTitle
          : "Episode discovery and playback are resolved from the Kitsu catalogue through an independent content provider."}
      />
      <RequestState loading={request.loading || titleRequest.loading} error={request.error ?? titleRequest.error} />
      {mappingSource && <p className="anime-note">Catalogue ID mapping: {mappingSource === "kitsu+arm" ? "Kitsu + ARM" : mappingSource.toUpperCase()}. Playback uses Kitsu IDs and AnimeParadise's own media IDs.</p>}

      {playbackRequested && (
        <section className="anime-playback-section">
          <div className="anime-playback-heading">
            <div>
              <span className="anime-eyebrow">NOW SELECTED</span>
              <h2>{anime?.title ?? providerTitle} · Episode {selectedNumber}</h2>
            </div>
          </div>
          <RequestState loading={streamRequest.loading} error={streamRequest.error} />
          {streamUrl && <HlsPlayer src={streamUrl} title={(anime?.title ?? providerTitle) + " episode " + selectedNumber} />}
        </section>
      )}

      {episodes.length > 0 && (
        <section className="anime-provider-block">
          <h2>AnimeParadise · Sub</h2>
          <div className="anime-episode-list">
            {episodes.map((item) => {
              const number = Number(item.number);
              const title = typeof item.title === "string" ? item.title : "Episode " + number;
              return (
                <div className="anime-episode-item" key={String(item.id)}>
                  <span>Episode {number}</span>
                  <span>{title}</span>
                  <button
                    type="button"
                    className="anime-episode-play"
                    aria-current={number === selectedNumber ? "true" : undefined}
                    onClick={() => chooseEpisode(number)}
                  >
                    {number === selectedNumber && playbackRequested ? "Selected" : "Play"}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {!request.loading && !request.error && episodes.length === 0 && (
        <div className="anime-state">AnimeParadise did not return an episode list for this Kitsu title.</div>
      )}
      <p className="anime-note">Playback is provided by AnimeParadise. Stream URLs are requested on demand and proxied through the Anime Worker; AniList is not used for catalogue or playback lookup.</p>
    </main>
  );
}
