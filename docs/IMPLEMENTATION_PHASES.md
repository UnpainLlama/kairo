# KAIRO platform consolidation — three-phase implementation plan

**Product decision:** one KAIRO frontend experience. Anime is a Browse genre/collection and media type, not a separate top-level platform.
**Reference direction:** CloudStream is the primary interface and interaction reference; selected Netflix discovery/search patterns are supplementary.
**Checkpoint:** commit `re437` (empty commit created before implementation).
**Working branches:** `phase-2/content-consolidation` for Phase 2; Phase 3 starts from the verified Phase 2 head.

## Phase 1 — Platform foundation and unified entry points

**Goal:** establish the single-platform navigation and canonical route contract without deleting working media functionality.

Deliverables:
- One global shell with Home, Browse, Search and Library as primary destinations.
- Remove the Movies/Anime section switcher and separate Anime navigation destination.
- Establish `/browse`, `/search` and `/library` as canonical destinations.
- Add a global Browse media selector: All, Movies, TV Shows and Anime.
- Surface Anime catalogue results inside Browse using the existing same-origin Anime Worker API.
- Redirect the exact `/anime` entry to Browse with the Anime filter selected.
- Add canonical Movie/TV detail and player route aliases while preserving the existing deep-link routes.
- Move the main SearchBar to the global `/search` route.
- Preserve the Anime Worker, Service Binding, provider credentials, API endpoints and existing Anime deep-link service during migration.
- Record the three-phase sequence and revise the shell regression tests.

Exit checks:
- Primary navigation contains no separate Anime platform destination.
- `/browse?genre=anime` loads the AnimeSchedule catalogue through `/api/anime`.
- Existing Movie/TV route URLs continue to render.
- `/anime` opens the main KAIRO Browse surface.
- SearchBar submits to `/search`.
- Root typecheck, tests and production build pass.

## Phase 2 — Consolidate discovery, details and personal catalogue data

**Goal:** move the remaining Anime functionality into the canonical KAIRO page experiences.

Deliverables:
- Home: combine Movies/TV discovery with Anime featured content and the Latest Episodes feed, including Sub/Dub controls.
- Browse: unify category, genre, season, year, format, status, source and sorting controls; integrate Anime seasonal discovery and schedule as Browse views.
- Search: merge TMDB Movies/TV results with AnimeSchedule Anime results, suggestions, filters, history and pagination.
- Details: build one media-details experience with type-specific Movie, TV and Anime sections; migrate Anime detail deep links.
- Library: unify Continue Watching, My List, History, Watched and Liked across Movies, TV and Anime.
- Preserve guest/account separation, profile scoping, current Anime localStorage keys and any verified remote sync. Do not erase or silently migrate user data.
- Retire the separate Anime public navigation and page routes after equivalent behaviour is available in KAIRO. Keep only the legacy Anime watch adapter until Phase 3 replaces it with the shared Player.

Exit checks:
- Every canonical discovery/detail route works inside the main KAIRO shell.
- Anime Browse, Search, Schedule, History, My List, Profile, Community and title links resolve inside KAIRO; only watch URLs retain the legacy player adapter until Phase 3.
- Library data survives the transition and account/profile boundaries remain valid.
- Home, Browse, Search and Details pass loading/empty/error/retry and direct-refresh checks.

## Phase 3 — Shared player, settings, hardening and release

**Implementation status:** all planned Phase 3 code paths are implemented on `phase-3/shared-player` and are presented in PR #160 for maintainer review. Final-head CI, keyboard/focus/screen-reader checks, responsive visual acceptance and release-environment verification remain separate gates; staging validation and deployment have not been run.

**Goal:** finish the shared platform experience and close regression/release risks.

