# KAIRO UI, routes and behaviour specification

**File:** `UI-PATHS.md`  
**Repository:** `UnpainLlama/kairo`  
**Branch audited:** `main`  
**Purpose:** Preserve the pre-consolidation route and behaviour baseline. This file is now historical; current routes and implementation status are in `docs/IMPLEMENTATION_PHASES.md`.  
**Status:** Historical pre-consolidation baseline. Do not use its route tables as the current canonical navigation specification.

---

## 0. Current canonical decision (2027-01-01)

KAIRO is one frontend experience. Anime is a selectable Browse genre/catalogue view, not a separate top-level platform. The Anime Worker remains a provider service behind `/api/anime/*`; old `/anime/*` UI paths are transitional deep-link compatibility while details/player are migrated. The work is divided into the three phases in `docs/IMPLEMENTATION_PHASES.md`.

The route tables and working sequence below describe the historical pre-consolidation implementation and are retained only to audit legacy routes and data dependencies.

## 0. Working rules and sequence

This document separates **what the repository currently does** from **what may be changed**. A path being listed here means it exists in the checked-in route table; it does not mean the page is approved for the final design.

The work must happen in this order:

1. **Import the new theme first.** Bring in the theme's assets, styles, tokens, components and layouts for inspection. Do not remove or redesign existing pages during this step.
2. **Map the theme to KAIRO's existing routes and behaviours.** Identify which theme components can replace the current presentation and which behaviours need a KAIRO adapter.
3. **Modify, merge or remove pages.** Make those decisions only after each existing route, interaction and data dependency has been compared with the imported theme.
4. **Decide where Anime belongs last.** After the theme import and page cleanup, decide whether Anime becomes part of the same frontend/platform or remains a separately deployed application as it is today.

The Anime placement decision is intentionally **open** in this document. Do not silently merge the Anime frontend, move its Worker, change its URL namespace, or remove the section switcher before that final decision.

### Non-negotiable preservation rules during the theme import

- Treat the imported theme as a presentation source, not as a replacement backend or product specification.
- Do not overwrite working API clients, account logic, provider adapters, storage modules or route contracts with theme demo code.
- Preserve current public paths or add explicit redirects before removing a route.
- Preserve keyboard, focus, loading, empty, error, retry, responsive and playback behaviours—not just the default visual state.
- Keep provider credentials and authenticated requests server-side.
- Never make an unavailable playback source appear available through a decorative button.
- Record every removal with its former route, replacement route (if any), and redirect/compatibility treatment.
- No production deployment is implied by this document.

---

## 1. Current architecture at a glance

KAIRO currently has a main application and a separately built/deployed Anime application.

```mermaid
flowchart TD
    V[Visitor] --> K[KAIRO main application]
    K --> M[Movies and TV frontend]
    K --> A["/anime route mount"]
    K --> AC[Account and viewing profiles]
    K --> Y["YouTube routes currently redirected"]

    M --> MW[Main Cloudflare Worker]
    AC --> MW
    A --> MW
    MW --> D1[(D1 database)]
    MW --> TMDB[TMDB metadata]
    MW --> CS[CineSrc iframe]

    MW -->|ANIME_SERVICE binding| AW[Independent Anime Worker]
    AW --> AS[AnimeSchedule]
    AW --> T[TMDB artwork lookup]
    AW --> EM[AniZip / Tenrai / AnimeParadise episode metadata]
    AW --> Z[ZokoAnime player]
    AW --> AP[AnimeParadise player]
    AW --> OLD[Legacy Miruro compatibility service]
```

### Repository responsibility map

| Location | Current responsibility |
|---|---|
| `src/` | Main frontend: Movies, TV, account, profiles and shared shell |
| `worker/` | Main Worker: authentication, profiles, Movies/TV APIs and YouTube APIs |
| `apps/anime/src/` | Anime frontend, its own navigation and Anime pages |
| `apps/anime/worker/` | Anime catalogue, metadata, artwork, episode and playback adapters |
| `apps/miruro-api/` | Vendored legacy Miruro-compatible Worker |
| `ANIME_SERVICE` | Main Worker service binding to the Anime Worker |
| D1 migrations | Account, profile, library, history and other server data schemas |

The browser opens Anime under `/anime`. The main Worker strips that UI prefix before forwarding the request to the Anime Worker. Anime API calls are forwarded under `/api/anime/*`. This keeps the public URL on the KAIRO origin even though the Anime UI and Worker are independently deployed.

**Important distinction:** a shared hostname and shared account identity do not, by themselves, mean that two frontends are one application. The current code still has separate app shells, route tables, page bundles and deployment/service boundaries.

---

## 2. Main KAIRO shell and navigation

### Desktop navigation

The main application currently has a left navigation rail:

| Item | Path | Behaviour |
|---|---|---|
| KAIRO brand | `/` | Main Movies home |
| Home | `/` | Movies/TV discovery home |
| TV Shows | `/tv-shows` | TV discovery |
| Movies | `/movies` | Movie discovery |
| New & Popular | `/new-and-popular` | Mixed Movies/TV discovery |
| My List | `/my-list` | Movies/TV library |
| Settings | `/settings` | Account settings |
| Account / Login | `/profile` or `/login` | Account profile or authentication |

The top bar includes the Movies search component, the viewing-profile selector (for a signed-in user with an active profile), and the section switcher.

