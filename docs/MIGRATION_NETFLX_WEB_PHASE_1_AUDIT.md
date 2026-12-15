# Phase 1 — Netflx Web to Kairo migration audit

**Audit date:** 2026-12-15  
**Reference source:** UnpainLlama/netflx-web, main at 676e5ddd15d68fe6b83c2f9cc2494c6ece8b2258  
**Destination baseline:** UnpainLlama/kairo, main at 51c58571b6294a842721859143fb4ea9173b2f04  
**Audit branch:** phase-1/netflx-web-baseline-audit  
**Scope:** Read-only static inspection of both GitHub repositories, Kairo branch refs, PR metadata, and changed-file summaries. No application code, migration, deployment, or environment setting was changed.

## 1. Executive conclusion

This is a selective feature migration, not a wholesale application migration.

Kairo main currently contains a working Movies-only experience, Kairo account/session infrastructure, and an independent Anime application and Worker. It does **not** currently contain the TV catalogue, TV routes, episode playback/progress, or TV library code described by the later candidate branches.

The Netflx Web reference contains useful product behavior for:
- multiple household viewing profiles, profile icons and profile PINs;
- per-profile My List;
- a YouTube trailer preview in title details;
- Movies and TV browsing surfaces.

The reference repository is built on a different stack and its profile PIN implementation is not safe to copy. Kairo already has its own catalogue, playback, account, persistence, and deployment architecture. Keep those boundaries and port only the missing product behavior.

### Scope clarification — Netflix Web parity applies to the entire Movies experience

The target is not to preserve Kairo's current Movies pages, in-section navigation or route taxonomy. Those are explicitly in scope for redesign. The implementation should reproduce the useful Netflix Web Movies product structure and user flows while retaining Kairo's own platform shell, grayscale/Noir visual identity, React/Vite/React Router + Hono Worker + D1 architecture, CineSrc playback boundary, account system and separate Anime application.

This means:
- Rework the Movies home, Movies catalogue, TV Shows catalogue, New & Popular and My List pages to match the source information architecture and interaction patterns.
- Replace the current Movies-only rail destinations and labels with the source's Movies-section destinations: Home, TV Shows, Movies, New & Popular and My List. Keep Kairo's outer platform rail/topbar/mobile shell and the existing Movies/Anime section switcher itself unchanged.
- Adopt the source route names as the canonical Movies-section paths where they fit Kairo: `/`, `/tv-shows`, `/movies`, `/new-and-popular`, `/my-list`, `/profiles`, `/profiles/add`, `/profiles/:profileId`, `/account`, `/account/reset-pin/:profileId`, `/account/users/:userId` and `/help-center`.
- Use the source's show-detail modal pattern for card selection, adapted to Kairo components and URL/history state. Keep direct URLs for individual show, season, episode and playback pages where required by the Kairo product brief; these are deep-link routes, not competing top-level navigation destinations.
- Move the current `/movies/library` destination to canonical `/my-list`. Provide a temporary redirect or alias during rollout so existing bookmarks and links do not break.
- Keep Kairo branding and grayscale/Noir styling. Do not import Netflix logos, red styling, Next.js components or the source's navigation implementation.

The existing Kairo Movies routes/pages are a starting codebase to reuse selectively, not a design or route contract that must remain unchanged. Phase 2 protects the *platform shell*; it does not freeze the Movies product surface.

The best existing implementation candidate for the Movies/TV work is feature/phase-6-unified-media-library: its commit history contains the Phase 2 catalogue, Phase 3 seasons/episodes, Phase 4 episode playback/progress, Phase 5 TV My List, and Phase 6 combined library work. It is still not part of the current main ancestry and must be reviewed file-by-file before reintroduction.

**Phase 1 status:** Static audit and implementation map complete. Product/security decisions and implementation approval remain pending. No code implementation is authorised by this document.

## 2. Repository baselines and branch reconciliation

### Kairo main

