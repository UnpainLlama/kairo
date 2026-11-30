import { Link, useParams, useSearchParams } from "react-router-dom";
import { useAnimeData } from "../hooks/useAnimeData";
import { normalizeAnimeDetail } from "../lib/normalize";
import { RequestState, PageHeading } from "./StateViews";

type UnknownRecord = Record<string, unknown>;
function record(value: unknown): UnknownRecord | null {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value as UnknownRecord : null;
}

export function WatchGuidePage() {
  const { id = "" } = useParams();
  const [searchParams] = useSearchParams();
  const validKitsuId = /^\d+$/.test(id);
  const anilistId = searchParams.get("anilistId") ?? "";
  const validAniListId = /^\d+$/.test(anilistId);
  const request = useAnimeData<unknown>(validKitsuId && validAniListId ? `/episodes/${encodeURIComponent(anilistId)}` : null);
  const titleRequest = useAnimeData<unknown>(validKitsuId ? `/detail/${encodeURIComponent(id)}` : null);
  const anime = normalizeAnimeDetail(titleRequest.data);
  const root = record(request.data);
  const providers = record(root?.providers) ?? record(record(root?.results)?.providers) ?? {};
  const rows = Object.entries(providers).map(([name, value]) => ({ name, value: record(value) })).filter((item) => item.value !== null);

  return <main className="anime-content-page">
    <PageHeading eyebrow="EPISODE GUIDE" title={anime?.title ?? "Episode guide"} description="Episode lookup uses an AniList-compatible ID resolved from Kitsu mappings or the independent ARM mapping dataset." />
    <RequestState loading={request.loading || titleRequest.loading} error={request.error ?? titleRequest.error} />
    {!validAniListId && !titleRequest.loading && <div className="anime-state">No AniList compatibility ID was found in Kitsu or ARM, so Miruro cannot look up episodes for this title.</div>}
    {validAniListId && !rows.length && !request.loading && !request.error && <div className="anime-state">No episode providers are currently returning episode lists for this title.</div>}
    {rows.map(({ name, value }) => {
      const episodes = record(value?.episodes);
      const sub = Array.isArray(episodes?.sub) ? episodes.sub : [];
      const dub = Array.isArray(episodes?.dub) ? episodes.dub : [];
      return <section className="anime-provider-block" key={name}><h2>{name}</h2>
        {([{ label: "Sub", rows: sub }, { label: "Dub", rows: dub }] as const).map((group) => group.rows.length > 0 && <div key={group.label} className="anime-episode-group"><h3>{group.label}</h3><div className="anime-episode-list">
          {group.rows.map((item, index) => {
            const episode = record(item);
            const slug = typeof episode?.id === "string" ? episode.id.split("/").filter(Boolean).at(-1) ?? "" : "";
            const number = String(episode?.number ?? episode?.episodeNumber ?? index + 1);
            return <div className="anime-episode-item" key={slug || number}><span>Episode {number}</span><span>{String(episode?.title ?? "")}</span><Link to={`/watch/${id}/${number}?anilistId=${encodeURIComponent(anilistId)}&provider=${encodeURIComponent(name)}&category=${group.label.toLowerCase()}&slug=${encodeURIComponent(slug)}`}>Select</Link></div>;
          })}
        </div></div>)}
      </section>;
    })}
    <p className="anime-note">Miruro currently accepts AniList IDs as compatibility keys; Kairo does not use AniList as its catalogue API. Direct embed and M3U8 playback are not enabled in this release.</p>
  </main>;
}
