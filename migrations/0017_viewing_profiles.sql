-- Phase 8: separate account authentication from a user's viewing profiles.
-- Existing Movies/TV state is preserved in the account's default viewing profile.
-- This migration follows 0016_unified_media_library.sql.

PRAGMA foreign_keys = ON;

CREATE TABLE user_viewing_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 24),
  avatar_id TEXT NOT NULL DEFAULT 'profile-01',
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  is_kids INTEGER NOT NULL DEFAULT 0 CHECK (is_kids IN (0, 1)),
  -- Encoded PBKDF2 hash only. Raw PINs are never stored.
  pin_hash TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (user_id, id),
  UNIQUE (user_id, name COLLATE NOCASE)
);

CREATE UNIQUE INDEX idx_user_viewing_profiles_default
  ON user_viewing_profiles(user_id) WHERE is_default = 1;

-- Existing account holders start with one default viewing profile.
INSERT INTO user_viewing_profiles (
  id, user_id, name, avatar_id, is_default, is_kids, pin_hash, created_at, updated_at
)
SELECT
  'default-' || id,
  id,
  substr(display_name, 1, 24),
  'profile-01',
  1,
  0,
  NULL,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000,
  CAST(strftime('%s', 'now') AS INTEGER) * 1000
FROM user_profiles;

-- Bind every existing browser session to its account's default viewing profile.
-- The composite foreign key prevents a session from selecting another account's profile.
CREATE TABLE sessions_new (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  active_profile_id TEXT NOT NULL,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_used_at TEXT,
  user_agent TEXT,
  ip_prefix TEXT,
  FOREIGN KEY (user_id, active_profile_id)
    REFERENCES user_viewing_profiles(user_id, id) ON DELETE CASCADE
);

INSERT INTO sessions_new (
  id, user_id, active_profile_id, token_hash, expires_at,
  created_at, last_used_at, user_agent, ip_prefix
)
SELECT
  s.id, s.user_id, vp.id, s.token_hash, s.expires_at,
  s.created_at, s.last_used_at, s.user_agent, s.ip_prefix
FROM sessions s
INNER JOIN user_viewing_profiles vp
  ON vp.user_id = s.user_id AND vp.is_default = 1;

DROP TABLE sessions;
ALTER TABLE sessions_new RENAME TO sessions;

CREATE INDEX idx_sessions_user ON sessions(user_id, expires_at);
CREATE INDEX idx_sessions_expiry ON sessions(expires_at);

-- Rebuild the unified Movies + TV library with viewing-profile ownership.
CREATE TABLE user_movie_library_refs_new (
  user_id TEXT NOT NULL,
  profile_id TEXT NOT NULL,
  media_type TEXT NOT NULL DEFAULT 'movie' CHECK (media_type IN ('movie', 'tv')),
  provider_id TEXT NOT NULL,
  external_id TEXT NOT NULL,
  status TEXT CHECK (status IS NULL OR status IN ('watchlist', 'watched')),
  is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
  rating REAL CHECK (rating IS NULL OR (rating >= 0 AND rating <= 10)),
  added_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, profile_id, media_type, provider_id, external_id),
  FOREIGN KEY (user_id, profile_id)
    REFERENCES user_viewing_profiles(user_id, id) ON DELETE CASCADE
);

INSERT INTO user_movie_library_refs_new (
  user_id, profile_id, media_type, provider_id, external_id, status,
  is_favorite, rating, added_at, updated_at
)
SELECT
  user_id, 'default-' || user_id, media_type, provider_id, external_id, status,
  is_favorite, rating, added_at, updated_at
FROM user_movie_library_refs;

DROP TABLE user_movie_library_refs;
ALTER TABLE user_movie_library_refs_new RENAME TO user_movie_library_refs;

CREATE INDEX idx_user_movie_library_refs_recent
  ON user_movie_library_refs(user_id, profile_id, updated_at DESC);

-- Rebuild movie playback progress under the default profile.
CREATE TABLE user_movie_watch_progress_new (
  user_id TEXT NOT NULL,
  profile_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  external_id TEXT NOT NULL,
  progress_seconds REAL NOT NULL CHECK (progress_seconds >= 0),
  duration_seconds REAL NOT NULL CHECK (duration_seconds > 0),
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, profile_id, provider_id, external_id),
  FOREIGN KEY (user_id, profile_id)
    REFERENCES user_viewing_profiles(user_id, id) ON DELETE CASCADE
);

INSERT INTO user_movie_watch_progress_new (
  user_id, profile_id, provider_id, external_id, progress_seconds,
  duration_seconds, completed, updated_at
)
SELECT
  user_id, 'default-' || user_id, provider_id, external_id, progress_seconds,
  duration_seconds, completed, updated_at
FROM user_movie_watch_progress;

DROP TABLE user_movie_watch_progress;
ALTER TABLE user_movie_watch_progress_new RENAME TO user_movie_watch_progress;

CREATE INDEX idx_user_movie_watch_progress_recent
  ON user_movie_watch_progress(user_id, profile_id, completed, updated_at DESC);

-- Rebuild TV episode progress under the default profile.
CREATE TABLE user_tv_episode_watch_progress_new (
  user_id TEXT NOT NULL,
  profile_id TEXT NOT NULL,
  provider_id TEXT NOT NULL,
  external_id TEXT NOT NULL,
  season_number INTEGER NOT NULL CHECK (season_number >= 0 AND season_number <= 999),
  episode_number INTEGER NOT NULL CHECK (episode_number >= 0 AND episode_number <= 9999),
  progress_seconds REAL NOT NULL CHECK (progress_seconds >= 0),
  duration_seconds REAL NOT NULL CHECK (duration_seconds > 0),
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, profile_id, provider_id, external_id, season_number, episode_number),
  FOREIGN KEY (user_id, profile_id)
    REFERENCES user_viewing_profiles(user_id, id) ON DELETE CASCADE
);

INSERT INTO user_tv_episode_watch_progress_new (
  user_id, profile_id, provider_id, external_id, season_number, episode_number,
  progress_seconds, duration_seconds, completed, updated_at
)
SELECT
  user_id, 'default-' || user_id, provider_id, external_id, season_number, episode_number,
  progress_seconds, duration_seconds, completed, updated_at
FROM user_tv_episode_watch_progress;

DROP TABLE user_tv_episode_watch_progress;
ALTER TABLE user_tv_episode_watch_progress_new RENAME TO user_tv_episode_watch_progress;

CREATE INDEX idx_user_tv_episode_watch_progress_recent
  ON user_tv_episode_watch_progress(user_id, profile_id, completed, updated_at DESC);
