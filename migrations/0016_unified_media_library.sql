-- Unify the account library for TMDB movies and TV shows.
-- Existing rows were written by the Movies-only library and remain movies.
-- Include media_type in the key because TMDB movie and TV identifiers can overlap.
CREATE TABLE user_movie_library_refs_new (
  user_id TEXT NOT NULL REFERENCES user_profiles(id) ON DELETE CASCADE,
  media_type TEXT NOT NULL DEFAULT 'movie' CHECK (media_type IN ('movie', 'tv')),
  provider_id TEXT NOT NULL,
  external_id TEXT NOT NULL,
  status TEXT CHECK (status IS NULL OR status IN ('watchlist', 'watched')),
  is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
  rating REAL CHECK (rating IS NULL OR (rating >= 0 AND rating <= 10)),
  added_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, media_type, provider_id, external_id)
);

INSERT INTO user_movie_library_refs_new (
  user_id, media_type, provider_id, external_id, status,
  is_favorite, rating, added_at, updated_at
)
SELECT
  user_id, 'movie', provider_id, external_id, status,
  is_favorite, rating, added_at, updated_at
FROM user_movie_library_refs;

DROP TABLE user_movie_library_refs;
ALTER TABLE user_movie_library_refs_new RENAME TO user_movie_library_refs;

CREATE INDEX IF NOT EXISTS idx_user_movie_library_refs_recent
  ON user_movie_library_refs(user_id, updated_at DESC);
