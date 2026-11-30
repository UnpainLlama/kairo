import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Clock3, Play } from "lucide-react";
import { getWatchHistory, type WatchHistoryEntry } from "../lib/watchHistory";
import { PageHeading } from "./StateViews";

export function HistoryPage() {
  const [entries, setEntries] = useState<WatchHistoryEntry[]>(() => getWatchHistory());
  useEffect(() => {
    const refresh = () => setEntries(getWatchHistory());
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    return () => {
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
    };
  }, []);

  return (
    <main className="anime-content-page anime-history-page">
      <PageHeading eyebrow="YOUR ANIME" title="Watch history" description="Pick up an episode where you left off. Your history is saved on this device." />
      {entries.length ? (
        <div className="anime-history-grid">
          {entries.map((entry) => (
            <Link className="anime-history-card" key={entry.animeId + "-" + entry.episodeNumber} to={"/watch/" + encodeURIComponent(entry.animeId) + "/" + entry.episodeNumber}>
              <span className="anime-history-card__poster">
                {(entry.bannerImage || entry.coverImage) ? <img src={entry.bannerImage || entry.coverImage} alt="" loading="lazy" /> : <span>NO ARTWORK</span>}
                <span className="anime-history-card__play"><Play size={18} fill="currentColor" /></span>
                <i><b style={{ width: entry.progressPercent + "%" }} /></i>
              </span>
              <span className="anime-history-card__copy">
                <strong>{entry.animeTitle}</strong>
                <small>Episode {entry.episodeNumber} · {entry.progressPercent ? entry.progressPercent + "% watched" : "Not started"}</small>
              </span>
            </Link>
          ))}
        </div>
      ) : (
        <div className="anime-history-empty">
          <Clock3 size={28} />
          <h2>Nothing in your history yet</h2>
          <p>Open an episode and your progress will appear here automatically.</p>
          <Link className="anime-button anime-button--primary" to="/browse/trending">Explore anime</Link>
        </div>
      )}
    </main>
  );
}