### Section switcher

The current switcher exposes two sections:

- Movies — main app.
- Anime — opens `/anime`.

Its current copy is “One Kairo. Two worlds.” The Anime shell has its own switcher that returns to Movies.

### Mobile navigation

The main app has a mobile navigation bar based on the Movies navigation items, with Settings. The replacement theme must be checked separately at phone, tablet, desktop and wide-desktop sizes; the desktop rail is not sufficient evidence that the mobile experience is covered.

### Shell interactions to preserve or intentionally replace

- Main navigation active states.
- Section-switcher open/close state.
- Outside-click dismissal.
- Escape-key dismissal and focus return.
- Arrow-key navigation through the section choices.
- Account/profile control visibility based on account state.
- Sign-out action and failure feedback.
- Skip-to-content link.
- Scroll reset when navigating between routes/query states.
- Player-specific shell/layout behaviour on watch routes.
- Mobile navigation active state and touch targets.

---

## 3. Complete route inventory

The tables below describe the routes found in the checked-in application routing. Query parameters are called out separately because some are part of the navigation contract even though they are not separate pathname routes.

### 3.1 Main application routes

| Current path | Current destination | Status / notes |
|---|---|---|
| `/` | Movies home | Active |
| `/movies` | Movie browse page | Active |
| `/tv-shows` | TV browse page | Active |
| `/new-and-popular` | Mixed browse page | Active |
| `/movies/browse/:category` | Movies/TV category browse | Active |
| `/movies/search` | Movies/TV search results | Active |
| `/movies/:externalId` | Movie details | Active full-page route |
| `/movies/:externalId/watch` | Movie player | Active |
| `/movies/tv/:externalId` | TV show details | Active full-page route |
| `/movies/tv/:externalId/season/:seasonNumber` | Season/episode list | Active |
| `/movies/tv/:externalId/season/:seasonNumber/episode/:episodeNumber` | Episode details | Active |
| `/movies/tv/:externalId/season/:seasonNumber/episode/:episodeNumber/watch` | TV player | Active |
| `/my-list` | Movies/TV library | Active |
| `/movies/library` | Redirect to `/my-list` | Compatibility route |
| `/login` | Sign-in | Active |
| `/register` | Registration | Active |
| `/verify-email` | Registration-mode auth page | Not a distinct verification experience in the current route table |
| `/profile` | KAIRO account profile | Active |
| `/profiles` | Viewing profile manager | Active |
| `/settings` | Account settings | Active |
| `/about` | About / provider credits | Active |
| `/library` | Account placeholder | Not an implemented personal library surface |
| `/favorites` | Account placeholder | Not an implemented favorites surface |
| `/watch` | Redirect to `/anime` | Legacy Anime alias |
| `/search` | Redirect to `/anime/search` | Legacy Anime alias |
| `/browse` | Redirect to `/anime/browse` | Legacy Anime alias |
| `/browse/:category` | Redirect to `/anime/browse/:category` | Legacy Anime alias |
| `/watch/:slug/:episodeNumber` | Redirect to `/anime/watch/:slug/:episodeNumber` | Legacy Anime alias |
| `/history` | Redirect to `/anime/history` | Legacy Anime alias |
| `/browse/movies` | Redirect to `/` | Legacy browse alias |
| `/browse/anime` | Redirect to `/anime` | Legacy browse alias |
| `/youtube` and `/youtube/*` | Redirect to `/` | YouTube is not reachable from the current main route table |
| `*` | Not-found page | Fallback |

The route order and matching patterns matter: broad dynamic routes must not capture more specific TV episode or watch routes.

### 3.2 Movies browse categories

The main browse page supports these category identifiers:

| Category | Display purpose |
|---|---|
| `trending` | Trending Now |
| `popular` | Popular |
| `top-rated` | Top Rated |
| `upcoming` | Coming Soon |
| `now-playing` | New Releases |
| `airing-today` | Airing Today |
| `on-the-air` | Currently Airing |
| `new-and-popular` | New & Popular |

The browse route also accepts media-type query state (`type=movie`, `type=tv`, or all) and genre identifiers. Typed genre paths include `genre-movie-:id` and `genre-tv-:id`; an older movie-only `genre-:id` form is also recognized.

### 3.3 Query-backed detail overlays

These are meaningful URL states, not merely local modal state:

| Query parameter | Behaviour |
|---|---|
| `?mid=:externalId` | Opens a Movie detail modal over the current Movies page |
| `?tvid=:externalId` | Opens a TV detail modal over the current Movies page |

The Movie and TV modal implementations preserve the URL and browser-history behaviour so a title can be opened from a grid without losing the underlying page. The theme replacement must decide whether it keeps overlays, uses full-page routes, or supports both. Do not remove query-backed state until its direct-link, refresh, back-button and close behaviour has a replacement.

### 3.4 Anime routes under the public `/anime` prefix

The Anime Worker serves its app at the prefix-stripped root, so these browser-facing routes are:

| Browser path | Current Anime page |
|---|---|
| `/anime` | Anime home |
| `/anime/:id` | Anime details |
| `/anime/search` | Anime search |
| `/anime/browse` | General browse |
| `/anime/browse/:category` | Trending, popular, top, upcoming, recent browse |
| `/anime/browse/seasonal` | Seasonal page |
| `/anime/schedule` | Weekly schedule |
| `/anime/watch/:id/:episode` | Anime watch page |
| `/anime/history` | Anime watch history |
| `/anime/my-list` | Anime saved list |
| `/anime/community` | Community utility/placeholder |
| `/anime/profile` | Profile utility/placeholder |

