# Phase 8: viewing profiles and PIN protection

## Goal

Add multiple viewing profiles to a single Kairo account. Account authentication remains account-wide; Movies and TV library state and playback progress become profile-scoped. Each profile can have its own display name, avatar and optional PIN. A profile PIN is a viewing-profile lock, not a replacement for account sign-in.

## Boundaries

- Keep `user_profiles` as the Kairo account/authentication identity. Viewing profiles live in the separate `user_viewing_profiles` table.
- Keep Google/email identities, account settings, sessions, provider connections and YouTube account connections account-wide.
- Scope Movies and TV My List, Favorites and movie/episode watch progress by the active viewing profile.
- Preserve the existing default Movie/TV library and progress by migrating it into one default viewing profile per account.
- Anime remains its separately deployed app and Worker. This phase does not move Anime tables or alter Anime profile/history behavior.
- Do not accept a client-supplied account ID or profile ownership claim. The active profile comes from the authenticated server-side session; profile selection must verify that the target profile belongs to that session's account.

## Profile rules

- Up to five viewing profiles per account, including the default profile.
- Profile names are 2–24 characters and unique within an account, case-insensitively.
- Each profile has a validated avatar identifier and an optional numeric PIN (4–8 digits). Age-based content restrictions are not part of this phase.
- The default profile cannot be deleted. A profile cannot be switched to without verifying its PIN when one is configured.
- Profile deletion removes only that profile's Movies/TV saved state and progress. Account authentication and other profiles remain intact.
- PIN attempts must be rate-limited server-side using hashed account/profile/IP bucket keys. Do not store raw PINs or raw IP addresses.

## Data model and migration

`migrations/0017_viewing_profiles.sql` is the initial schema slice:

1. Create `user_viewing_profiles`, distinct from account-level `user_profiles`.
2. Create a default viewing profile for every existing account, preserving a readable account display name (truncated to the profile-name limit).
3. Bind existing sessions to their account's default viewing profile. A composite foreign key prevents a session from referencing another account's profile.
4. Rebuild `user_movie_library_refs`, `user_movie_watch_progress` and `user_tv_episode_watch_progress` with a `profile_id` and a composite account/profile foreign key.
5. Copy every existing saved Movie, TV and progress row to the corresponding default profile without changing the content identifiers or progress timestamps.

The migration was validated against a local SQLite fixture with two accounts, overlapping Movie/TV TMDB identifiers, saved-library rows, playback rows and existing sessions. The fixture retained all rows, assigned them to the right default profile and passed `PRAGMA foreign_key_check`. Cross-account profile references were rejected by the composite foreign keys.

The migration is not applied to staging or production by this draft PR. It must not be applied until the complete API and UI implementation is reviewed and the final Phase 8 PR is ready.

## PIN hashing

`worker/auth/profile-pin.ts` stores only a salted PBKDF2-HMAC-SHA-256 verifier. The encoded format pins the version and iteration count; verification rejects malformed hashes and does not trust an iteration count read from D1. Comparison is constant-time. Raw PINs are never persisted.

The iteration count matches Kairo's existing password verifier because the current Cloudflare Workers WebCrypto runtime has the documented 100,000-iteration ceiling. This is not an ideal long-term PIN KDF: PINs have low entropy, and Worker CPU limits apply. The completed feature must include per-profile and per-IP rate limits, a cooldown after repeated failures, and staging CPU-budget measurement before release.

## Remaining implementation checklist

- [ ] Ensure newly registered email and Google accounts receive a default viewing profile before their first session is created.
- [ ] Extend the session resolver to return the active profile only when it belongs to the authenticated account; fall back safely to the default profile.
- [ ] Add list/create/update/delete/select profile APIs, with a five-profile limit, origin checks, validation, account ownership checks and PIN verification/rate limits.
- [ ] Scope every Movies/TV library and progress D1 query, upsert and delete by both account ID and active profile ID.
- [ ] Scope Movies/TV browser caches by viewing profile, and refresh account/profile context after switching.
- [ ] Add profile chooser, profile management, PIN setup/change/removal and a locked-profile flow in the Kairo shell.
- [ ] Keep the default profile accessible as the migration destination and prevent deleting it.
- [ ] Add route tests for account isolation, cross-account profile access, PIN lockout, profile CRUD limits, profile switching and legacy-data preservation.
- [ ] Run typecheck, tests, build, isolated D1 integration tests and staging migration verification before marking this PR ready.
- [ ] Apply migration 0017 to staging only after review; do not deploy the Worker or touch production as part of this draft.

## Rollout

The schema migration is additive from the product's perspective but rebuilds three D1 tables to add the profile dimension. The Worker must not be deployed before migration 0017 is applied. The migration is one-way: code rollback can still read the profile-specific schema only after the previous Worker is kept off that database; plan and test rollback before staging deployment. Production remains blocked.
