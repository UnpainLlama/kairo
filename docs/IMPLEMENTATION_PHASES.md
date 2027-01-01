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

**Goal:** finish the shared platform experience and close regression/release risks.

Deliverables:
- One Player page shell with media-specific playback adapters.
- Preserve CineSrc Movie/TV behaviour and the chosen Anime playback provider order, subtitle/audio/source controls and episode navigation.
- Playback progress/resume, completion, next episode and error recovery across supported media types.
- CloudStream-inspired Settings: Appearance, Playback, Subtitles & Audio, Content, Accessibility, Account, Profiles, Data & Privacy and About.
- Complete Account, Viewing Profiles, Sign In, Registration and Email Verification flows.
- Retire obsolete Anime-only shell/page placeholders and obsolete route aliases only after tested redirects are in place.
- Responsive, keyboard, focus, screen-reader, visual and performance verification.
- Run tests, typecheck, production build, staging smoke tests and route/deep-link regression checks before any production release.

Exit checks:
- Shared player handles each supported media type without provider cross-contamination.
- Settings persist according to account-wide or viewing-profile scope.
- No data loss or broken legacy links.
- Staging verification complete; production deployment requires separate explicit approval.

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

