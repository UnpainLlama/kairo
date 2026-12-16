-- Account-scoped TV episode progress, independent from the show's library/list state.
-- The compound key keeps episodes distinct even when the same TMDB show has many seasons.
-- Client event timestamps prevent delayed updates from an older player event replacing newer progress.
CREATE TABLE IF NOT EXISTS user_tv_episode_watch_progress (
  user_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  provider_id TEXT NOT NULL,
  external_id TEXT NOT NULL,
  show_external_id TEXT NOT NULL DEFAULT '',
  show_title TEXT NOT NULL DEFAULT '',
  season_name TEXT,
  episode_title TEXT NOT NULL DEFAULT '',
  poster_url TEXT,
  still_url TEXT,
  hidden_from_continue INTEGER NOT NULL DEFAULT 0 CHECK (hidden_from_continue IN (0, 1)),
  season_number INTEGER NOT NULL CHECK (season_number >= 0 AND season_number <= 999),
  episode_number INTEGER NOT NULL CHECK (episode_number >= 0 AND episode_number <= 9999),
  progress_seconds REAL NOT NULL CHECK (progress_seconds >= 0),
  duration_seconds REAL NOT NULL CHECK (duration_seconds > 0),
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, provider_id, external_id, season_number, episode_number)
);
CREATE INDEX IF NOT EXISTS idx_user_tv_episode_watch_progress_recent
  ON user_tv_episode_watch_progress(user_id, completed, updated_at DESC);