- Default branch: main.
- Audited commit: 51c58571b6294a842721859143fb4ea9173b2f04.
- Main currently imports Movies pages only: MoviesHomePage, MoviesBrowsePage, MoviesSearchPage, MoviesLibraryPage, MoviesDetailPage and MoviesWatchPage.
- Current routes include the Movies home, browse, search, library, details and movie-watch pages. There are no TV detail, season, episode or TV-watch route imports in main.
- The current Worker registers the Kairo account and YouTube APIs and exposes /api/v1/movies/* plus account-scoped movie library/progress endpoints. The main tree has worker/movies/* but no worker/media/* provider module.
- Current D1 migration files include 0012_movies_catalogue.sql, 0013_unified_media_sync.sql and 0014_movie_watch_progress.sql. The TV episode progress and TV show library migrations are not on main.
- The Movie UI is implemented in src/pages/*, src/components/MovieCard.tsx, src/components/TitleDetail.tsx and src/lib/movies.ts.
- The Movie catalogue uses the server-side worker/movies/providers/tmdb.ts adapter. The Movie player uses CineSrc through the existing Movie playback component.
- The My List state and Movie progress are account-scoped for signed-in users and use browser persistence for guests.

### Important merged-PR versus current-main discrepancy

GitHub currently reports PRs #140–#146 as closed and merged with base main. However, their merge commits are absent from the current main ancestry:
- PR #140 merge commit 8c82fd7a0aba9087dc26184f5d4546e112c1c7d0 compares as one commit ahead of current main.
- PR #146 merge commit a018a6b047799d69aae71f8b505673c2bec76f6a compares as nine commits ahead of current main.
- Current main remains at 51c5857, the Movies-stability checkpoint associated with PR #139.

The audit therefore treats the current main ref and its tree as the active release baseline, not the historical merged state shown in PR metadata. The GitHub API view does not establish why those merge commits are no longer in main ancestry. Do not assume the TV changes are currently released merely because the old PR records say merged.

### Existing candidate branches

| Branch | Commits ahead of current main | Candidate scope / audit treatment |
|---|---:|---|
| feature/phase-2-unified-movies-tv-catalogue | 29 | Unified catalogue and title-level TV discovery. Review as the Phase 3 candidate. |
| feature/phase-3-tv-seasons-episodes | 19 | TV details, seasons and episodes. Review as the Phase 4 candidate. |
| feature/phase-4-tv-playback-progress | 45 | CineSrc episode playback and episode progress. Review as the Phase 5/6 candidate. |
| feature/phase-5-tv-my-list | 10 | TV show list persistence and UI. Review as the Phase 7 candidate input. |
| feature/phase-6-unified-media-library | 14 | Cumulative Phase 2–6 implementation plus combined Movies/TV library. Preferred review head for recovery, not an automatic merge target. |
| phase-1/netflx-web-audit | 13 | Contains the audit docs, TV work and unrelated platform-shell changes. Do not merge wholesale. |

These named phase branches are not a clean, linear sequence when compared pairwise; several have diverged histories. The Phase 6 candidate's commit history itself is cumulative and includes the Phase 2, 3, 4, 5 and 6 work, but individual files still need comparison with main and review. The separate phase-1/netflx-web-audit branch adds further platform changes on top of that work.

### Shell changes present on the existing audit branch

The phase-1/netflx-web-audit branch is not documentation-only. Relative to current main it also:
- changes src/App.tsx and src/main.tsx;
- adds KairoCenterPage, PlatformSettingsPage and src/platform.css;
- adds Kairo Center and YouTube options and changes the root route;
- changes apps/anime/src/App.tsx.

That branch changes the platform surface beyond the Movies/Anime boundary specified for this migration. Its existing audit document also describes TV capabilities found on that branch as though they were already present in the audited main baseline. This new document corrects that baseline error. Do not use the existing audit branch as the implementation base.

## 3. Platform architecture to preserve

| Area | Current Kairo implementation | Rule for this migration |
|---|---|---|
| Root shell and routes | React 19, Vite, React Router in src/App.tsx | Preserve the existing application and route ownership. |
| Platform shell and section switcher | Kairo navigation rail, top bar, mobile nav and Movies/Anime switcher in src/App.tsx and src/styles-menu.css | Preserve the shell layout and existing Movies/Anime switcher exactly. The Movies-section destinations, labels, pages and route paths are in scope to change to Netflix Web parity. |
| Anime | Separate app under apps/anime/ with its own src, Worker and wrangler configuration; root Worker has an ANIME_SERVICE binding | Keep Anime in its separate application and Worker. Do not move Anime data or routes into the Movies domain. |
| Movies styling | src/styles-netflix.css, selectors scoped under .nf | Keep Movies styles scoped to .nf. Do not add global selectors or alter Anime styles. |
| API | Hono routes in the root Cloudflare Worker | Add Movie/TV endpoints to Kairo's existing Worker boundary. |
| Database | Cloudflare D1 with versioned SQL migrations | Use additive Kairo migrations; do not bring over Prisma or MySQL. |
| Authentication | Kairo account/session implementation in worker/auth and src/lib/AccountProvider.tsx | Keep account authentication separate from any later viewing-profile selection. |
| Catalogue | Server-side TMDB provider adapter in worker/movies | Preserve server-side credentials, caching, validation, provider errors and licence/terms gates. |
| Movie playback | CineSrc is the existing Movie playback provider | Keep Movie playback working. Do not add alternate players or stream extraction. |
| Deployment | Cloudflare Workers, D1 and Wrangler environments | Preserve Kairo's staging/production and readiness conventions. |

The current Movies stylesheet is already scoped under .nf. One visual exception is present: .nf-card-progress i uses the red value #e50914. The later grayscale refinement should change this Movies-specific progress fill to a neutral grayscale value without broad stylesheet changes.

## 4. Netflx Web source audit

The source is the public UnpainLlama/netflx-web repository, a Next.js/T3 Netflix-clone project, not an architecture to transplant.

| Concern | Netflx Web source | Kairo direction |
|---|---|---|
| Frontend | Next.js 13 App Router, React 18 | Keep Kairo React/Vite/React Router. |
| Backend | tRPC and Next.js API routes | Use Kairo Hono Worker endpoints. |
| Database | Prisma schema and MySQL-oriented deployment | Use Kairo D1 migrations and SQL. |
| Authentication | NextAuth | Keep Kairo authentication and sessions. |
| Client state | Zustand and React Query | Use Kairo's existing hooks, URL state and storage helpers. |
| TMDB access | Source fetchers call TMDB from the app and use the source environment configuration | Keep TMDB access server-side behind Kairo's Worker and TMDB_ACCESS_TOKEN secret. |
| My List | Profile-linked MyShow records | Implement Kairo-native profile-scoped library records only in the profile phase. |
| Trailer | ShowModal appends TMDB videos and embeds a YouTube Trailer with ReactPlayer | Treat trailer preview as a separate optional detail-page feature. |
| Actual title playback | No equivalent movie/episode streaming implementation was found; ReactPlayer is used for YouTube trailer preview | Retain Kairo CineSrc for actual Movie and TV playback. |
| Subscriptions | Stripe plans, billing and webhook routes | Excluded unless separately approved. |

### Netflix Web route and page target

The source's `siteConfig.mainNav` defines the Movies product navigation as Home, TV Shows, Movies, New & Popular and My List. The authenticated profile dropdown includes Manage Profiles, Exit Profile, Account and Help Center. Its route/page inventory is:

| Netflix Web path | Kairo canonical target | Kairo treatment |
|---|---|---|
| `/` | `/` | Movies home remains the Kairo default entry when Movies is selected; redesign its content and interactions to match the source home experience. |
| `/tv-shows` | `/tv-shows` | Dedicated TV Shows browse page with genre/category rails. |
| `/movies` | `/movies` | Dedicated Movies browse page with genre/category rails. It must no longer redirect to `/`. |
| `/new-and-popular` | `/new-and-popular` | Combined new and popular Movies/TV rows. |
| `/my-list` | `/my-list` | Unified saved Movies and TV library; signed-in/profile-gated behavior follows the approved Kairo account/profile design. |
| `/profiles` | `/profiles` | Household viewing-profile selection/management entry. |
| `/profiles/add` | `/profiles/add` | Add a viewing profile. |
| `/profiles/:profileId` | `/profiles/:profileId` | Edit a viewing profile. |
| `/account` | `/account` | Kairo account management, distinct from the active viewing profile. |
| `/account/reset-pin/:profileId` | `/account/reset-pin/:profileId` | Secure profile PIN reset flow, subject to Phase 8 security design. |
| `/account/users/:userId` | `/account/users/:userId` | Include only if the Kairo account/product permissions require this source account-management surface. |
| `/help-center` | `/help-center` | Kairo-native help page or redirect to the existing Kairo help/about information. |

The source opens title details in a modal rather than defining a separate top-level details destination. Kairo should adopt that interaction for normal catalogue-card selection. Keep direct show/season/episode/playback URLs as deep links because the Kairo brief explicitly requires individual TV URLs and episode playback navigation. Keep existing deep links working during route transition; in particular, redirect `/movies/library` to `/my-list` and retain current Movie/TV detail and watch URLs as compatibility/deep-link routes.

Stripe plans and billing routes are excluded. The source's account/profile paths are reference behavior; every endpoint and profile action must be implemented through Kairo auth, Worker and D1 ownership rules.

### Source feature inventory and Kairo gap

| Source surface / behavior | Current Kairo main | Finding |
|---|---|---|
| Home hero and content rails | Movie billboard and Movie rails | Data and basic rails exist; redesign the page structure, category ordering, card/modal interactions and content density to the Netflix Web home pattern. |
| Movies browse and search | Movie discovery, genres, filters, pagination and search | Provider/search foundations exist; build the dedicated Netflix Web-style `/movies` page and integrate search into the new Movies navigation/header experience. |
| TV shows browse/search | No TV catalogue in main | Missing from main; implement a dedicated Netflix Web-style `/tv-shows` page using the recovered TV catalogue. |
| TV show details | No TV route in main | Missing from main; candidate implementation exists. |
| Seasons and episodes | No season/episode route or TV metadata adapter in main | Missing from main; candidate implementation exists. |
| Movie title details | Movie detail page and URL-addressable title modal | Rework normal card selection to match the Netflix Web modal flow; preserve direct URL/deep-link support through Kairo routing. |
| Movie playback | CineSrc Movie player | Existing Kairo capability; preserve. |
| TV episode playback | No TV player route in main | Missing from main; candidate implementation uses CineSrc. |
| Movie watch progress | Browser/account progress implementation and migration 0014 | Existing Kairo capability; preserve. |
| TV episode progress | No TV progress module or migration in main | Missing from main; candidate implementation exists. |
| Movie library / My List | Existing account-scoped library and UI | Preserve the data/store capability but redesign the page and move the canonical destination to `/my-list`; old `/movies/library` becomes a compatibility redirect. |
| TV show My List | No TV library endpoint or table in main | Missing from main; candidate implementation exists. |
| Combined Movies/TV library | No TV items to combine in main | Missing from main; candidate implementation exists. |
| Multiple household viewing profiles | No separate viewing-profile model or selector in main | Genuine source-only product gap. |
| Profile icons and profile PINs | No viewing-profile workflow in main | Genuine source-only product gap; design securely in Kairo. |
| YouTube trailer preview | No trailer-preview feature in current Movie details | Genuine source-only product gap; optional product scope. |
| Stripe subscription plans | No approved Kairo streaming subscription scope | Explicitly excluded. |

### Source profile security warning

The source profile feature is useful as a product reference, but its implementation must not be copied:
- The Prisma Profile model stores pin as an optional integer.
- The profile UI fetches the PIN with profile data, and the PIN form compares it in the browser.
- The profile router's getOne, updatePin, update and delete operations address profiles by ID without consistently constraining the profile to the authenticated user's userId.
- A protected/authenticated procedure alone is not an ownership check.

Kairo's future profile implementation must keep PIN verifiers server-side and securely hashed, verify profile ownership for every read/write, rate-limit PIN attempts, avoid returning PIN hashes/verifiers to the browser, and make profile switching a separate authorization context. Use Kairo session identity and D1; do not reuse the source PIN behavior.

## 5. Existing Kairo Movies baseline and data boundaries

Current main includes:
- Movie discovery/search and metadata through worker/movies/providers/tmdb.ts and worker/movies/service.ts;
- Movie persistence and identity through worker/movies/repository.ts;
- Movie client contracts in src/lib/movies.ts;
- Movie home, browse, search, detail, playback and library pages;
- movie library refs in migration 0013 and Movie watch progress in migration 0014;
- account identity/session infrastructure in worker/auth and the account provider in the React app.

The existing domain separation is important. The new unified TV implementation should introduce a media-aware identity such as media type + provider + external ID. A TMDB Movie ID and TV ID may be the same number and must remain distinct. Do not force TV records into movie-only primary keys, Movie API types, or Movie progress tables.

The candidate Phase 6 branch adds:
- worker/media/types.ts, worker/media/providers/tmdb.ts and worker/media/service.ts for shared Movie/TV provider contracts and cached metadata;
- migrations/0015_tv_episode_watch_progress.sql and 0016_tv_show_library.sql;
- a separate user_tv_episode_watch_progress table keyed by user, provider, show, season and episode;
- a separate user_tv_show_library_refs table keyed by user, provider and TV show ID;
- TV local storage and account-sync modules separate from Movie storage;
- a mixed Movies/TV library view while retaining Movie and TV-specific actions.

These candidate migration files are not present on main. Before any migration is applied, inspect the target D1 migration history in each environment. The current repository also has two migration filenames with the numeric prefix 0012 (0012_movies_catalogue.sql and 0012_youtube_recommendations.sql); preserve already-applied filenames and verify Wrangler's recorded migration state rather than renumbering migrations.

## 6. Recommended phase dependency order and implementation map

### Phase 1 — Audit and baseline
**Complete in this branch.** Record current main, source repository, branch state, source-only gaps and the implementation map. No product code or database changes.

### Phase 2 — Protect the Kairo shell
Freeze the root shell layout, rail/topbar/mobile shell structure, existing Movies/Anime section switcher, Anime application/Worker boundary and .nf stylesheet ownership. Add regression checks before merging feature code. Use current main as the boundary baseline. The Movies-specific nav destinations, page layouts, catalogue screens, modal interactions and canonical paths are intentionally allowed to change to Netflix Web parity; only the outer Kairo shell and the Movies/Anime switcher behavior are protected. Do not take the broader shell changes from phase-1/netflx-web-audit.

### Phase 3 — Unified Movies and TV catalogue
**Candidate:** feature/phase-2-unified-movies-tv-catalogue and the cumulative feature/phase-6-unified-media-library branch.

Review and reconcile:
- src/lib/media.ts and worker/media/types.ts;
- worker/media/providers/tmdb.ts and worker/media/service.ts;
- worker/index.ts media discovery, search, genre and detail routes;
- src/components/MediaCard.tsx and MediaTypeFilter.tsx;
- src/pages/MoviesHomePage.tsx, MoviesBrowsePage.tsx and MoviesSearchPage.tsx;
- src/styles-netflix.css and provider/service tests.

Keep existing /api/v1/movies/* endpoints compatible while introducing media-aware Movie/TV discovery and search. Confirm media-type-specific TMDB identities, genre mapping, filters, pagination, future-date rules, New TV Shows, provider caching, server-only credentials, terms gates and error states. The candidate branch also adds a TV detail route; keep it within the existing Movies workspace, not a new top-level section.

### Phase 4 — TV shows, seasons and episodes
**Candidate:** feature/phase-3-tv-seasons-episodes, with the cumulative Phase 6 branch as a comparison source.

Review:
- src/pages/MoviesTvDetailPage.tsx;
- src/pages/MoviesTvSeasonPage.tsx;
- src/pages/MoviesTvEpisodePage.tsx;
- the nested TV route additions in src/App.tsx;
- the season/episode contracts and endpoints in worker/media/* and worker/index.ts;
- tests for season ordering, specials, episode metadata and invalid route parameters.

Preserve direct links and the current Movies/Anime navigation. The show, season and episode pages remain inside the Movies domain.

### Phase 5 — TV playback
**Candidate:** feature/phase-4-tv-playback-progress.

Review:
- src/components/CineSrcEmbedPlayer.tsx;
- src/components/MovieEmbedPlayer.tsx;
- src/pages/MoviesTvWatchPage.tsx;
- src/lib/moviePlayback.ts and its tests;
- CineSrc URL construction and player message validation.

Use CineSrc only for TV episode playback, with the TMDB show ID, season and episode identifiers. The candidate refactors the existing Movie player to share the CineSrc iframe wrapper; review that refactor against current Movie playback behavior before adopting it. Accept player messages only from the exact CineSrc origin and the active iframe. Keep playback-unavailable states explicit. Do not add another provider or stream resolver.

### Phase 6 — Episode progress and Continue Watching
**Candidate:** feature/phase-4-tv-playback-progress and cumulative feature/phase-6-unified-media-library.

Review:
- migrations/0015_tv_episode_watch_progress.sql;
- src/lib/tvEpisodeProgress.ts and tests;
- src/components/TvEpisodeProgressRail.tsx;
- src/pages/MoviesTvWatchPage.tsx and src/pages/MoviesHomePage.tsx;
- TV progress read/write routes in worker/index.ts.

Retain guest browser storage and signed-in D1 synchronization. Progress identity must include show, season and episode. Preserve timestamp ordering so delayed events cannot overwrite newer progress. Keep TV episode progress separate from Movie progress. Validate pagehide/ended saves, resume positions, completion rules and Continue Watching dismissal behavior.

### Phase 7 — TV My List and unified library
**Candidates:** feature/phase-5-tv-my-list and feature/phase-6-unified-media-library.

Review:
- migrations/0016_tv_show_library.sql;
- src/lib/tvShowLibraryStorage.ts and tests;
- src/lib/useTvMyList.tsx;
- src/pages/MoviesLibraryPage.tsx;
- src/components/MediaCard.tsx;
- TV library endpoints in worker/index.ts;
- the mixed-media identity/order helpers and tests.

Keep TV library rows separate from Movie library rows, but render both in the Netflix Web-style unified `/my-list` page. Retain All, Continue Watching, My List, Watched and Liked filters and keep playback progress independent from library membership. Preserve guest/account isolation and account authorization. Redirect the previous `/movies/library` path during migration.

### Phase 8 — Multiple viewing profiles
**Source reference:** Netflx Web profile management, profile icons and per-profile lists. No Kairo implementation candidate was found.

Design a Kairo-native D1 and Worker model after Phases 6–7 have been reconciled. Keep account authentication separate from viewing-profile selection. Scope My List, Favorites, watch history and Movie/TV progress by viewing profile. Migrate existing account-level state into a default profile without data loss. Verify ownership on every endpoint. Hash profile PINs with a suitable password-hashing/KDF implementation, add attempt rate limits and recovery rules, and never expose PIN verifiers to the client. Treat the exact migration number as pending a review of the deployed D1 migration state.

### Phase 9 — Trailer previews and visual refinement
**Source reference:** src/components/show-modal.tsx in Netflx Web, which requests TMDB video metadata and selects a YouTube Trailer.

Extend Kairo's server-side TMDB media adapter to return validated trailer metadata for Movie and TV details. Add a distinct trailer-preview action in title details; keep it visually and behaviorally separate from CineSrc actual-title playback. Handle no-trailer and unavailable-video states. Refine responsive card/modal interactions, focus behavior, keyboard access and reduced-motion behavior. Change the red .nf progress fill to grayscale. Do not add Stripe.

### Phase 10 — Integration testing and staged release
Run typecheck, unit tests and production builds on the reconciled branch. Test Movies/TV discovery, search, filters, direct links, seasons, episodes, CineSrc playback, next-episode transitions, guest/account progress sync, Continue Watching, library filters, viewing-profile isolation, PIN authorization, migration behavior and trailer-unavailable states. Regress the current root shell, Movies/Anime switcher and separate Anime application/Worker. Apply migrations only to staging after reviewing D1 state; verify Worker readiness, manual playback and account-sync smoke tests, and record rollback steps before production.

## 7. File and migration touch map

| Phase | Principal Kairo files / areas expected to change |
|---|---|
| 2 | src/App.tsx, src/styles.css, src/styles-menu.css, src/styles-netflix.css, Movies-specific nav configuration/components, apps/anime/ boundary and Worker service-binding configuration; add shell/switcher regression tests where practical. Movies page/routes/nav content may change, but outer shell geometry and switcher behavior stay fixed. |
| 3 | src/lib/media.ts; src/components/MediaCard.tsx and MediaTypeFilter.tsx; MoviesHomePage, MoviesBrowsePage, MoviesSearchPage; worker/media/types.ts, providers/tmdb.ts, service.ts, worker/index.ts; provider/service tests; scoped styles. |
| 4 | MoviesTvDetailPage, MoviesTvSeasonPage, MoviesTvEpisodePage; src/App.tsx nested TV routes; worker/media types/provider/service and worker/index.ts season/episode endpoints; route/provider tests. |
| 5 | CineSrcEmbedPlayer.tsx, MovieEmbedPlayer.tsx, MoviesTvWatchPage.tsx, moviePlayback helpers/tests; playback route integration. |
| 6 | migrations/0015_tv_episode_watch_progress.sql; tvEpisodeProgress.ts and tests; TvEpisodeProgressRail.tsx; MoviesTvWatchPage.tsx, MoviesHomePage.tsx and TV progress Worker endpoints. |
| 7 | migrations/0016_tv_show_library.sql; tvShowLibraryStorage.ts and tests; useTvMyList.tsx; MediaCard.tsx; MoviesLibraryPage.tsx; TV library Worker endpoints and architecture docs. |
| 8 | New additive D1 viewing-profile migration; new profile storage/context and selector/settings UI; Worker profile CRUD/PIN endpoints; account-level library/history/progress queries and migration/backfill tests. Exact paths depend on approved design. |
| 9 | worker/media TMDB video mapping/service/tests; title-detail trailer action/player component; src/styles-netflix.css; accessibility and responsive tests. |
| 10 | Tests, CI/workflow configuration only where gaps are found; Wrangler/D1 staging verification and deployment/rollback documentation. |

The Phase 3–7 path list is a review map, not an instruction to replace current files wholesale. Reuse the existing Kairo implementation, retain backward compatibility, and port the smallest necessary change.

## 8. Verification limits and Phase 1 exit criteria

Completed:
- Confirmed both repository identities, default branches and audited commit refs.
- Inspected Kairo main routes, Worker routes, TMDB Movie adapter, Movie contracts, styling and current migrations.
- Inspected the Netflx Web source app layout, profile router/schema, My List router and trailer logic.
- Enumerated the five named feature branches and compared their changes to main.
- Checked the historical PR metadata and compared representative merge commits against current main.
- Identified the cumulative Phase 6 candidate and the unrelated platform-shell work on the existing audit branch.

Not performed:
- No local clone, dependency installation, typecheck, unit tests or production build.
- No browser, responsive, keyboard or accessibility testing.
- No playback session or live TMDB/CineSrc request.
- No remote D1 migration-history inspection or migration execution.
- No Worker deployment, secret inspection or environment change.
- GitHub combined commit status returned no status entries for the audited main commit or the inspected Phase 6 head; no pull-request-event workflow runs were returned for that Phase 6 head. This does not establish that tests fail; it means a green run was not independently verified in this audit.

**Exit decision:** Static audit and dependency/file map are complete. Phase 2 may begin after review of this baseline. The Phase 2–6 candidate code should be recovered from the existing branches through file-by-file review and tested against current main; it is not currently part of the active main baseline. The entire Movies product surface—pages, in-section navigation and canonical route paths—is in scope for Netflix Web parity. The outer Kairo shell and existing Movies/Anime switcher are not. Phase 8 PIN/profile security and the optional Phase 9 trailer scope remain design decisions.
