import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertCircle, Check, ChevronLeft, ChevronRight, Play, Plus, Radio } from 'lucide-react';
import PlayerShell from '../components/PlayerShell';
import KairoHlsPlayer, { type KairoSubtitleTrack } from '../components/KairoHlsPlayer';
import { useKairoSettings } from '../lib/SettingsProvider';
import { normalizeAnimeTitle, type AnimeTitleLite } from '../lib/animeCatalog';
import {
  buildZokoAnimeEmbedUrl, defaultAnimePlaybackProvider, isValidMalId,
  normalizeAnimeEpisodeNumber, shouldAutoAdvanceZokoEpisode,
  ZOKOANIME_MESSAGE_ORIGIN, type AnimeAudioLanguage, type AnimePlaybackProvider,
} from '../lib/animePlayback';
import { readAnimeLocalActivity, recordAnimeWatchProgress, toggleAnimeSaved, type SavedAnimeEntry } from '../lib/animeLocalActivity';

type Row = Record<string, unknown>;
type Episode = {
  id: string; number: number; title: string; synopsis?: string; imageUrl?: string;
  durationSeconds?: number; animeParadiseEpisodeId?: string; availableLanguages: string[];
};
type EpisodeResponse = {
  episodes?: Episode[]; total?: number; perPage?: number; hasNextPage?: boolean;
  mediaId?: string; malId?: string; providerTitle?: string; episodeProvider?: string;
};
type ProgressReason = 'timeupdate' | 'pause' | 'ended' | 'pagehide';

function record(value: unknown): Row | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Row : null;
}
function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}
function number(value: unknown): number | undefined {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : NaN;
  return Number.isFinite(n) ? n : undefined;
}
async function getPayload(path: string, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(path, {
    credentials: 'same-origin', headers: { Accept: 'application/json' }, cache: 'no-store', signal,
  });
  const payload = await response.json().catch(() => null);
  if (!response.ok || !payload?.success) throw new Error(payload?.error?.message ?? 'The Anime service is unavailable.');
  return payload.data ?? payload;
}

