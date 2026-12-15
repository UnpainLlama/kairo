-- TV playback progress is scoped to a show, season and episode. Movie progress remains in its
-- existing table and key space. Client timestamps prevent delayed events overwriting newer progress.
CREATE TABLE IF NOT EXISTS user_tv_episode_watch_progress (
  user_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  provider_id TEXT NOT NULL,
  show_external_id TEXT NOT NULL,
  season_number INTEGER NOT NULL CHECK (season_number >= 0 AND season_number <= 999),
  episode_number INTEGER NOT NULL CHECK (episode_number >= 0 AND episode_number <= 9999),
  show_title TEXT NOT NULL,
  season_name TEXT,
  episode_title TEXT NOT NULL,
  poster_url TEXT,
  still_url TEXT,
  hidden_from_continue INTEGER NOT NULL DEFAULT 0 CHECK (hidden_from_continue IN (0, 1)),
  progress_seconds REAL NOT NULL CHECK (progress_seconds >= 0),
  duration_seconds REAL NOT NULL CHECK (duration_seconds > 0 AND duration_seconds <= 108000),
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, provider_id, show_external_id, season_number, episode_number)
);

CREATE INDEX IF NOT EXISTS idx_user_tv_episode_watch_progress_recent
  ON user_tv_episode_watch_progress(user_id, completed, updated_at DESC);
