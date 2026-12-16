-- Phase 8: viewing profiles. Preserve staging's deployed metadata columns as well as
-- the canonical fields consumed by the current Worker.
PRAGMA foreign_keys = ON;

CREATE TABLE user_viewing_profiles (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 24),
  avatar_id TEXT NOT NULL DEFAULT 'profile-01',
  is_default INTEGER NOT NULL DEFAULT 0 CHECK (is_default IN (0, 1)),
  pin_hash TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE (user_id, id),
  UNIQUE (user_id, name COLLATE NOCASE)
);
CREATE UNIQUE INDEX idx_user_viewing_profiles_default ON user_viewing_profiles(user_id) WHERE is_default = 1;

INSERT INTO user_viewing_profiles (id, user_id, name, avatar_id, is_default, pin_hash, created_at, updated_at)
SELECT 'default-' || id, id, substr(CASE WHEN trim(display_name) = '' THEN 'Profile' ELSE display_name END, 1, 24),
       'profile-01', 1, NULL, CAST(strftime('%s', 'now') AS INTEGER) * 1000,
       CAST(strftime('%s', 'now') AS INTEGER) * 1000
FROM user_profiles;

-- Retain OAuth/session metadata added by the deployed staging Worker.
CREATE TABLE sessions_new (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  active_profile_id TEXT NOT NULL, token_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, last_used_at TEXT, user_agent TEXT, ip_prefix TEXT,
  access_email TEXT, access_subject TEXT,
  FOREIGN KEY (user_id, active_profile_id) REFERENCES user_viewing_profiles(user_id, id) ON DELETE CASCADE
);
INSERT INTO sessions_new (id,user_id,active_profile_id,token_hash,expires_at,created_at,last_used_at,user_agent,ip_prefix,access_email,access_subject)
SELECT s.id,s.user_id,vp.id,s.token_hash,s.expires_at,s.created_at,s.last_used_at,s.user_agent,s.ip_prefix,s.access_email,s.access_subject
FROM sessions s JOIN user_viewing_profiles vp ON vp.user_id=s.user_id AND vp.is_default=1;
DROP TABLE sessions;
ALTER TABLE sessions_new RENAME TO sessions;
CREATE INDEX idx_sessions_user ON sessions(user_id, expires_at);
CREATE INDEX idx_sessions_expiry ON sessions(expires_at);

-- Unified library: preserve existing movie/TV rows and media_type distinction.
CREATE TABLE user_movie_library_refs_new (
  user_id TEXT NOT NULL, profile_id TEXT NOT NULL,
  media_type TEXT NOT NULL DEFAULT 'movie' CHECK (media_type IN ('movie','tv')),
  provider_id TEXT NOT NULL, external_id TEXT NOT NULL,
  status TEXT CHECK (status IS NULL OR status IN ('watchlist','watched')),
  is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0,1)),
  rating REAL CHECK (rating IS NULL OR (rating >= 0 AND rating <= 10)),
  added_at INTEGER NOT NULL, updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id,profile_id,media_type,provider_id,external_id),
  FOREIGN KEY (user_id,profile_id) REFERENCES user_viewing_profiles(user_id,id) ON DELETE CASCADE
);
INSERT INTO user_movie_library_refs_new (user_id,profile_id,media_type,provider_id,external_id,status,is_favorite,rating,added_at,updated_at)
SELECT user_id,'default-'||user_id,media_type,provider_id,external_id,status,is_favorite,rating,added_at,updated_at FROM user_movie_library_refs;
DROP TABLE user_movie_library_refs;
ALTER TABLE user_movie_library_refs_new RENAME TO user_movie_library_refs;
CREATE INDEX idx_user_movie_library_refs_recent ON user_movie_library_refs(user_id,profile_id,updated_at DESC);

-- Movie progress: keep descriptive metadata; completed is derived for legacy rows.
CREATE TABLE user_movie_watch_progress_new (
  user_id TEXT NOT NULL, profile_id TEXT NOT NULL, provider_id TEXT NOT NULL, external_id TEXT NOT NULL,
  title TEXT NOT NULL, poster_url TEXT, backdrop_url TEXT,
  progress_seconds REAL NOT NULL DEFAULT 0 CHECK (progress_seconds >= 0),
  duration_seconds REAL CHECK (duration_seconds IS NULL OR duration_seconds > 0),
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0,1)), updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id,profile_id,provider_id,external_id),
  FOREIGN KEY (user_id,profile_id) REFERENCES user_viewing_profiles(user_id,id) ON DELETE CASCADE
);
INSERT INTO user_movie_watch_progress_new (user_id,profile_id,provider_id,external_id,title,poster_url,backdrop_url,progress_seconds,duration_seconds,completed,updated_at)
SELECT user_id,'default-'||user_id,provider_id,external_id,title,poster_url,backdrop_url,progress_seconds,duration_seconds,
       CASE WHEN duration_seconds IS NOT NULL AND duration_seconds > 0 AND progress_seconds >= duration_seconds THEN 1 ELSE 0 END,updated_at
FROM user_movie_watch_progress;
DROP TABLE user_movie_watch_progress;
ALTER TABLE user_movie_watch_progress_new RENAME TO user_movie_watch_progress;
CREATE INDEX idx_user_movie_watch_progress_recent ON user_movie_watch_progress(user_id,profile_id,completed,updated_at DESC);

-- TV progress: retain display metadata and deployed show_external_id while adding
-- external_id as the canonical Worker key (same value, not a new identity).
CREATE TABLE user_tv_episode_watch_progress_new (
  user_id TEXT NOT NULL, profile_id TEXT NOT NULL, provider_id TEXT NOT NULL,
  external_id TEXT NOT NULL, show_external_id TEXT NOT NULL,
  season_number INTEGER NOT NULL CHECK (season_number >= 0 AND season_number <= 999),
  episode_number INTEGER NOT NULL CHECK (episode_number >= 0 AND episode_number <= 9999),
  show_title TEXT NOT NULL, season_name TEXT, episode_title TEXT NOT NULL,
  poster_url TEXT, still_url TEXT, hidden_from_continue INTEGER NOT NULL DEFAULT 0 CHECK (hidden_from_continue IN (0,1)),
  progress_seconds REAL NOT NULL CHECK (progress_seconds >= 0),
  duration_seconds REAL NOT NULL CHECK (duration_seconds > 0),
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0,1)), updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id,profile_id,provider_id,external_id,season_number,episode_number),
  FOREIGN KEY (user_id,profile_id) REFERENCES user_viewing_profiles(user_id,id) ON DELETE CASCADE
);
INSERT INTO user_tv_episode_watch_progress_new (user_id,profile_id,provider_id,external_id,show_external_id,season_number,episode_number,show_title,season_name,episode_title,poster_url,still_url,hidden_from_continue,progress_seconds,duration_seconds,completed,updated_at)
SELECT user_id,'default-'||user_id,provider_id,COALESCE(NULLIF(show_external_id,''),external_id),COALESCE(NULLIF(show_external_id,''),external_id),season_number,episode_number,show_title,season_name,episode_title,poster_url,still_url,hidden_from_continue,progress_seconds,duration_seconds,completed,updated_at
FROM user_tv_episode_watch_progress;
DROP TABLE user_tv_episode_watch_progress;
ALTER TABLE user_tv_episode_watch_progress_new RENAME TO user_tv_episode_watch_progress;
CREATE INDEX idx_user_tv_episode_watch_progress_recent ON user_tv_episode_watch_progress(user_id,profile_id,completed,updated_at DESC);
