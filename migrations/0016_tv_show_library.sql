-- TV show My List records are separate from movie library refs.
-- TMDB IDs can overlap between movies and TV shows, so keep distinct keys/tables.
CREATE TABLE IF NOT EXISTS user_tv_show_library_refs (
  user_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  provider_id TEXT NOT NULL CHECK (provider_id = 'tmdb'),
  show_external_id TEXT NOT NULL CHECK (length(show_external_id) BETWEEN 1 AND 12),
  status TEXT CHECK (status IS NULL OR status IN ('watchlist', 'watched')),
  is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
  added_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, provider_id, show_external_id)
);
CREATE INDEX IF NOT EXISTS idx_user_tv_show_library_recent
  ON user_tv_show_library_refs(user_id, updated_at DESC);
