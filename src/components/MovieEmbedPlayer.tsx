import { useMemo } from 'react';
import { cinesrcMovieEmbedUrl } from '../lib/moviePlayback';
import CineSrcEmbedPlayer, { type CineSrcProgressReason } from './CineSrcEmbedPlayer';

type Props = {
  /** Numeric TMDB movie ID, supplied by the Movies catalogue. */
  tmdbId: string;
  title: string;
  onBack: () => void;
  initialTime?: number;
  onProgress?: (currentTime: number, duration: number, completed: boolean, reason: CineSrcProgressReason) => void;
};

export default function MovieEmbedPlayer({ tmdbId, title, onBack, initialTime = 0, onProgress }: Props) {
  const embedUrl = useMemo(() => {
    try { return cinesrcMovieEmbedUrl(tmdbId, initialTime); } catch { return null; }
  }, [tmdbId, initialTime]);

  return <CineSrcEmbedPlayer embedUrl={embedUrl} title={title} onBack={onBack} onProgress={onProgress} failureLabel="title" backLabel="Back to movie details" />;
}
