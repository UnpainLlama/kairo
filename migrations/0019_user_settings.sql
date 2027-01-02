-- Phase 3: account-wide and active-viewing-profile preference persistence.
-- Existing media library, progress and Anime localStorage records are not modified.
CREATE TABLE user_account_settings (
  user_id TEXT PRIMARY KEY REFERENCES user_profiles(id) ON DELETE CASCADE,
  settings_json TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL
);

CREATE TABLE user_viewing_profile_settings (
  user_id TEXT NOT NULL,
  profile_id TEXT NOT NULL,
  settings_json TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, profile_id),
  FOREIGN KEY (user_id, profile_id)
    REFERENCES user_viewing_profiles(user_id, id) ON DELETE CASCADE
);
