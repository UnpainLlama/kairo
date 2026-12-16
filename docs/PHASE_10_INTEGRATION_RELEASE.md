# Phase 10 — integration and release readiness

## Goal

Verify the merged Movies/TV platform, account and profile boundaries, playback, persistence, accessibility, database migration history and separate Anime deployment as one release candidate. This phase adds no new user-facing feature scope.

## Release boundaries

- CineSrc remains the exclusive Movie and TV playback provider.
- TMDB remains the Movies/TV catalogue and metadata provider.
- YouTube trailers are promotional previews only; they must not become an alternative playback provider.
- Anime remains separately owned and deployed from `apps/anime` through its own Worker and the root Service Binding.
- Account authentication remains distinct from viewing-profile selection.
- Guest storage, signed-in account storage and profile-scoped library/progress data must not leak across identities.
- Production D1 migrations and Worker deployment require a verified backup/restore path and explicit production approval.

## Acceptance checklist

### 1. Phase and documentation reconciliation

- [x] Refresh PR #148 against current `main`; distinguish the merged Phase 1 Movies stability work in PR #139 from completion of the migration/baseline audit.
- [ ] Review and close PR #148 after approval.
- [ ] Confirm Phases 2–8 merge state and Phase 9 source changes against the actual repository.
- [ ] Keep `docs/IMPLEMENTATION_STATUS.md` and `docs/IMPLEMENTATION_ROADMAP.md` as the authoritative programme status.
- [ ] Confirm Phase 10 is an integration/release gate, not a new feature phase.

### 2. Build and automated checks

- [ ] Root Kairo typecheck, unit tests and production build pass on the exact release candidate.
- [ ] Dedicated Anime build, typecheck, unit tests and deployment smoke checks pass.
- [ ] The root Worker's Anime Service Binding smoke checks verify the Anime UI, health response and API routes.
- [ ] Local D1 migrations apply to a disposable database without remote credentials or remote targets.
- [ ] The migration journal is inspected by exact migration names. In particular, reconcile `0012_movies_catalogue.sql` and `0012_youtube_recommendations.sql` before making any migration rename or reorder.

### 3. Account, profile and data integrity

- [ ] Exercise unauthenticated, expired-session and revoked-session access for every private Movies/TV library and progress route.
- [ ] Exercise Account A/Profile A1, Account A/Profile A2 and Account B/Profile B1 read/write/delete isolation.
- [ ] Verify that client-controlled account/profile identifiers cannot override the server-derived session identity.
- [ ] Test profile creation limits and name uniqueness under concurrency; test deletion while sessions are active and profile switching during playback.
- [ ] Verify guest-to-account migration, local browser persistence and account switching without cross-account or cross-profile leakage.
- [ ] Run isolated D1 fixtures for migration 0017, profile foreign keys, delete cascades, Movie/TV identity collisions and playback progress preservation.
- [ ] Apply migration 0018 to staging and verify stale rate-limit rows are pruned while current windows remain.
- [ ] Verify concurrent PIN failures against isolated D1 and confirm the profile/IP counters cannot be bypassed through lost updates.
- [ ] Measure PIN hash/verification CPU and wall-clock time on the deployed Cloudflare Worker runtime, plan and compatibility date. Keep the current KDF parameters until measurements and a verifier migration plan support a change.

### 4. Movies, TV and trailer journeys

- [ ] Verify Movie discovery, search, genres, details, watchlist, watched/favorite state and CineSrc playback.
- [ ] Verify TV discovery, season selection, specials, irregular episode numbering, episode details and CineSrc playback.
- [ ] Verify next/previous episode navigation and Continue Watching resume/completion behavior.
- [ ] Exercise delayed writes, episode switching, tab close, account switching and profile switching while progress writes are pending.
- [ ] Verify trailer selection, YouTube privacy-enhanced iframe loading, no autoplay before user action, Escape dismissal, overlay close, focus trapping and focus restoration.
- [ ] Run desktop and mobile browser checks, keyboard-only navigation, screen-reader review, reduced-motion review and visual grayscale regression checks.

### 5. Staging and production safety

- [ ] Inspect the staging D1 schema and exact migration journal before and after the candidate migration sequence.
- [ ] Verify row counts, default-profile backfill, session metadata, indexes and `PRAGMA foreign_key_check` after migration.
- [ ] Capture a production D1 export/backup and restore it to an isolated database; record the evidence and tested recovery procedure.
- [ ] Record production schema and migration journal read-only before planning any production migration.
- [ ] Confirm production database and KV resource identifiers; replace deployment placeholders only through the approved deployment process.
- [ ] Obtain explicit approval before any production D1 migration or Worker deployment.

## Release decision

A successful typecheck, test suite and build are necessary but not sufficient. Do not declare the programme production-ready until the browser/device checks, runtime PIN measurements, isolated D1 authorization and migration tests, staging acceptance, and production backup restore have documented evidence. Production remains gated until explicit approval.
