# Phase 1 — Netflix Web to Kairo migration audit

**Audit date:** 2026-12-15  
**Source:** `UnpainLlama/netflx-web` (`main`)  
**Destination:** `UnpainLlama/kairo` (`main` baseline)  
**Audit branch:** `phase-1/netflx-web-audit`  
**Scope:** Static repository and source-code audit only. No application code, database schema, route, deployment configuration, or environment setting was changed in this phase.

## Executive finding

Kairo already has a more complete Movies and TV implementation than the Netflix Web source in several important areas. In particular, Kairo already has:

- A server-side TMDB catalogue and metadata adapter.
- Movie and TV discovery, search, details, genres, seasons, and episodes.
- Existing grayscale/Noir Movies UI.
- Separate Movie and TV details, season, episode, and playback routes.
- CineSrc as the sole Movie and TV playback provider.
- Movie-level and episode-level watch progress, with account synchronization for signed-in users.
- Continue Watching UI and a combined Movies/TV library.

Therefore, this should **not** be treated as a wholesale application migration. The source repository is best used as a reference for selected UI and product details. Most of its framework, authentication, persistence, catalogue, and playback code should not be transplanted.

The clearest source-only capabilities not currently represented in Kairo are Netflix Web's **multiple household profiles** (profile icons, PINs, per-profile lists and profile switching) and its **YouTube trailer preview** inside the title modal. Both require an explicit product decision before implementation; neither should be introduced by copying the source architecture.

## 1. Platform and architecture comparison

| Concern | Netflix Web source | Kairo destination | Migration decision |
|---|---|---|---|
| Frontend | Next.js 13 App Router | React 19, Vite, React Router 7 | Port behavior/components selectively; do not migrate frameworks |
| Backend | tRPC / Next API routes | Cloudflare Worker with Hono API | Use Kairo Worker endpoints and contracts |
| Database | Prisma with MySQL | Cloudflare D1 with versioned SQL migrations | Do not bring over Prisma or MySQL |
| Authentication | NextAuth, Google provider | Kairo account/session system in root Worker | Keep Kairo identity and sessions |
| Client state | Zustand, React Query | React state/hooks, URL state and existing account/library hooks | Adapt to existing Kairo state patterns |
| Catalogue | Direct TMDB REST calls from app code | Server-side TMDB adapters behind Worker services | Keep Kairo provider boundary |
| TMDB credential | `NEXT_PUBLIC_TMDB_API_KEY` | `TMDB_ACCESS_TOKEN` Worker secret | Never copy the public client-key pattern |
| Images | TMDB image CDN; Cloudinary allowlisted | TMDB image URLs in normalized media records | Keep current TMDB image source and Kairo URL validation |
| Movie/TV playback | YouTube trailer only in `ShowModal` | CineSrc movie and episode embeds | Keep CineSrc; trailer preview is a separate optional feature |
| Watch progress | Not implemented in source | Movie and TV episode progress already implemented | No progress-system transplant |
| Deployment | Vercel-oriented Next.js app | Cloudflare Workers, D1 and service bindings | Preserve Kairo deployment model |

Kairo's existing application boundary is documented in `docs/ARCHITECTURE.md` and `docs/MOVIES_ARCHITECTURE.md`. The root owns Movies, account services and the platform shell; Anime remains a separate app/Worker exposed through the `ANIME_SERVICE` binding.

## 2. Route ownership and compatibility map

Kairo's routes are authoritative. Do not reproduce the source app's route tree over Kairo's existing routes.

