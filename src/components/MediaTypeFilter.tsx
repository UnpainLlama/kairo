import { useSearchParams } from 'react-router-dom';
import type { MediaQueryType } from '../lib/media';

const OPTIONS: { value: MediaQueryType; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'movie', label: 'Movies' },
  { value: 'tv', label: 'TV Shows' },
];

export default function MediaTypeFilter() {
  const [params, setParams] = useSearchParams();
  const selected = (['all', 'movie', 'tv'].includes(params.get('type') ?? '')
    ? params.get('type')
    : 'all') as MediaQueryType;

  const choose = (type: MediaQueryType) => {
    const next = new URLSearchParams(params);
    if (type === 'all') next.delete('type');
    else next.set('type', type);
    setParams(next, { replace: false });
  };

  return (
    <div className="nf-chips nf-media-filter" role="group" aria-label="Filter by media type">
      {OPTIONS.map(option => (
        <button key={option.value} type="button" aria-pressed={selected === option.value} onClick={() => choose(option.value)}>
          {option.label}
        </button>
      ))}
    </div>
  );
}
