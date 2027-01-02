import { Navigate, useParams } from 'react-router-dom';
import MoviesDetailPage from './MoviesDetailPage';
import MoviesTvDetailPage from './MoviesTvDetailPage';
import AnimeDetailPage from './AnimeDetailPage';

/** One canonical details entry point; each media type keeps its own provider adapter and detail sections. */
export default function TitleDetailsPage() {
  const { mediaType, externalId = '' } = useParams();
  if (!externalId || !/^[^/]{1,160}$/.test(externalId)) return <Navigate to="/not-found" replace />;
  if (mediaType === 'movie') return <MoviesDetailPage externalId={externalId}/>;
  if (mediaType === 'tv') return <MoviesTvDetailPage externalId={externalId}/>;
  if (mediaType === 'anime') return <AnimeDetailPage id={externalId}/>;
  return <Navigate to="/not-found" replace />;
}