The Anime app's catch-all route displays its own not-found page.

**Route collision note:** `/anime/browse/seasonal` is declared explicitly before the general `/browse/:category` match. Preserve this specificity if routes are reorganized.

### 3.5 Anime redirects and legacy compatibility

The main app redirects old top-level Anime routes into the `/anime` namespace:

| Old path | Destination |
|---|---|
| `/search` | `/anime/search` |
| `/browse` | `/anime/browse` |
| `/browse/:category` | `/anime/browse/:category` |
| `/watch/:slug/:episodeNumber` | `/anime/watch/:slug/:episodeNumber` |
| `/history` | `/anime/history` |
| `/watch` | `/anime` |

Keep these aliases or replace them with tested redirects if the public Anime route structure changes. Do not allow the same old path to become a different product page without a deliberate redirect decision.

---

## 4. Movies and TV — page and behaviour flows

### 4.1 Movies home

The home page loads catalogue groups independently and can show partial results if one section fails.

Current sections:

1. Continue Watching Movies (when applicable).
2. Continue Watching TV (when applicable).
3. Top 10 This Week.
4. Popular.
5. Trending.
6. Top Rated.
7. New Releases / Currently Airing, depending on media filter.
8. Airing Today where applicable.
9. Coming Soon.
10. Genre-specific rails.

The home page's media filter supports all, Movies and TV. Genre rails load when they approach the viewport rather than eagerly loading every genre result.

The hero uses a trending/popular result with backdrop artwork. Its controls include Play or View details, My List, and title copy.

### 4.2 Movie card behaviour

Movie cards can provide:

- Title/details open.
- Direct Play link.
- Add/remove from My List.
- Like/unlike.
- Rating/year/language metadata.
- Progress indicator and watched label where known.
- Remove action in library contexts.
- Horizontal rail paging and Explore All.

### 4.3 TV card behaviour

TV cards can provide:

- Open TV details.
- Add/remove from My List.
- Like/unlike.
- Progress and watched indicators.
- TV-specific detail modal behaviour.

TV card clicks can open the query-backed `tvid` overlay instead of immediately navigating away.

### 4.4 Search behaviour

The shared search component currently has two modes in code (Movies and YouTube), although YouTube is not reachable from the main route table.

Movies search behaviour includes:

- Debounced suggestions (250 ms).
- Suggestions begin after at least two non-space characters.
- Request cancellation when the query changes or the menu closes.
- Up/down keyboard selection and Enter activation.
- Escape/outside-click dismissal.
- Slash and Ctrl/Cmd+K shortcuts to focus/select the field.
- Full-results navigation.
- Query length capped at 120 characters.
- Search suggestions are not fetched while already on the Movies results page.

The Movies search page supports all, Movie-only or TV-only results, pagination/infinite loading, no-match states and retry/error states.

### 4.5 Movie details

Current detail surface:

- Hero artwork and title.
- Rating, year and metadata.
- Overview.
- Trailer preview.
- Cast and director information.
- Genres.
- Similar titles.
- Play.
- Add/remove from My List.
- Like/unlike.
- Mark watched/unwatched.

Details can be presented in a query-backed modal or standalone `/movies/:externalId` page. The detail component is shared between those contexts.

### 4.6 TV details, seasons and episodes

Current TV flow:

```text
TV browse
  -> TV show details
      -> Browse episodes
          -> Choose season
              -> Season episode list
                  -> Episode details
                      -> Play
                          -> TV player
                              -> Next episode event (when supplied by player)
```

TV show details include show metadata, artwork, trailer, seasons and My List/Like/Watched actions.

Season pages load show and season data and let the viewer change seasons. Episode detail pages load show, season and episode data, show previous/next episode links when available, and provide Play.

### 4.7 Movies and TV playback

CineSrc is the current Movies/TV embed provider. KAIRO builds the embed URL from a validated TMDB identifier. The main Worker does not resolve or proxy Movie/TV streams.

The shared player handles:

| Player event | KAIRO behaviour |
|---|---|
| `cinesrc:ready` | Mark player as ready |
| `cinesrc:error` | Show playback error and retry option |
| `cinesrc:close` | Return from player |
| `cinesrc:timeupdate` | Save playback progress |
| `cinesrc:pause` | Save progress |
| `cinesrc:ended` | Mark progress complete |
| `cinesrc:nextepisode` | Update TV season/episode route |

Messages are accepted only from the configured CineSrc origin and the active iframe window. For an internal TV next-episode transition, KAIRO updates the URL while preserving the iframe where appropriate.

Progress is saved to browser storage and synchronized for signed-in accounts. Ordinary time updates are throttled; pause, end and page-exit paths also flush progress. The initial player position is restored from the current account/profile scope when available.

### 4.8 Movies/TV My List

The unified Movies/TV library supports five filters:

- All.
- Continue Watching.
- My List.
- Watched.
- Liked.

It can display Movie and TV metadata, Movie progress and a separate TV episode Continue Watching rail. Removing a title from My List does not automatically delete its playback history.