**Shared player**
- [x] One shared Player shell and type-aware route dispatcher for Movie, TV and Anime.
- [x] Preserve Movie/TV CineSrc inside the shared shell, including strict origin/source message validation, resume/progress events, and TV episode hand-off without remounting its iframe.
- [x] Add Anime playback inside the KAIRO app using AnimeSchedule detail and episode APIs; preserve numeric Kitsu ID compatibility.
- [x] Preserve provider selection: ZokoAnime when a valid MAL ID exists; otherwise AnimeParadise when a provider media/episode mapping exists.
- [x] Add ZokoAnime Sub/HSub/Dub controls and validated parent-page message handling.
- [x] Apply ZokoAnime `time`, `resume`, `asi`, `autonext` and autoplay embed options. KAIRO, not the iframe, performs next-episode route navigation after a validated `complete` event or a validated `ended` event carrying `auto_next`.
- [x] Add AnimeParadise HLS.js playback where Media Source Extensions are available, native-HLS fallback, adaptive quality selection, retry/recovery states and progress events.
- [x] Normalize AnimeParadise `subData` into allowlisted HTTPS VTT tracks, route them through the same-origin proxy, and expose subtitle selection, language default, size and contrast background controls.
- [x] Resolve short-lived AnimeParadise stream tokens on demand and keep tokens behind the same-origin HLS proxy; send provider Referer on API resolution.
- [x] Preserve Anime history schema/key `kairo.anime.watch-history.v1`, add resume and previous/next episode navigation, honor the profile-level autoplay-on-open preference, and auto-advance when enabled and the provider reports completion.
- [x] Route Home, Anime Details and Library episode/resume links through `/watch/anime/:id/:episode`.
- [x] Retire the old public Anime watch-shell proxy. Legacy `/anime/watch/:id/:episode` and `/watch/:id/:episode` URLs resolve into the shared KAIRO player; the Anime Worker remains a separate internal Service Binding at `/api/anime/*`.
- [x] Add HLS.js 1.6.15 to the root app dependencies and lockfile.

**Settings and preferences**
- [x] Add a persistent settings centre for Appearance, Playback, Subtitles & Audio, Content, Accessibility, Account, Profiles, Data & Privacy and About.
- [x] Separate account-wide UI preferences from viewing-profile playback, subtitle and discovery preferences.
- [x] Persist signed-in settings through authenticated D1-backed GET/PATCH routes and cache locally by account/profile scope; guest preferences remain on the device.
- [x] Apply theme, accent, density, reduced motion, contrast and text-size preferences to the UI.
- [x] Apply Browse category and TMDB adult-content preferences to Movies/TV discovery and search. AnimeSchedule has no equivalent adult-content flag in the current integration; the setting does not modify AnimeSchedule catalogue responses.
- [x] Export preferences only and reset settings without touching watch history, library entries or existing Anime local-storage records.

**Account and verification**
- [x] Implement registration-triggered email verification using one-time hashed tokens, expiry, consumption and the existing verification-token table.
- [x] Add authenticated, rate-limited verification email resend and a dedicated verification status screen.
- [x] Keep account creation usable when email delivery is not configured; the UI explains that verification delivery is unavailable.
- [x] Surface email verification status in Account settings while retaining Google sign-in/linking and existing viewing-profile routes.

**Provider documentation reviewed**
- ZokoAnime embed docs: https://zokoanime.video/docs. This is the provider's published embed guide. It documents the MAL iframe route, Sub/HSub/Dub variants, resume/start-time options, intro/outro skip, and parent-page auto-next signalling. KAIRO validates the iframe origin and source before consuming its messages.
- AnimeParadise: no first-party public developer documentation was found for the current API. The KAIRO Worker adapter and the community-maintained anime-sdk reference were reviewed: https://anime-sdk.hexxt.dev/docs/providers/animeparadise/ (source: https://github.com/hexxt-git/anime-sdk). The community reference describes the Sub-only episode stream, short-lived IP-bound stream token, HLS master and VTT subtitle metadata. It is explicitly not treated as a first-party API guarantee.

**Operational configuration notes**
- Email verification uses the Resend email API. Configure Worker secrets `RESEND_API_KEY` and `AUTH_EMAIL_FROM`; set `APP_BASE_URL` to the public KAIRO origin so verification links return to the same deployment. If these bindings are absent, registration still succeeds and the app reports that email delivery is unavailable.
- The settings migration is `0019_user_settings.sql`; apply it to each target D1 environment as part of the separately approved deployment process.

**Remaining validation and release gates**
- [x] Final-head verification passed on commit `ac700182`: root TypeScript typecheck, complete test suite and production build (run `53179508576`); Anime Worker adapter tests, frontend build and vendored Miruro syntax check (run `53179508497`); YouTube gateway typecheck/build and local KAIRO/proxy smoke tests (run `53179508578`). All deploy jobs were skipped.
- [x] Add automated regression coverage for ZokoAnime URL/episode/auto-next contracts, AnimeParadise HLS and proxied VTT subtitle handling, numeric Kitsu compatibility, AnimeSchedule route IDs and legacy redirects. Live provider smoke tests remain a staging gate.
- [ ] Complete keyboard/focus/screen-reader and responsive visual acceptance for player, settings and account screens.
- [ ] Review migration `0019_user_settings.sql` against the target D1 environment and verify settings survive account/profile switching.
- [ ] Verify email delivery using configured `RESEND_API_KEY`, `AUTH_EMAIL_FROM` and `APP_BASE_URL`; these bindings are not verified here.
- [ ] Perform staging smoke tests after explicit staging approval. No Worker or D1 deployment has been performed by this change.
- [ ] Production deployment remains a separate explicit approval.

