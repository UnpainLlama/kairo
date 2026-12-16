# Phase 8: viewing profiles and PIN protection

## Goal

Add multiple viewing profiles to one Kairo account. Account authentication remains account-wide; Movies and TV library state and playback progress are isolated by the active viewing profile. Profiles have independent names, avatars and optional PINs. A profile PIN is a viewing-profile lock, not a replacement for account sign-in.

## Boundaries

- `user_profiles` remains the Kairo account/authentication identity; viewing profiles live in `user_viewing_profiles`.
- Google/email identities, account settings, provider connections and YouTube account connections remain account-wide.
- Movies and TV My List, Favorites, Movie playback progress and TV episode progress are scoped by the active viewing profile.
- Anime remains its separately deployed app and Worker. This phase does not move Anime tables or alter Anime profile/history behavior.
- The active profile is derived from the authenticated server-side session. Client-supplied account IDs and profile ownership claims are not trusted.

## Profile rules

- Up to five viewing profiles per account, including the default profile. The limit is enforced by one conditional INSERT so concurrent requests cannot exceed it.
- Names are 2–24 characters and unique within an account, case-insensitively.
- Avatars are validated against the supported profile avatar identifiers.
- Optional numeric PINs contain 4–8 digits. Only a salted PBKDF2 verifier is stored; raw PINs are never written to D1.
- A PIN-protected profile requires verification before the active session can switch into it.
- The default profile cannot be deleted. Deleting another profile moves sessions using it to the default and cascades only that profile's Movies/TV data.
- PIN failures are limited per profile and, when a valid Cloudflare client IP is available, per IP. Bucket keys are SHA-256 hashes; raw IP addresses are not stored. Each applicable bucket allows at most eight attempts per 15-minute window.
- A successful PIN verification clears only that profile's counter. The IP-wide counter remains until its 15-minute window expires, so success on one profile cannot reset the shared IP budget before attempts against another profile.
- If the edge IP header is absent or malformed, the per-profile counter still applies and no shared `unknown` IP bucket is created. Valid IPv6 addresses are canonicalized before hashing so equivalent textual forms share one IP bucket.
- Migration `0018_auth_rate_limit_retention.sql` removes rate-limit rows older than seven days on migration and after subsequent rate-limit inserts or updates. Current authentication and provider rate-limit windows are no longer than 24 hours.
- This phase does not add kids/age-rating restrictions; the UI does not present a kids mode.

## Data model and migration

`migrations/0017_viewing_profiles.sql`:

1. Creates `user_viewing_profiles`, distinct from account-level `user_profiles`.
2. Creates one default viewing profile for every existing account, using the account display name truncated to the 24-character limit.
3. Rebuilds `sessions` with `active_profile_id` and a composite account/profile foreign key. Existing sessions are backfilled to their account's default profile.
4. Rebuilds `user_movie_library_refs`, `user_movie_watch_progress` and `user_tv_episode_watch_progress` with `profile_id` and a composite account/profile foreign key.
5. Copies existing saved Movies, TV and playback rows to each account's default viewing profile without changing provider IDs, content IDs or progress timestamps.

The migration was validated against a local SQLite fixture with two accounts, overlapping Movie/TV TMDB IDs, sessions, library rows and playback records. All records were preserved under the correct default profile; `PRAGMA foreign_key_check` returned no violations; and a cross-account profile foreign-key reference was rejected.

## Application implementation

- Session creation ensures new email/Google accounts have a default viewing profile before their first session is written.
- Session resolution returns the active profile only when it is joined through that account's session.
- Profile APIs support list, create, update, delete and select. Every mutating route validates the request origin and account/profile ownership.
- All Movies/TV library and progress GET, write and delete SQL predicates include both the authenticated account ID and active profile ID.
- Signed-in browser caches are isolated by account/profile. The default profile keeps the legacy account storage key so old local account cache data remains visible; non-default profiles use separate keys.
- The Kairo header has a profile switcher with a PIN unlock step. The profile manager supports creation, editing, avatar changes, PIN setup/change/removal and deletion.
- The default profile is protected from deletion. Removing a profile does not delete account authentication or another profile's data.

## PIN hashing and runtime constraint

`worker/auth/profile-pin.ts` stores a salted PBKDF2-HMAC-SHA-256 verifier with a fixed version and iteration count. Verification rejects malformed hashes, does not trust an iteration count read from D1 and compares derived keys in constant time.

The cost is 100,000 iterations to match the current Worker WebCrypto runtime ceiling used by Kairo's existing password verifier. This is a runtime compatibility compromise, not an ideal long-term PIN KDF: PIN entropy is limited and Worker CPU budgets apply. Staging CPU-budget measurements are still required before enabling profile PINs for production users.

## Validation

- Unit tests cover PIN hashing, malformed hashes and wrong PINs.
- Route tests cover unauthenticated access, account-scoped profile listing, omission of stored PIN hashes, cross-account profile access rejection and PIN throttling.
- Registration tests cover automatic default-profile creation before a new session is written.
- SQLite migration fixture covers legacy-data preservation and foreign-key isolation.
- CI must pass typecheck, all unit tests, build, isolated local D1 setup and the Kairo/YouTube.js integration smoke tests.
- Staging migration 0017 must be applied and verified before a Worker revision using the new session schema is deployed.

## Rollout

Migration 0017 rebuilds three D1 tables to add profile ownership and rebuilds the sessions table. Do not deploy the Worker before the migration is applied and verified on staging. Production remains gated and untouched.