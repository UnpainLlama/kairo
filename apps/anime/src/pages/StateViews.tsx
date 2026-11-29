export function RequestState({ loading, error, empty, emptyText = "No anime found for these filters." }: { loading?: boolean; error?: string | null; empty?: boolean; emptyText?: string }) {
  if (loading) return <div className="anime-state" role="status"><span className="anime-spinner" /> Loading anime…</div>;
  if (error) return <div className="anime-state anime-state--error" role="alert">{error}</div>;
  if (empty) return <div className="anime-state">{emptyText}</div>;
  return null;
}

export function PageHeading({ eyebrow = "KAIRO ANIME", title, description }: { eyebrow?: string; title: string; description?: string }) {
  return <div className="anime-page-heading"><span>{eyebrow}</span><h1>{title}</h1>{description && <p>{description}</p>}</div>;
}