**Phase 3 release exit checks**
- The shared player handles each supported media type without cross-provider message or progress contamination.
- Account settings remain account-wide and viewing-profile settings remain profile-scoped.
- Existing movie/TV account records, Anime history, Anime My List and legacy links are preserved.
- Staging verification completed before release; production is never deployed without explicit approval.

## Canonical route contract

| Experience | Route |
|---|---|
| Home | `/` |
| Browse | `/browse` |
| Anime Schedule | `/schedule` |
| Search | `/search` |
| Movie / TV / Anime details | `/title/:mediaType/:externalId` (`mediaType` is `movie`, `tv` or `anime`) |
| Movie player | `/watch/movie/:externalId` |
| TV player | `/watch/tv/:externalId/season/:seasonNumber/episode/:episodeNumber` |
| Anime player (Phase 3 migration) | `/watch/anime/:id/:episode` |
| Library | `/library` |
| Settings | `/settings` |
| Account | `/profile` |
| Viewing Profiles | `/profiles` |
| Sign In | `/login` |
| Registration | `/register` |
| Email Verification | `/verify-email` |
| About | `/about` |
| Not Found | `*` |

The Anime Worker remains an internal service for `/api/anime/*`; public Anime URLs are compatibility routes or canonical type-specific detail/player routes, not a second application entry point.

## Current implementation record

### Phase 1 — in this change
- [x] Empty `re437` checkpoint exists before implementation.
- [x] Unified primary navigation and global Browse/Search/Library routes implemented.
- [x] Anime catalogue appears as a Browse genre/view using the AnimeSchedule Worker API.
- [x] Root `/anime` becomes a Browse alias.
- [x] Worker/asset routing preserves the Anime API and existing deep links.
- [x] Regression tests updated for the unified shell contract.
- [x] CI typecheck, tests and production build pass (workflow run 53151978809).

A Git commit records source changes only. It does not by itself prove that typecheck, tests, build, staging or deployment have succeeded.


## Phase 2 — complete (branch: `phase-2/content-consolidation`)

**Goal achieved:** discovery, details and personal catalogue data are presented through one KAIRO frontend. The Anime Worker and its provider/data boundaries remain independently deployed.

- [x] Responsive horizontal KAIRO navigation replaces the former platform switcher and left icon rail.
- [x] Home uses the cinematic featured-title hierarchy, Top Picks, Anime Latest Episodes with Sub/Dub and pagination, Popular Anime and Anime Continue Watching.
- [x] Browse combines Movies, TV and Anime. Anime filters include genre, studio, source, year, season, format, status, runtime, episode count and sort; seasonal deep links remain valid. Movies/TV have original-language filtering.
- [x] Search combines TMDB Movies/TV and AnimeSchedule Anime, global suggestions, URL-backed filters, local recent-search history, clear-history controls and provider-independent pagination.
- [x] One canonical type-aware details route `/title/:mediaType/:externalId` dispatches Movie, TV and Anime into their media-specific metadata sections under a consistent details presentation.
- [x] Anime details include AnimeSchedule metadata, the existing episode metadata adapter, episode pagination, related titles, and device-local My List and Like actions.
- [x] Library combines Movies, TV and Anime views for Continue Watching, My List, Watched, Liked and History. TV episode progress contributes to Continue Watching, Watch History and Watched; Anime history contributes to Continue Watching/Watched/History.
- [x] Movie/TV local and remote account storage continues to use the existing account/profile scope and verified API. Anime My List/history retain their existing device-local keys and formats; Anime Likes use a separate device-local key. No Anime data is silently moved into account storage.
- [x] Legacy Anime public navigation routes redirect to KAIRO's global Browse, Search, Schedule, Library, Profile or canonical details routes. Only the legacy watch adapter remains until Phase 3.
- [x] Loading, empty, error and retry states remain available for the new live provider surfaces.
- [x] Regression tests cover canonical routes, the unified details router, Anime API/legacy redirects, Search history/filtering and provider pagination, Anime Browse filters, and cross-media Library views including Anime Likes.
- [x] GitHub Actions typecheck, automated tests and production build pass on the Phase 2 branch.

**Deliberate Phase 3 boundary:** Anime playback continues through the existing Anime watch adapter until the shared Player migration. This is not a Phase 2 discovery/details/library blocker; Phase 3 owns the player replacement.

**Phase 2 CI verification:** passed GitHub Actions run `53169789305` (TypeScript typecheck, 264 automated tests across 32 test files, and production build). The Cloudflare deploy job was skipped; no deployment was performed.