Signed-in library state is server-backed and profile-scoped. Guest state is browser-local and separate from signed-in account state.

---

## 5. Anime — page and behaviour flows

### 5.1 Anime home

Current homepage areas:

**Featured hero**
- Selects up to nine distinct popular AnimeSchedule catalogue items.
- Dot controls switch the featured title.
- A dedicated worker lookup retrieves TMDB hero artwork.
- Displays title, facts and synopsis.
- Watch Now, Details and Add/Remove from My List actions.

**Latest Episodes**
- Sub/Dub segmented selector.
- Twelve entries per page.
- Previous/next pagination when multiple pages exist.
- Episode number/range, poster, title, format, year, score and age label where known.
- Feed data is built from AnimeSchedule timetables covering recent weeks, with duplicate removal and ordering by release time.
- A Dub card may go to title details instead of the watch page when no MAL mapping is available.

**Side panels**
- Top Airing.
- Upcoming.
- View-all links to catalogue browse states.

### 5.2 Anime search

The Search page uses AnimeSchedule catalogue queries and exposes:

- Query.
- Genre.
- Source.
- Format.
- Status.
- Year.
- Season.
- Sort.
- Reset filters.
- Previous/next pagination.
- Loading, empty and error states.

The Anime/Staff/Characters tabs are visible, but Staff and Characters are disabled because those search modes are not implemented by the current integration.

### 5.3 Anime browse and seasonal discovery

Browse categories include Trending, Popular, Top rated, Upcoming and Recently updated.

The Trending page provides season/year selection. Other categories provide genre, year, season, format, status and sort filters, plus pagination.

Seasonal discovery is a separate page with year and season selectors. Do not treat it as merely a visual state of Trending without checking route and query behaviour.

### 5.4 Anime details

The detail page currently has:

- Poster and backdrop.
- Display title and native title.
- Status, format, season and duration.
- Watch Now.
- Add/Remove from List.
- Synopsis.
- Episode count and episode grid.
- Episode title, artwork, synopsis and duration when available.
- Show more/fewer episodes and load-more behaviour.
- About metadata: format, status, year, season, episode count, duration, country when supplied, score, popularity, studios and genres.
- External AnimeSchedule, MyAnimeList and AniDB links where mapped.
- Related titles and More Like This.

The frontend uses AnimeSchedule route slugs as canonical title IDs. Numeric IDs are still detected as a legacy Kitsu path by the detail/watch code.

### 5.5 Anime Schedule

Schedule controls:

- All/Sub/Dub filter.
- Previous week/next week.
- Today shortcut.
- Monday–Sunday day selector.
- Release time.
- Episode number or range.
- Status/delay information.
- Stream platform names when supplied.
- Title details navigation.

The current timezone is hard-coded to `Africa/Johannesburg`. It is not a per-user setting at present.

### 5.6 Anime playback

Current player selection in the checked-in frontend is:

| Provider | Current role |
|---|---|
| ZokoAnime | Default when a valid MAL mapping exists |
| AnimeParadise | Additional subtitle playback path |
| Miruro API | Legacy compatibility/diagnostic path; not the current default UI player |

ZokoAnime supports Sub, HSub and Dub through an external iframe. The iframe is created after the user requests playback. KAIRO listens for readiness, progress, completion and error messages and validates the origin and iframe source.

AnimeParadise uses a different flow: title/episode matching, stream resolution, validated upstream URL, HLS playlist handling and an HLS player using native browser HLS support or `hls.js`. The current UI presents AnimeParadise as Sub-only.

The watch page also displays:

- Current title and episode.
- Episode synopsis or title synopsis.
- Audio selector where supported.
- Playback-source selector.
- Retry action.
- Episode queue.
- Related titles.
- Recommendations.
- Comments preview (not connected to a community backend).

Changing source/audio resets the player request state. The Anime watch page does not currently implement the same CineSrc-style application-level `nextepisode` event flow.

**Provider decision still open:** the historical implementation request discussed MegaVid as default and AnimeParadise as additional. The current code inspected here instead selects ZokoAnime when a MAL ID is available. No MegaVid implementation was found in the checked-in code search. This discrepancy must be resolved explicitly before the player UI/provider adapter is redesigned. Do not silently label ZokoAnime as MegaVid or assume the provider change has already happened.

### 5.7 Anime My List, History, Profile and Community

**My List**
- Uses Anime-specific saved-title storage.
- Add actions are available from the homepage hero, title details and watch page.
- The My List page reads saved titles and links to their detail pages.
- The page copy describes the list as staying on the current device.
- It does not currently expose the same filter/status model as the Movies/TV library.

**History**
- Uses Anime-specific watch-history storage.
- Displays title, episode, progress percentage and progress bar.
- Opens the stored episode.
- The checked-in history module writes a maximum of 60 entries to browser localStorage.
- No visible clear-history/remove-row control was found in the History page.

**Profile**
- Utility page.
- Explicitly says account sign-in and synced profiles are not connected in this Anime app and describes the list/history as device-stored.
- Links to Anime My List and History.

**Community**
- Utility page.
- Explicitly says community features are not connected in this Anime app yet.

### 5.8 Anime persistence verification warning

There are conflicting documents in the repository about Anime synchronization:

- `docs/UNIFIED_MEDIA_SYNC.md` describes account-owned Anime history/progress, account-scoped caches and remote restore.
- `docs/SYNC_AUDIT_2026-11.md` describes an implementation update for signed-in Anime history sync, tombstones and shared account identity.
- However, the current Anime frontend files inspected for this specification still show `watchHistory.ts` writing Anime My List and History to localStorage; `WatchGuidePage.tsx` calls those local functions and did not show a remote history request in the inspected implementation. The Anime `ProfilePage` copy also says synced profiles are not connected.
- The current root Worker route inventory inspected here did not expose the separate Anime history-sync routes described in the older audit/API-contract discussion.

**Treat cross-device Anime history sync as unverified until code, deployed Worker routes and a two-device staging test agree.** Do not make destructive storage changes based solely on one of these documents. This is a deliberate audit item for the page-replacement stage.

---

## 6. Accounts, authentication and viewing profiles

### 6.1 Authentication routes

| Route / API | Behaviour |
|---|---|
| `/login` | Email/password sign-in and Google sign-in entry |
| `/register` | Email/password registration and Google sign-in entry |
| `/verify-email` | Currently renders the registration-mode auth page |
| `/profile` | Account profile / sign-out |
| `/settings` | Account settings and Google account-linking entry |
| `POST /api/v1/auth/register` | Create account |
| `POST /api/v1/auth/login` | Create signed-in session |
| `GET /api/v1/auth/google` | Begin Google OAuth |
| `GET /api/v1/auth/google/callback` | OAuth callback |
| `POST /api/v1/auth/logout` | Revoke session |
| `GET /api/v1/me` | Resolve current account |

The account shell distinguishes loading, guest, signed-in and unavailable states. A failed account lookup must not be treated as proof that a user is a guest.

### 6.2 Viewing profiles

A signed-in account can manage up to five viewing profiles, including the default profile.

Profile controls include:

- Name.
- Avatar.
- Optional 4–8 digit PIN.
- Switch active profile.
- PIN unlock when required.
- Edit profile.
- Set/change/remove PIN.
- Delete non-default profile.

The active viewing profile scopes Movies/TV library and playback progress. Authentication identity and account-level settings remain account-wide.

**Current boundary:** the profile implementation documentation says Anime remains a separately deployed app and is not included in Movies/TV viewing-profile isolation. The Anime UI itself also says profiles are not connected there. Keep this distinction visible until the final Anime placement and identity decision.

---

## 7. YouTube — dormant route family

The repository contains YouTube code, including:

- Feed and recommendation generation.
- Video/channel search.
- Watch page.
- History and Watch Later pages.
- Saved channels.
- Recommendation settings and topic controls.
- YouTube OAuth connection and backend routes.

However, the current main `App.tsx` redirects `/youtube` and `/youtube/*` to `/`. The Worker also has a `YOUTUBE_ENABLED` route guard; the actual flag value must be checked in the target environment rather than inferred from source alone.

Therefore, YouTube is **implemented in parts but not a live navigable section in the current main route table**. Do not delete its page modules, migrations or provider logic merely because the routes redirect. First decide whether the replacement theme/product includes YouTube and inspect its current feature flag/deployment state.

---

## 8. API and provider boundaries

These boundaries are important when changing page components. A new theme should call KAIRO's existing clients/adapters rather than call upstream providers directly from the browser.

### 8.1 Main Worker API families

| API family | Current purpose |
|---|---|
| `/api/health`, `/api/ready` | Main Worker health and readiness |
| `/api/v1/auth/*` | Account authentication |
| `/api/v1/me` | Current account/session |
| `/api/v1/me/profiles/*` | Viewing profile CRUD and selection |
| `/api/v1/media/discover` | Shared Movies/TV discovery |
| `/api/v1/media/search` | Movies/TV search |
| `/api/v1/media/genres` | Media genres |
| `/api/v1/media/tv/:id/season/:season` | TV season metadata |
| `/api/v1/media/tv/:id/season/:season/episode/:episode` | TV episode metadata |
| `/api/v1/media/:mediaType/:id` | Shared media details |
| `/api/v1/movies/discover`, `search`, `genres` | Movie catalogue endpoints |
| `/api/v1/movies/:externalId` | Movie details |
| `/api/v1/me/media/library` | Unified Movies/TV account library |
| `/api/v1/me/movies/progress` | Movie progress |
| `/api/v1/me/tv/episodes/progress` | TV episode progress |
| `/api/v1/youtube/*` | YouTube endpoints, subject to feature guard |

Exact methods and validation live in the Worker route modules and should be checked before changing request payloads.

### 8.2 Anime Worker API families

The public same-origin prefix is `/api/anime`. The Anime Worker owns these provider-specific operations:

| Endpoint family | Purpose |
|---|---|
| `/api/anime/animeschedule/catalogue` | Anime catalogue and browse/search filters |
| `/api/anime/animeschedule/search` | Catalogue search alias |
| `/api/anime/animeschedule/detail/:slug` | Canonical title details |
| `/api/anime/animeschedule/hero/:slug` | TMDB hero artwork lookup |
| `/api/anime/animeschedule/latest-episodes` | Latest Sub/Dub feed |
| `/api/anime/animeschedule/timetables/:type` | All/Sub/Dub timetable |
| `/api/anime/animeschedule/categories/*` | Genre/source/studio/media-type categories |
| `/api/anime/episodes/animeschedule/:slug` | Episode metadata for canonical AnimeSchedule IDs |
| `/api/anime/episodes/:numericId` | Legacy numeric episode route |
| `/api/anime/stream?provider=animeparadise` | AnimeParadise stream resolution |
| `/api/anime/stream-proxy` | Validated AnimeParadise HLS proxy |
| `/api/anime/miruro/*` | Legacy Miruro compatibility/diagnostics |

