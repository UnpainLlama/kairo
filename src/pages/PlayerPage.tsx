import MoviesWatchPage from './MoviesWatchPage';
import MoviesTvWatchPage from './MoviesTvWatchPage';
import AnimePlayerPage from './AnimePlayerPage';

export type PlayerMediaType = 'movie' | 'tv' | 'anime';

export default function PlayerPage({ mediaType }: { mediaType: PlayerMediaType }) {
  if (mediaType === 'movie') return <MoviesWatchPage />;
  if (mediaType === 'tv') return <MoviesTvWatchPage />;
  return <AnimePlayerPage />;
}