| Netflix Web source route / surface | Kairo equivalent | Decision |
|---|---|---|
| `/` (source streaming home) | `/movies` | Put streaming home content at Kairo's existing Movies entry point; Kairo `/` remains Kairo Center |
| `/movies` (source movie catalogue) | `/movies?type=movie` / existing `/movies` media filter | Retain Kairo's unified Movies/TV workspace |
| `/tv-shows` | `/movies?type=tv` | Use Kairo's existing media-type filter; do not create a competing route |
| `/new-and-popular` | Existing home rails and `/movies/browse/:category` | Reuse trending/popular collections; no new route required by default |
| `/my-list` | `/movies/library` | Keep Kairo's unified Movies and TV library path |
| Title details modal | `TitleDetail` + `TitleModal` URL query state | Keep Kairo's URL-addressable modal and full-page details |
| Movie details | `/movies/:externalId` | Keep |
| Movie playback | `/movies/:externalId/watch` | Keep |
| TV series details | `/movies/tv/:externalId` | Keep |
| TV season details | `/movies/tv/:externalId/season/:seasonNumber` | Keep |
| TV episode details | `/movies/tv/:externalId/season/:seasonNumber/episode/:episodeNumber` | Keep |
| TV episode playback | Existing TV episode `/watch` route | Keep |
| `/login` | Kairo `/login` | Keep Kairo authentication implementation |
| `/login/plans` | No equivalent streaming plan route confirmed | Do not port Stripe plans without a separate product decision |
| `/profiles`, `/profiles/add` | No equivalent multi-profile streaming flow confirmed | Candidate gap; see Section 7 |
| `/account`, `/help-center` | Kairo `/profile`, `/settings`, `/about` and existing account surfaces | Keep Kairo account and help/platform information architecture |

The section switcher in `src/App.tsx`, its styles in `src/styles-menu.css`, and the existing Anime route/Worker boundary are protected. Phase 1 found no reason to replace them.

## 3. File-by-file migration map

### Catalogue, metadata and TMDB

| Netflix Web source file | Kairo equivalent | Finding / action |
|---|---|---|
| `src/lib/fetchers.ts` | `worker/media/providers/tmdb.ts`, `worker/movies/providers/tmdb.ts`, `worker/media/service.ts`, `worker/movies/service.ts`, `worker/index.ts` | Kairo already has server-side provider adapters, cache/service layers and API routes. Do not copy direct client fetchers. |
| `src/env.mjs`, `.env.example` | `worker/index.ts` bindings and `wrangler.jsonc` environment configuration | Keep Kairo's Worker secret and enablement/terms gates. Do not add `NEXT_PUBLIC_TMDB_API_KEY`. |
| `src/types/index.ts` | `src/lib/media.ts`, `src/lib/movies.ts`, `worker/media/types.ts`, `worker/movies/types.ts` | Kairo already has normalized Movie/TV contracts. Map any genuinely missing fields instead of importing source types. |

Kairo's shared media contract supports `movie` and `tv`, and its API exposes discovery, search, genres, TV details, season details and episode details. It already handles the metadata requirements that the source fetcher covers, with server-side caching and provider failure handling.

### Browse and catalogue UI

| Netflix Web source file | Kairo equivalent | Finding / action |
|---|---|---|
| `src/components/hero.tsx` | `Billboard` in `src/pages/MoviesHomePage.tsx` | Hero/billboard already exists. Compare behavior only for any specific missing detail. |
| `src/components/shows-carousel.tsx` | `MediaRail` in `src/components/MediaCard.tsx`; `MovieRail` in `src/components/MovieCard.tsx` | Kairo already has responsive media rails and poster/landscape cards. |
| `src/components/shows-grid.tsx` | `MediaGrid` and `MovieGrid` | Existing grid components cover the source pattern. |
| `src/app/(shows)/page.tsx` | `src/pages/MoviesHomePage.tsx` at `/movies` | Kairo home already has Top 10, Popular, Trending, Top Rated, New TV Shows, current releases/airing, Coming Soon and genre rails. |
| `src/app/(shows)/movies/page.tsx` | `src/pages/MoviesBrowsePage.tsx` and home media filter | Use Kairo's type filter and browse categories. |
| `src/app/(shows)/tv-shows/page.tsx` | `src/pages/MoviesHomePage.tsx?type=tv` and TV browse routes | Already covered by the unified TV filter/workspace. |
| `src/app/(shows)/new-and-popular/page.tsx` | Existing home rails and browse categories | Source route is not a reason to add a conflicting Kairo path. |
| `src/components/layouts/site-header.tsx`, `main-nav.tsx` | `src/App.tsx`, `src/components/SearchBar.tsx`, `src/styles-menu.css` | Do not import source navigation. Preserve Kairo's top bar, rail, switcher and mobile navigation. |

