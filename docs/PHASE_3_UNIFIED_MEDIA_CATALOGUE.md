# Phase 3 — Unified Movies and TV catalogue

**Branch:** `phase-3/unified-movies-tv-catalogue`  
**Parent:** Phase 2 platform shell guardrails  
**Baseline:** Kairo `main` at `51c58571b6294a842721859143fb4ea9173b2f04`

## What this phase introduces

- One shared media contract for Movie and TV Show summaries, detail metadata, genres and pagination.
- A stable identity tuple of `mediaType + providerId + externalId`, preventing TMDB Movie and TV IDs from colliding.
- A server-side TMDB adapter that handles Movie and TV endpoints, combines `type=all` discovery and search, maps type-specific genres and keeps future-date handling explicit.
- A cached media catalogue service using Kairo's existing response cache.
- Hono catalogue routes:
  - `GET /api/v1/media/discover?type=all|movie|tv`
  - `GET /api/v1/media/search?type=all|movie|tv`
  - `GET /api/v1/media/genres?type=movie|tv`
  - `GET /api/v1/media/:mediaType/:externalId`
- A shared Movie/TV card, rail, grid and media-type filter.
- Separate Movies and TV Shows browse destinations, a combined New & Popular destination, combined search suggestions and results, and a unified Home feed.
- A TV show metadata/deep-link detail page. Season and episode navigation is intentionally Phase 4.

## Route and compatibility behavior

The Movies-section navigation now targets Home, TV Shows, Movies, New & Popular and My List. The `/movies` route is a dedicated Movie browse page; `/tv-shows` is a dedicated TV browse page. `/new-and-popular` uses the combined catalogue. `/my-list` is the canonical list destination, with `/movies/library` redirecting there.

The existing Movie detail and CineSrc Movie watch routes remain available. TV show cards use a media-type-specific deep link at `/movies/tv/:externalId`. The old `/movies/browse/:category` routes remain available as compatibility routes.

## Boundaries and deferred work

- Existing `/api/v1/movies/*` endpoints remain in place.
- New media catalogue APIs use the existing server-only `TMDB_ACCESS_TOKEN`, `MOVIES_TMDB_ENABLED` and `MOVIES_TMDB_TERMS_APPROVED` gates plus Kairo's cache.
- No D1 schema or migration changes are made.
- No TV My List persistence, profile ownership, episode progress, or playback changes are made.
- CineSrc Movie playback is unchanged. TV episode playback remains Phase 5.
- Anime files, service bindings, Worker proxy routes, and the Movies/Anime section switcher are not changed.
- Movies-specific styles stay inside the existing `.nf` namespace.

## Verification

The repository pull-request workflow runs `npm run typecheck`, `npm test` and `npm run build`. This documentation does not assert those checks have passed; check the GitHub Actions run attached to the Phase 3 pull request.