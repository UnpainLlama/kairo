import CineSrcEmbedPlayer from './CineSrcEmbedPlayer';

type Props = {
  /** Numeric TMDB movie ID, supplied by the Movies catalogue. */
  tmdbId: string;
  title: string;
  onBack: () => void;
  initialTime?: number;
  onProgress?: (currentTime: number, duration: number, completed: boolean, reason: 'timeupdate' | 'pause' | 'ended' | 'pagehide') => void;
};

/** Backwards-compatible Movie wrapper around Kairo's shared CineSrc embed player. */
export default function MovieEmbedPlayer(props: Props) {
  return <CineSrcEmbedPlayer {...props} mediaType="movie" />;
}