### Details and TV series

| Netflix Web source file | Kairo equivalent | Finding / action |
|---|---|---|
| `src/components/show-modal.tsx` | `src/components/TitleDetail.tsx`, `src/pages/MoviesTvDetailPage.tsx` | Kairo already has movie details in a URL-addressable modal/full page and a dedicated TV details page. |
| `src/components/show-modal.tsx` trailer request | No current equivalent found in Kairo media detail contract | Optional gap: source loads TMDB `videos` and selects a YouTube trailer. Do not confuse this with actual content playback. |
| TV detail/genre metadata in source | `src/pages/MoviesTvDetailPage.tsx` | Kairo already shows series metadata, cast, creators, genres, season count and episode count. |
| No dedicated source season page | `src/pages/MoviesTvSeasonPage.tsx` | Kairo is ahead of source; keep. |
| No dedicated source episode page | `src/pages/MoviesTvEpisodePage.tsx` | Kairo is ahead of source; keep. |
| Source `Show` / `ShowWithGenreAndVideo` types | `src/lib/media.ts`, `worker/media/types.ts` | Kairo includes normalized season/episode contracts. Add trailer fields only if the trailer preview is approved. |

### My List, account and state

| Netflix Web source file | Kairo equivalent | Finding / action |
|---|---|---|
| `src/components/my-shows.tsx` | `src/pages/MoviesLibraryPage.tsx` | Kairo already has a combined Movies/TV library with All, Continue Watching, My List, Watched and Liked filters. |
| `src/server/api/routers/my-list.ts` | `src/lib/useMyList.tsx`, `src/lib/useTvMyList.tsx`, root Worker account/library routes | Keep Kairo's existing API and account authorization. |
| `src/stores/modal.ts` | URL query state in `src/components/TitleDetail.tsx` | Do not add Zustand just for the source modal. |
| `src/stores/search.ts` | `src/components/SearchBar.tsx`, `src/pages/MoviesSearchPage.tsx`, React Router URL state | Keep Kairo search and route/query behavior. |
| `src/stores/profile.ts` | `src/lib/AccountProvider.tsx`, `src/hooks/useAccountScope.ts` | Not equivalent to source's multiple household streaming profiles; see Section 7. |
| `prisma/schema.prisma` `MyShow` | D1 schema in `migrations/0012_movies_catalogue.sql` and `migrations/0016_tv_show_library.sql` | Do not copy source schema. Kairo separates canonical Movies, movie library refs and TV library refs. |

### Playback and watch progress

| Netflix Web source file | Kairo equivalent | Finding / action |
|---|---|---|
| `react-player/lazy` in `show-modal.tsx` | `src/components/CineSrcEmbedPlayer.tsx`, `MovieEmbedPlayer.tsx` | Source player only plays YouTube trailers. Kairo's CineSrc player is for actual Movies/TV episodes. Keep CineSrc. |
| No source movie player | `src/pages/MoviesWatchPage.tsx` | Kairo already has movie playback and resume behavior. |
| No source episode player | `src/pages/MoviesTvWatchPage.tsx` | Kairo already has TV episode playback, next-episode handling and route updates. |
| No source watch-progress model | `src/lib/movieProgress.ts`, `src/lib/movieProgressStorage.ts`, `src/lib/tvEpisodeProgress.ts` | Kairo already implements browser-local progress plus signed-in account synchronization. |
| No source Continue Watching rail | `src/components/TvEpisodeProgressRail.tsx` and `MoviesHomePage.tsx` | Kairo already has Movie and episode Continue Watching rails. |
| No source progress migrations | `migrations/0014_movie_watch_progress.sql`, `0015_tv_episode_watch_progress.sql` | Existing D1 schema already persists per-title and per-episode progress. |