The Anime worker health route is `/api/health` on its worker origin and reports provider/configuration metadata.

### 8.3 Provider responsibilities

| Data/service | Current implementation |
|---|---|
| Movies/TV metadata | TMDB through the Main Worker |
| Movies/TV playback | CineSrc iframe |
| Anime catalogue | AnimeSchedule |
| Anime canonical ID | AnimeSchedule route slug |
| Anime hero artwork | TMDB lookup |
| Anime poster/artwork | AnimeSchedule with fallback enrichment |
| Anime episode metadata | AniZip, Tenrai, AnimeParadise and AnimeSchedule fallback |
| Anime primary frontend playback | ZokoAnime when MAL mapping exists |
| Anime additional frontend playback | AnimeParadise |
| Legacy Anime compatibility | Miruro API Worker |
| YouTube | Separate YouTube route/provider modules, currently not reachable through main App routes |

The Anime provider IDs have different namespaces. Preserve the distinction between AnimeSchedule slug, MAL ID, AnimeParadise media/episode ID and legacy Miruro mapping. Never substitute one identifier for another because they happen to be strings/numbers.

---

## 9. Cross-page data and storage map

| Data | Current checked-in behaviour | Scope |
|---|---|---|
| KAIRO account/session | HttpOnly session and D1 | Account-wide |
| Viewing profiles | D1 | Account-wide profile list |
| Movies/TV library | Local cache plus account API/D1 when signed in | Guest-local or account/profile-scoped |
| Movie progress | Local cache plus account API/D1 when signed in | Guest-local or account/profile-scoped |
| TV episode progress | Local cache plus account API/D1 when signed in | Guest-local or account/profile-scoped |
| Anime My List | Anime localStorage module/page | Browser-local in inspected current UI |
| Anime History | Anime localStorage module/page | Browser-local in inspected current UI; sync docs conflict as described above |
| Anime catalogue/detail cache | Worker/provider cache | Provider/application data, not a personal library |
| YouTube data | Feature-specific guest/account storage and D1 modules | Not navigable from current route table |

Anime local-storage keys in the checked-in Anime storage module:

- `kairo.anime.watch-history.v1`
- `kairo.anime.my-list.v1`

These are migration-sensitive. Do not change their keys or delete them during the theme import. If a replacement data layer is approved, write an explicit migration/import plan and test it with existing browser data.

### Guest/account separation

For all account-aware features, a failed account request must not silently switch the app to guest mode. Guest data and account data must not be merged automatically. Any guest-to-account import requires an explicit product decision and user-confirmed flow.

---

## 10. UI behaviour inventory for theme mapping

Use this checklist when inspecting each imported theme component. Mark each item as **keep**, **replace**, **merge**, **remove**, or **not applicable**.

### Global shell
- [ ] Brand/logo area.
- [ ] Desktop navigation rail/sidebar.
- [ ] Mobile navigation.
- [ ] Section switcher.
- [ ] Header/search placement.
- [ ] Account/profile controls.
- [ ] Footer/status links.
- [ ] Skip-to-content and landmarks.
- [ ] Active route states.
- [ ] Back/forward and direct-link behaviour.

### Search and browse
- [ ] Search input.
- [ ] Suggestion panel.
- [ ] Keyboard selection.
- [ ] Search shortcuts.
- [ ] Full search results.
- [ ] Type filters.
- [ ] Genre/source/format/status/year/season filters.
- [ ] Sort controls.
- [ ] Filter reset.
- [ ] URL query persistence.
- [ ] Pagination/infinite scroll.
- [ ] No-results, loading, error and retry states.

### Cards and collections
- [ ] Poster card.
- [ ] Landscape card.
- [ ] Compact row card.
- [ ] Horizontal rail.
- [ ] Rail paging and touch/keyboard controls.
- [ ] Explore/view-all action.
- [ ] Hover/reveal actions.
- [ ] My List.
- [ ] Favorite/like.
- [ ] Watched.
- [ ] Progress indicator.
- [ ] Remove action.
- [ ] Top 10/ranked presentation.

### Details and watch
- [ ] Hero artwork and fallback.
- [ ] Metadata.
- [ ] Synopsis expand/collapse.
- [ ] Trailer.
- [ ] Cast/crew or studio data.
- [ ] Genre navigation.
- [ ] Episode list/season selector.
- [ ] Related/recommended content.
- [ ] Player loading/error/retry.
- [ ] Provider/language selection.
- [ ] Quality selection when provided.
- [ ] Episode queue.
- [ ] Previous/next behaviour.
- [ ] Resume progress.
- [ ] Save on pause/end/page exit.
- [ ] Return/close behaviour.
- [ ] Player iframe message validation.

### Account and personal data
- [ ] Login/register.
- [ ] Google sign-in/linking.
- [ ] Sign-out.
- [ ] Account unavailable state.
- [ ] Profile switcher.
- [ ] PIN unlock.
- [ ] Profile management.
- [ ] My List filters.
- [ ] History.
- [ ] Empty history/library state.
- [ ] Clear/remove behaviour.
- [ ] Guest/account data isolation.
- [ ] Cross-device restore, where actually implemented and verified.