export default function AnimePlayerPage() {
  const { id = '', episode: rawEpisode = '1' } = useParams();
  const navigate = useNavigate();
  const { profile: preferences } = useKairoSettings();
  const selectedNumber = normalizeAnimeEpisodeNumber(rawEpisode);
  const legacyKitsuId = /^\d+$/.test(id);
  const [anime, setAnime] = useState<AnimeTitleLite | null>(null);
  const [animeLoading, setAnimeLoading] = useState(true);
  const [animeError, setAnimeError] = useState('');
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [episodePage, setEpisodePage] = useState(Math.floor((selectedNumber - 1) / 100) + 1);
  const [initialTime, setInitialTime] = useState(0);
  const [episodeMeta, setEpisodeMeta] = useState<EpisodeResponse>({});
  const [episodesLoading, setEpisodesLoading] = useState(false);
  const [episodesError, setEpisodesError] = useState('');
  const [saved, setSaved] = useState(false);
  const [providerOverride, setProviderOverride] = useState<AnimePlaybackProvider | null>(null);
  const [audioLanguage, setAudioLanguage] = useState<AnimeAudioLanguage>('sub');
  const [playRequested, setPlayRequested] = useState(false);
  const [streamUrl, setStreamUrl] = useState('');
  const [subtitleTracks, setSubtitleTracks] = useState<KairoSubtitleTrack[]>([]);
  const [streamLoading, setStreamLoading] = useState(false);
  const [playError, setPlayError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [zokoReady, setZokoReady] = useState(false);
  const zokoFrame = useRef<HTMLIFrameElement>(null);
  const historyLastTime = useRef(0);
  const completionHandled = useRef(false);

  useEffect(() => {
    if (rawEpisode !== String(selectedNumber)) {
      navigate('/watch/anime/' + encodeURIComponent(id) + '/' + selectedNumber, { replace: true });
    }
  }, [rawEpisode, selectedNumber, id, navigate]);

  const titlePath = legacyKitsuId
    ? '/api/anime/detail/' + encodeURIComponent(id)
    : '/api/anime/animeschedule/detail/' + encodeURIComponent(id);
  const episodePath = legacyKitsuId
    ? '/api/anime/episodes/' + encodeURIComponent(id)
    : '/api/anime/episodes/animeschedule/' + encodeURIComponent(id);

  useEffect(() => {
    const controller = new AbortController();
    setAnime(null); setAnimeLoading(true); setAnimeError('');
    getPayload(titlePath, controller.signal).then(payload => {
      if (controller.signal.aborted) return;
      const data = record(payload);
      const normalized = normalizeAnimeTitle(data?.media ?? data?.anime ?? payload);
      if (!normalized) throw new Error('The Anime provider returned an invalid title record.');
      setAnime(normalized);
    }).catch(caught => {
      if (!controller.signal.aborted) setAnimeError(caught instanceof Error ? caught.message : 'The Anime title could not be loaded.');
    }).finally(() => {
      if (!controller.signal.aborted) setAnimeLoading(false);
    });
    return () => controller.abort();
  }, [titlePath]);

  useEffect(() => {
    const activity = readAnimeLocalActivity();
    setSaved(activity.saved.some(item => item.id === id));
  }, [id]);

  useEffect(() => {
    if (!anime) return;
    const controller = new AbortController();
    setEpisodesLoading(true); setEpisodesError('');
    getPayload(episodePath + '?page=' + episodePage, controller.signal).then(payload => {
      if (controller.signal.aborted) return;
      const data = record(payload) ?? {};
      const incoming = Array.isArray(data.episodes) ? data.episodes.map((value): Episode | null => {
        const row = record(value);
        if (!row) return null;
        const n = number(row.number);
        if (!n || !Number.isInteger(n)) return null;
        return {
          id: text(row.id) ?? 'episode-' + n,
          number: n,
          title: text(row.title) ?? 'Episode ' + n,
          ...(text(row.synopsis) ? { synopsis: text(row.synopsis) } : {}),
          ...(text(row.imageUrl) ? { imageUrl: text(row.imageUrl) } : {}),
          ...(number(row.durationSeconds) !== undefined ? { durationSeconds: number(row.durationSeconds) } : {}),
          ...(text(row.animeParadiseEpisodeId) ? { animeParadiseEpisodeId: text(row.animeParadiseEpisodeId) } : {}),
          availableLanguages: Array.isArray(row.availableLanguages) ? row.availableLanguages.filter((value): value is string => typeof value === 'string') : [],
        };
      }).filter((value): value is Episode => value !== null) : [];
      setEpisodes(previous => {
        const merged = new Map((episodePage === 1 ? [] : previous).map(item => [item.number, item]));
        incoming.forEach(item => merged.set(item.number, item));
        return [...merged.values()].sort((a, b) => a.number - b.number);
      });
      setEpisodeMeta({
        total: number(data.total), perPage: number(data.perPage), hasNextPage: data.hasNextPage === true,
        mediaId: text(data.mediaId), malId: text(data.malId),
        providerTitle: text(data.providerTitle), episodeProvider: text(data.episodeProvider),
      });
    }).catch(caught => {
      if (!controller.signal.aborted) setEpisodesError(caught instanceof Error ? caught.message : 'Episode information is unavailable.');
    }).finally(() => {
      if (!controller.signal.aborted) setEpisodesLoading(false);
    });
    return () => controller.abort();
  }, [anime?.id, episodePath, episodePage]);

  useEffect(() => {
    historyLastTime.current = 0;
    setProviderOverride(null);
    setAudioLanguage(preferences.defaultAudio);
    setPlayRequested(preferences.autoplayOnOpen);
    setStreamUrl('');
    setStreamLoading(false);
    setPlayError('');
    setZokoReady(false);
    setAttempt(0);
    setEpisodePage(Math.floor((selectedNumber - 1) / 100) + 1);
    setSubtitleTracks([]);
    const previous = readAnimeLocalActivity().history.find(item => item.animeId === id && item.episodeNumber === selectedNumber);
    setInitialTime(preferences.resumePlayback && previous && previous.progressPercent < 98 ? previous.positionSeconds : 0);
  }, [id, selectedNumber, preferences.defaultAudio, preferences.resumePlayback, preferences.autoplayOnOpen]);

  const episode = episodes.find(item => item.number === selectedNumber) ?? null;
  const malId = episodeMeta.malId ?? anime?.malId;
  const hasZoko = isValidMalId(malId);
  const mediaId = episodeMeta.mediaId;
  const animeParadiseEpisodeId = episode?.animeParadiseEpisodeId ?? (episodeMeta.episodeProvider === 'animeparadise' ? episode?.id : undefined);
  const provider = providerOverride ?? defaultAnimePlaybackProvider(malId);
  const canUseAnimeParadise = Boolean(mediaId && animeParadiseEpisodeId);
  const zokoUrl = provider === 'zokoanime' && playRequested && !playError
    ? buildZokoAnimeEmbedUrl(malId, selectedNumber, audioLanguage, {
      autoplay: true,
      autoNext: preferences.autoplayNext,
      skipIntros: preferences.skipIntros,
      resumePlayback: preferences.resumePlayback,
      startTime: initialTime,
    })
    : null;

  useEffect(() => {
    if (!playRequested || provider !== 'animeparadise' || !mediaId || !animeParadiseEpisodeId) {
      setStreamUrl('');
      setStreamLoading(false);
      return;
    }
    const controller = new AbortController();
    setStreamLoading(true); setPlayError(''); setStreamUrl('');
    const query = new URLSearchParams({ provider: 'animeparadise', mediaId, episodeId: animeParadiseEpisodeId });
    getPayload('/api/anime/stream?' + query.toString(), controller.signal).then(payload => {
      if (controller.signal.aborted) return;
      const data = record(payload);
      const url = text(data?.url);
      if (!url || data?.type !== 'hls') throw new Error('AnimeParadise did not return a supported HLS stream.');
      const tracks = Array.isArray(data?.subtitles) ? data.subtitles.map((item: unknown): KairoSubtitleTrack | null => {
        const row = record(item);
        const src = text(row?.src);
        const label = text(row?.label);
        const language = text(row?.language);
        if (!src || !label || !language) return null;
        try { if (new URL(src).protocol !== 'https:') return null; } catch { return null; }
        return { src, label, language };
      }).filter((item): item is KairoSubtitleTrack => item !== null) : [];
      setSubtitleTracks(tracks);
      setStreamUrl(url);
    }).catch(caught => {
      if (!controller.signal.aborted) setPlayError(caught instanceof Error ? caught.message : 'AnimeParadise could not resolve this episode.');
    }).finally(() => {
      if (!controller.signal.aborted) setStreamLoading(false);
    });
    return () => controller.abort();
  }, [playRequested, provider, mediaId, animeParadiseEpisodeId, attempt]);

  const persistProgress = useCallback((currentTime: number, duration: number, completed: boolean, reason: ProgressReason) => {
    if (!anime || !Number.isFinite(currentTime) || !Number.isFinite(duration) || duration <= 0) return;
    if (reason === 'timeupdate' && currentTime < historyLastTime.current + 10) return;
    const safe = Math.max(0, Math.min(currentTime, duration));
    historyLastTime.current = safe;
    recordAnimeWatchProgress(anime, selectedNumber, episode?.title ?? 'Episode ' + selectedNumber, completed ? duration : safe, duration);
  }, [anime, selectedNumber, episode?.title]);

  useEffect(() => {
    if (!zokoUrl || provider !== 'zokoanime' || !playRequested) return;
    const handleMessage = (event: MessageEvent<unknown>) => {
      if (event.origin !== ZOKOANIME_MESSAGE_ORIGIN || event.source !== zokoFrame.current?.contentWindow) return;
      let value: unknown = event.data;
      if (typeof value === 'string') {
        try { value = JSON.parse(value) as unknown; } catch { return; }
      }
      const data = record(value);
      if (!data) return;
      const name = (text(data.event) ?? text(data.type) ?? '').toLowerCase();
      if (name === 'error') { setPlayError('ZokoAnime reported a playback error.'); return; }
      if (['state','ready','loaded','play','playing','progress','complete','ended'].includes(name)) setZokoReady(true);
      if (name !== 'progress' && name !== 'complete' && name !== 'ended') return;
      const duration = number(data.duration ?? data.durationSeconds);
      const currentTime = name === 'complete' || name === 'ended'
        ? duration
        : number(data.currentTime ?? data.current_time ?? data.time);
      if (duration && currentTime !== undefined) {
        persistProgress(currentTime, duration, name === 'complete' || name === 'ended', name === 'complete' || name === 'ended' ? 'ended' : 'timeupdate');
      }
      const total = episodeMeta.total ?? anime?.episodes ?? 0;
      const canAdvance = total > 0 ? selectedNumber < total : episodeMeta.hasNextPage === true;
      if (!completionHandled.current &&
        shouldAutoAdvanceZokoEpisode(name, data.auto_next, preferences.autoplayNext, canAdvance)) {
        completionHandled.current = true;
        navigate('/watch/anime/' + encodeURIComponent(id) + '/' + (selectedNumber + 1));
      }
    };
    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [zokoUrl, provider, playRequested, persistProgress, episodeMeta.total, episodeMeta.hasNextPage, anime?.episodes, preferences.autoplayNext, selectedNumber, navigate, id]);

  useEffect(() => {
    if (!zokoUrl || zokoReady || playError) return;
    const timeout = window.setTimeout(() => setPlayError('ZokoAnime did not respond. Try again or switch source.'), 15_000);
    return () => window.clearTimeout(timeout);
  }, [zokoUrl, zokoReady, playError]);

  const onHlsError = useCallback(() => setPlayError('AnimeParadise could not play this stream. Try again or switch source.'), []);
  const selectProvider = (next: AnimePlaybackProvider) => {
    setProviderOverride(next); setPlayError(''); setStreamUrl(''); setPlayRequested(false); setZokoReady(false);
    setAudioLanguage(preferences.defaultAudio);
  };
  const selectLanguage = (next: AnimeAudioLanguage) => {
    setAudioLanguage(next); setPlayError(''); setPlayRequested(false); setZokoReady(false);
  };
  const retry = () => {
    setAttempt(value => value + 1); setPlayError(''); setStreamUrl(''); setSubtitleTracks([]); setZokoReady(false); setPlayRequested(true);
  };

  function saveAnime() {
    if (!anime) return;
    const entry: SavedAnimeEntry = {
      id: anime.id, title: anime.title,
      ...(anime.coverImage ? { coverImage: anime.coverImage } : {}),
      ...(anime.bannerImage ? { bannerImage: anime.bannerImage } : {}),
      ...(anime.format ? { format: anime.format } : {}),
      ...((anime.year ?? anime.seasonYear) ? { year: anime.year ?? anime.seasonYear } : {}),
    };
    setSaved(toggleAnimeSaved(entry));
  }

  useEffect(() => {
    if (anime && !animeLoading && preferences.autoplayOnOpen) setPlayRequested(true);
  }, [anime?.id, selectedNumber, animeLoading, preferences.autoplayOnOpen]);

  const back = () => navigate(legacyKitsuId ? '/browse?genre=anime' : '/title/anime/' + encodeURIComponent(id));
  const playerTitle = (anime?.title ?? 'Anime') + ' · Episode ' + selectedNumber;
  const artwork = episode?.imageUrl ?? anime?.bannerImage ?? anime?.coverImage;
  const totalEpisodes = episodeMeta.total ?? anime?.episodes ?? 0;
  const canGoNext = totalEpisodes > 0 ? selectedNumber < totalEpisodes : Boolean(episodeMeta.hasNextPage);
  const openEpisode = (next: number) => {
    if (!Number.isSafeInteger(next) || next < 1 || (totalEpisodes > 0 && next > totalEpisodes)) return;
    navigate('/watch/anime/' + encodeURIComponent(id) + '/' + next);
  };

  if (animeLoading) return <PlayerShell title="Loading Anime…" mediaLabel="Anime" onBack={back}><div className="kairo-player-state" role="status">Loading title and episode details…</div></PlayerShell>;
  if (animeError || !anime) return <PlayerShell title="Anime unavailable" mediaLabel="Anime" onBack={back}><div className="kairo-player-state is-error" role="alert"><AlertCircle/><p>{animeError || 'This Anime title is unavailable.'}</p></div></PlayerShell>;

  return (
    <PlayerShell
      title={playerTitle}
      mediaLabel="Anime"
      onBack={back}
      actions={<><label className="kairo-player-source"><Radio size={13}/><select aria-label="Playback source" value={provider} onChange={event => selectProvider(event.target.value as AnimePlaybackProvider)}><option value="zokoanime" disabled={!hasZoko}>ZokoAnime</option><option value="animeparadise" disabled={!canUseAnimeParadise}>AnimeParadise</option></select></label>{provider === 'zokoanime' && <div className="kairo-player-language" role="group" aria-label="Audio language">{(['sub','hsub','dub'] as const).map(lang => <button key={lang} type="button" aria-pressed={audioLanguage === lang} className={audioLanguage === lang ? 'active' : ''} onClick={() => selectLanguage(lang)}>{lang.toUpperCase()}</button>)}</div>}</>}
    >
      <div className="kairo-anime-player-layout">
        <section className="kairo-anime-player-primary">
          <div className="kairo-anime-player-stage" style={artwork && !streamUrl && !zokoUrl ? { backgroundImage: 'linear-gradient(0deg,rgba(0,0,0,.85),rgba(0,0,0,.25)),url("' + artwork + '")' } : undefined}>
            {zokoUrl ? <iframe
              key={zokoUrl + ':' + attempt}
              ref={zokoFrame}
              className="kairo-anime-player-iframe"
              src={zokoUrl}
              title={playerTitle + ' · ZokoAnime'}
              allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
              allowFullScreen
              referrerPolicy="strict-origin-when-cross-origin"
            /> : streamUrl && !playError
              ? <KairoHlsPlayer
                key={streamUrl}
                src={streamUrl}
                title={playerTitle}
                initialTime={initialTime}
                preferredQuality={preferences.preferredQuality}
                subtitleTracks={subtitleTracks}
                subtitlesEnabled={preferences.subtitlesEnabled}
                defaultSubtitleLanguage={preferences.subtitleLanguage}
                subtitleSize={preferences.subtitleSize}
                subtitleBackground={preferences.subtitleBackground}
                onProgress={persistProgress}
                onEnded={() => {
                  const total = episodeMeta.total ?? anime.episodes ?? 0;
                  const canAdvance = total > 0 ? selectedNumber < total : episodeMeta.hasNextPage === true;
                  if (preferences.autoplayNext && canAdvance) navigate('/watch/anime/' + encodeURIComponent(id) + '/' + (selectedNumber + 1));
                }}
                onError={onHlsError}
              />
              : <div className="kairo-anime-player-placeholder">
                <span>{streamLoading ? 'Finding an available stream…' : playError || (provider === 'animeparadise' && !canUseAnimeParadise ? 'AnimeParadise has no episode mapping for this title.' : 'Ready to watch')}</span>
                <button type="button" disabled={(!hasZoko && !canUseAnimeParadise) || streamLoading} onClick={retry}><Play size={22} fill="currentColor"/> {playError ? 'Try again' : 'Play episode ' + selectedNumber}</button>
              </div>}
          </div>
          <div className="kairo-anime-player-summary">
            <div><span>ANIME · EPISODE {selectedNumber}</span><h1>{anime.title}</h1><p>{episode?.title ?? 'Episode ' + selectedNumber}</p></div>
            <div className="kairo-anime-player-summary-actions">
              <div className="kairo-anime-player-stepper">
                <button type="button" disabled={selectedNumber <= 1} onClick={() => openEpisode(selectedNumber - 1)} aria-label="Previous episode"><ChevronLeft size={16}/></button>
                <button type="button" disabled={!canGoNext} onClick={() => openEpisode(selectedNumber + 1)} aria-label="Next episode"><ChevronRight size={16}/></button>
              </div>
              <button type="button" onClick={saveAnime}>{saved ? <Check size={16}/> : <Plus size={16}/>} {saved ? 'In My List' : 'Add to My List'}</button>
            </div>
          </div>
          {episodesError && <p className="kairo-player-inline-error" role="alert">{episodesError}</p>}
        </section>
        <aside className="kairo-anime-player-queue">
          <header><h2>Episodes</h2><span>{episodeMeta.total ?? episodes.length}</span></header>
          <div className="kairo-anime-player-queue-list">
            {episodes.map(item => <Link key={item.number} className={item.number === selectedNumber ? 'active' : ''} to={'/watch/anime/' + encodeURIComponent(id) + '/' + item.number} aria-current={item.number === selectedNumber ? 'true' : undefined}>
              <span>{item.imageUrl || anime.coverImage ? <img src={item.imageUrl || anime.coverImage} alt="" loading="lazy"/> : <i/>}</span>
              <b>{String(item.number).padStart(2,'0')}</b><strong>{item.title}</strong>{item.number === selectedNumber && <small>NOW PLAYING</small>}
            </Link>)}
          </div>
          {episodeMeta.hasNextPage && <button type="button" disabled={episodesLoading} onClick={() => setEpisodePage(value => value + 1)}>{episodesLoading ? 'Loading…' : 'Load more episodes'} <ChevronRight size={15}/></button>}
        </aside>
      </div>
      <footer className="kairo-anime-player-footer">
        <span>Playback: {provider === 'zokoanime' ? 'ZokoAnime' : 'AnimeParadise'}</span>
        <span>Episodes: {episodeMeta.episodeProvider ?? 'AnimeSchedule'}</span>
        <span>{episode?.availableLanguages?.map(value => value.toUpperCase()).join(' / ') || 'Language information varies by provider'}</span>
      </footer>
    </PlayerShell>
  );
}
