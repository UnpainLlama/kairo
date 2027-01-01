import { Link, useParams } from 'react-router-dom';
import { TvTitleDetail } from '../components/TvTitleDetail';
import '../styles-netflix.css';

export default function MoviesTvDetailPage({ externalId: externalIdProp }: { externalId?: string } = {}) {
  const params = useParams();
  const externalId = externalIdProp ?? params.externalId ?? '';
  return (
    <div className="nf nf-detail-page">
      <Link to="/tv-shows" className="nf-back">Back to TV Shows</Link>
      <article className="nf-modal"><TvTitleDetail key={externalId} externalId={externalId} /></article>
    </div>
  );
}