### Accessibility and responsive behaviour
- [ ] Keyboard-only operation.
- [ ] Escape and focus return.
- [ ] Visible focus indicators.
- [ ] Correct semantic headings/landmarks.
- [ ] Accessible labels for icon-only controls.
- [ ] Dialog focus management.
- [ ] Reduced-motion preference.
- [ ] Narrow phone layout.
- [ ] Large phone/tablet layout.
- [ ] Desktop layout.
- [ ] Ultrawide content cap.
- [ ] Touch-sized controls.

---

## 11. Replacement workflow

### Stage 1 — import the theme (first)

When the replacement theme is supplied:

1. Record its original source, version and file tree.
2. Import it into an isolated location/branch so its original files can be compared.
3. Inventory global CSS, theme tokens, typography, icons, images, logos, components, layouts, routes and demo data.
4. Identify CSS reset/global selectors that could unintentionally affect existing pages.
5. Identify framework, build tooling, dependencies and licensing constraints.
6. Do not delete or overwrite current KAIRO pages during this inventory.
7. Produce a mapping from imported theme components to the route/behaviour checklist in Section 10.

**Stage 1 exit condition:** theme files are present and understood, and the existing application still builds and routes as before.

### Stage 2 — map visual components to current KAIRO behaviour

For every existing route, record:

| Field | Required record |
|---|---|
| Current route | Exact path and relevant query parameters |
| Current component | Existing page/component owner |
| Theme replacement | Imported layout/component intended to replace it |
| Data dependency | Existing KAIRO API/provider used |
| Actions | All buttons, menus, modal and card interactions |
| State | Loading, empty, error, retry, selected/filter/progress state |
| Persistence | Local storage, account API, profile scope or none |
| Navigation | Entry route, outbound routes, back/close/redirect behaviour |
| Decision | Keep, replace, merge, remove or defer |
| Verification | Test that proves the replacement retains intended behaviour |

Do not mark a page as replaceable just because the new theme has a similar screenshot. Check the behaviours and data dependencies above.

### Stage 3 — modify, merge or remove pages

Only after Stage 2 is complete:

- Replace page presentation while preserving approved data/API adapters.
- Merge duplicated pages only when route, URL state and back/forward behaviour are accounted for.
- Remove unused pages only after searching route registrations, internal links, compatibility redirects, external links and tests.
- Preserve direct-link access for title details, seasons, episodes and watch pages.
- Preserve or replace modal query states deliberately.
- Update page titles, not-found states, loading skeletons and error boundaries.
- Remove dead code only after confirming it is no longer used by the new route/component graph.
- Keep old Anime aliases working until the final Anime placement decision has been made.

**Stage 3 exit condition:** every route is accounted for as active, redirected, intentionally retired or deferred; all approved user journeys work in the imported theme.

### Stage 4 — final Anime platform decision (last)

Do not decide this during theme import. Once the theme and page cleanup are complete, compare the two options below.

**Option A — Anime joins the same frontend/platform**

Potential benefits:
- One app shell, search placement and navigation model.
- More consistent account/profile experience.
- Easier unified personal library and history UX.
- Shared design tokens and reusable page components.

Costs/risks:
- Route migration from `/anime` and compatibility aliases.
- Frontend bundle/dependency coupling.
- Anime route, API and deployment boundary changes if consolidation goes beyond the UI.
- Need to reconcile Anime-specific metadata and provider IDs with the shared app's data contracts.

**Option B — Anime stays separately deployed as it is today**

Potential benefits:
- Keeps the Anime catalogue/playback adapter and deployment independently changeable.
- Limits blast radius when Anime providers or player integrations change.
- Existing `ANIME_SERVICE` boundary and `/anime` public paths remain useful.
- The two apps can share a design language without forcing one runtime.

Costs/risks:
- Separate shell/navigation implementation can drift.
- Cross-app account/profile state requires a clear shared contract.
- Common UI components/tokens need deliberate sharing or duplication policy.
- Theme updates may need to be applied to two frontend bundles.

**Decision criteria**
- Does the imported theme require one React application/router, or can it be used by both builds?
- Can both frontends use a shared visual token/component package without coupling their release lifecycles?
- Does Anime need the same viewing-profile scoping as Movies/TV?
- Which Anime sync behaviours are actually implemented and verified?
- Does the playback worker need independent deployment/release controls?
- Can existing deep links remain stable?
- What does the user want the section switcher to represent: one platform with sections, or separate applications under one brand?

Record the selected option, rejected option, reasoning, route migration, deployment impact, data migration, rollback path and acceptance tests in a separate decision note. Until then, preserve the current separation and public paths.

---

## 12. Acceptance checklist before calling the UI rebuild complete

### Routes
- [ ] Every path in Section 3 is classified.
- [ ] Every intended route opens directly in a fresh browser tab.
- [ ] Refresh works on nested routes.
- [ ] Query-backed Movie/TV overlays work on refresh and browser back/forward.
- [ ] Old Anime aliases redirect correctly.
- [ ] Not-found routes show the correct shell and recovery action.
- [ ] No dynamic route captures a more specific route.