## 4. Existing Kairo capability baseline

| Capability | Kairo status from source inspection | Notes |
|---|---|---|
| TMDB Movies/TV discovery | Present | Worker-backed provider adapters |
| Movie and TV search | Present | `/api/v1/media/search` |
| Movie/TV filter | Present | `MediaTypeFilter` / `type=movie|tv|all` |
| Genres and browse | Present | Genre menu, category routes and pagination |
| Hero and discovery rails | Present | Includes New TV Shows |
| Movie details | Present | Modal and full-page details |
| TV series details | Present | Dedicated route |
| Seasons and episodes | Present | Dedicated routes and TMDB metadata |
| Actual movie playback | Present | CineSrc |
| Actual episode playback | Present | CineSrc |
| Movie watch progress | Present | Local cache and D1 account sync |
| TV episode watch progress | Present | Per-show/season/episode local cache and D1 sync |
| Continue Watching | Present | Separate Movie and TV episode rails |
| My List / library | Present | Unified page; separate Movie and TV backing records |
| Kairo Anime/Movies switcher | Present and protected | Shared platform shell |
| Multiple streaming profiles with PINs | Not found | Source-only capability; needs scope decision |
| YouTube trailer preview in details | Not found | Optional source-only capability; needs scope decision |

## 5. Database and identity findings

Kairo already uses additive D1 migrations and account-scoped storage:

- `0012_movies_catalogue.sql`: canonical Movies catalogue, namespaced external IDs, genres/credits and movie library records.
- `0014_movie_watch_progress.sql`: movie progress keyed by user, provider and external ID.
- `0015_tv_episode_watch_progress.sql`: TV progress keyed by user, show, season and episode.
- `0016_tv_show_library.sql`: TV show library refs separate from movie IDs.

This separation is intentional: a TMDB movie ID and TV ID can share the same numeric value. Do not collapse the two domains into the source's single `MyShow` model or copy full TMDB payloads into the user library. Kairo stores account/library state separately and resolves metadata through provider services.

The source's Prisma `Profile` and `MyShow` models are tied to NextAuth/Prisma. They are not drop-in-compatible with Kairo identity or D1. Any household profile feature needs a Kairo-native design, ownership checks, migration plan and account-switch behavior.

## 6. Design-system findings

Kairo already has a dedicated Movies/TV Noir stylesheet at `src/styles-netflix.css`, scoped under `.nf`, and uses the existing global Kairo styles and platform shell.

- Retain Kairo's current grayscale Movies visual language and existing typography/layout.
- Do not add a new theme, import the source app's Tailwind design, or copy its navigation.
- Keep `.nf` scoping so Movies styles do not leak into Anime or YouTube.
- The stylesheet currently has red progress fills (`#e50914`) for Movie and TV progress bars; if the grayscale requirement is strict, make those neutral during the later UI pass.
- Kairo's platform switcher and its behavior remain outside the streaming feature migration.

## 7. Source-only features needing a product decision

### A. Multiple household streaming profiles

The source has a `Profile` model, profile selection/management, profile icons, optional PIN, language and per-profile `MyShow` lists. Kairo's current account context is account-scoped; the audited Movies/TV library and progress APIs are user/account-scoped, not separate household viewing profiles.

**Decision required before implementation:** Should Kairo gain multiple streaming profiles under one account, each with separate My List and watch progress, or should the current single-account library remain?

Do not port source profile UI without the corresponding D1 model, account/profile authorization, profile switching, and migration behavior.

