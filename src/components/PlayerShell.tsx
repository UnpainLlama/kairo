import type { ReactNode } from 'react';
import { ArrowLeft, Clapperboard } from 'lucide-react';

export default function PlayerShell({ title, mediaLabel, onBack, children, actions }: {
  title: string;
  mediaLabel: 'Movie' | 'TV' | 'Anime';
  onBack: () => void;
  children: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="kairo-player-shell" data-media-type={mediaLabel.toLowerCase()}>
      <header className="kairo-player-topbar">
        <button type="button" onClick={onBack} aria-label="Back from player"><ArrowLeft size={21}/></button>
        <span className="kairo-player-brand"><Clapperboard size={16}/> KAIRO <i/> {mediaLabel}</span>
        <strong title={title}>{title}</strong>
        <div className="kairo-player-topbar-actions">{actions}</div>
      </header>
      {children}
    </div>
  );
}