### Behaviour
- [ ] Search suggestions, filters, sort, reset and pagination work.
- [ ] Cards retain all approved actions.
- [ ] Details and episode navigation work.
- [ ] My List, likes and watched states survive the intended persistence lifecycle.
- [ ] Playback starts only through a valid available provider.
- [ ] Player error/retry and return behaviour work.
- [ ] Progress restore and writes are verified.
- [ ] Profile switching does not leak Movies/TV data between profiles.
- [ ] Anime storage/sync behaviour is confirmed against the actual Worker, not assumed from documentation.

### Theme quality
- [ ] No legacy CSS unintentionally leaks into new theme components.
- [ ] Fonts, icons, artwork and assets load.
- [ ] Responsive layouts are verified at phone, tablet, desktop and ultrawide widths.
- [ ] Keyboard and focus behaviour are verified.
- [ ] Loading, empty, disabled, error and success states have intentional styling.
- [ ] Reduced motion and contrast are acceptable.
- [ ] No demo routes or placeholder data remain unintentionally.

### Release safety
- [ ] Typecheck and tests pass.
- [ ] Production build passes.
- [ ] Route and integration smoke tests pass.
- [ ] Worker/API contracts remain valid.
- [ ] No secrets or provider tokens enter frontend bundles.
- [ ] No D1 migration is introduced solely to satisfy theme demo state.
- [ ] Staging verification is completed before any production release.

---

## 13. Important source files

| Subject | Source |
|---|---|
| Main route table and shell | `src/App.tsx` |
| Main entry/provider setup | `src/main.tsx` |
| Main architecture | `docs/ARCHITECTURE.md` |
| API contract | `docs/API_CONTRACT.md` |
| Main Worker | `worker/index.ts` |
| Auth routes | `worker/auth/routes.ts` |
| Viewing profiles | `worker/auth/profiles.ts` |
| Main account provider | `src/lib/AccountProvider.tsx` |
| Viewing profile selector | `src/components/ViewingProfileControl.tsx` |
| Profile manager | `src/pages/ViewingProfilesPage.tsx` |
| Movies home | `src/pages/MoviesHomePage.tsx` |
| Movies browse | `src/pages/MoviesBrowsePage.tsx` |
| Movies search | `src/pages/MoviesSearchPage.tsx` |
| Movies/TV library | `src/pages/MoviesLibraryPage.tsx` |
| Movie details | `src/components/TitleDetail.tsx` |
| TV details | `src/components/TvTitleDetail.tsx` |
| Shared Movies/TV list state | `src/lib/useMyList.tsx` |
| CineSrc player | `src/components/CineSrcEmbedPlayer.tsx` |
| Movie watch page | `src/pages/MoviesWatchPage.tsx` |
| TV watch page | `src/pages/MoviesTvWatchPage.tsx` |
| Anime route table/shell | `apps/anime/src/App.tsx` |
| Anime homepage | `apps/anime/src/pages/HomePage.tsx` |
| Anime search | `apps/anime/src/pages/SearchPage.tsx` |
| Anime browse | `apps/anime/src/pages/BrowsePage.tsx` |
| Anime seasonal | `apps/anime/src/pages/SeasonalPage.tsx` |
| Anime details | `apps/anime/src/pages/DetailPage.tsx` |
| Anime schedule | `apps/anime/src/pages/SchedulePage.tsx` |
| Anime watch | `apps/anime/src/pages/WatchGuidePage.tsx` |
| Anime history | `apps/anime/src/pages/HistoryPage.tsx` |
| Anime list/history storage | `apps/anime/src/lib/watchHistory.ts` |
| Anime player providers | `apps/anime/src/lib/playbackProviders.ts` |
| Anime Worker entry | `apps/anime/worker/index.ts` |
| AnimeSchedule adapter | `apps/anime/worker/animeschedule.ts` |
| AnimeParadise adapter | `apps/anime/worker/animeparadise.ts` |
| Miruro compatibility adapter | `apps/anime/worker/miruro.ts` |
| Unified media sync notes | `docs/UNIFIED_MEDIA_SYNC.md` |
| Sync implementation audit | `docs/SYNC_AUDIT_2026-11.md` |
| Profile boundary notes | `docs/PHASE_8_PROFILES.md` |
| Deployment | `docs/DEPLOYMENT.md` |

---

## 14. Current unresolved decisions

These are intentionally not decided by this baseline:

1. Which theme is being imported, and whether its components can be shared between the two current frontend builds.
2. Which pages should be visually replaced, merged or removed after the theme mapping.
3. Whether Movie and TV details should continue using query-backed overlays, standalone routes, or both.
4. Whether the top-level Movies/Anime navigation should become one unified shell.
5. Whether Anime remains a separate app/Worker or joins the same frontend/platform. This is the final architecture decision, not a prerequisite to importing the theme.
6. Whether the Anime player provider should change from the current ZokoAnime default to the previously discussed MegaVid default.
7. Whether Anime My List, History and progress are fully account-synchronized in the current deployed implementation. Source files and sync documentation disagree; verify before migrating or removing storage.
8. Whether YouTube should become a reachable top-level section or remain dormant.

**Current next action:** follow `docs/IMPLEMENTATION_PHASES.md`. Phase 1 establishes the unified shell and Browse entry points; Phase 2 migrates discovery/details/library data; Phase 3 completes the shared player, settings, hardening and release checks.