### B. Trailer preview in title details

The source title modal fetches TMDB `append_to_response=videos`, chooses a `Trailer` result and plays its YouTube key through ReactPlayer. Kairo's existing CineSrc implementation is actual movie/episode playback and should not be replaced.

**Decision required before implementation:** Is an optional trailer preview in Kairo's title details wanted? If yes, implement it as a separate, provider-safe preview feature. It must not be presented as the actual title player.

### C. Stripe subscription and plans

The source has Stripe plan and subscription code. The Kairo audit did not identify an equivalent Movies subscription flow in the existing Movies architecture.

**Decision required before implementation:** Are streaming subscriptions/paywalls part of the intended Kairo scope? Do not port the source's Stripe configuration, price IDs, webhook routes or subscription model by default.

## 8. Explicit non-migration list

Do not copy or introduce these source files/systems as part of this migration:

- Next.js App Router or NextAuth setup.
- Prisma schema, Prisma Client or MySQL dependency.
- tRPC routers/client/provider.
- Zustand stores solely to match the source.
- Source `NEXT_PUBLIC_TMDB_API_KEY` environment pattern.
- Source ReactPlayer YouTube trailer as the actual Movie/TV playback player.
- Source Netflix navigation/header, logo or branding.
- Source Stripe subscriptions without a separate decision.
- A second Anime app, duplicate Anime catalogue, or changes to the Anime Worker/service binding.

## 9. Verification and limitations of this audit

This phase was completed by static inspection of the GitHub repositories and their current `main` trees/files. The following were **not** performed in Phase 1:

- No repository clone or local dependency installation.
- No `npm run typecheck`, `npm test`, or `npm run build`.
- No browser, responsive, accessibility or end-to-end playback testing.
- No D1 migration execution or database writes.
- No Worker deployment or environment/secret changes.

Those checks belong to later phases and should be run against the actual checkout/environment before release.

## 10. Phase 1 exit status

**Static audit and migration map: complete.**

The recommended implementation approach is a selective port, with Kairo's existing implementation treated as the source of truth wherever it already covers the feature. Phase 2 should protect the platform shell/navigation and define the component/style boundaries before any feature code is changed.

### Primary files to re-open during implementation

**Kairo**
- `src/App.tsx`
- `src/styles.css`
- `src/styles-menu.css`
- `src/styles-netflix.css`
- `src/pages/MoviesHomePage.tsx`
- `src/pages/MoviesBrowsePage.tsx`
- `src/pages/MoviesSearchPage.tsx`
- `src/pages/MoviesLibraryPage.tsx`
- `src/pages/MoviesTvDetailPage.tsx`
- `src/pages/MoviesTvSeasonPage.tsx`
- `src/pages/MoviesTvEpisodePage.tsx`
- `src/pages/MoviesWatchPage.tsx`
- `src/pages/MoviesTvWatchPage.tsx`
- `src/components/TitleDetail.tsx`
- `src/components/CineSrcEmbedPlayer.tsx`
- `src/lib/media.ts`
- `src/lib/movieProgress.ts`
- `src/lib/tvEpisodeProgress.ts`
- `worker/index.ts`
- `worker/media/providers/tmdb.ts`
- `migrations/0012_movies_catalogue.sql`
- `migrations/0014_movie_watch_progress.sql`
- `migrations/0015_tv_episode_watch_progress.sql`
- `migrations/0016_tv_show_library.sql`

**Netflix Web reference**
- `src/lib/fetchers.ts`
- `src/components/hero.tsx`
- `src/components/show-modal.tsx`
- `src/components/shows-carousel.tsx`
- `src/components/shows-grid.tsx`
- `src/components/my-shows.tsx`
- `src/server/api/routers/my-list.ts`
- `prisma/schema.prisma`
- `src/stores/profile.ts`
- `src/stores/modal.ts`
- `src/stores/search.ts`
