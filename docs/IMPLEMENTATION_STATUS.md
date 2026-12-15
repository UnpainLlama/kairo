# Implementation status

Last reviewed: 2026-12-15.

## Application split

- The root Kairo app owns Movies, account/authentication and YouTube platform services.
- The dedicated Anime app lives in `apps/anime` and owns the complete Anime UI and backend.
- The root Worker exposes Anime at the Kairo origin by forwarding `/anime/*` and `/api/anime/*` through `ANIME_SERVICE`.
- The legacy root Anime UI and root Anime catalogue/episode/playback backend are retired by the cleanup branch. The standalone Anime application and its independent deployment workflow are retained.
- Existing Anime-related D1 migrations are retained for compatibility and data preservation. They are not a reason to keep the old root API implementation.

## Platform entry points (2026-12-15 implementation branch)

- `/` is Kairo Center; the existing Movies homepage is served at `/movies`.
- Existing `/movies/*` detail, library, browse and playback routes remain under the Movies section.
- `/anime` remains the independently deployed Anime app behind the root `ANIME_SERVICE` binding.
- `/api/v1/platform/sections` reports Movies, Anime and YouTube section states and provider/service readiness. The root `/settings` route now has Account and Sections views.
- This implementation does not claim combined cross-device Anime activity: the current Anime app's watch history and My List remain browser-local pending a separate account-sync implementation.

## Main Kairo

- Movies and TV frontend routes and the shared TMDB catalogue API remain in the root application.
- The Movies home includes a New TV Shows rail backed by TMDB first-air dates from the previous 90 days; the paginated browse page reuses existing TV details, seasons and episode routes.
- CineSrc remains the only Movie and TV episode playback integration.
- Account identity, Google OAuth and session handling remain in the root Worker.
- YouTube backend modules and their feature flags remain in the root Worker. Its existing Feed, Search, Creators, Recommendations, Watch, History and Watch Later pages are routed under `/youtube/*` and only appear when the section registry reports the feature enabled with its server-side API key configured.
- Production Anime is intentionally disabled until a dedicated production Anime Worker and `ANIME_SERVICE` binding are provisioned; staging remains independently deployed.
- Root readiness checks the Kairo account and Movies schema; Anime health and API smoke checks are performed against the dedicated Anime Worker through its Service Binding.

## Anime

- Source of truth: `apps/anime/src` and `apps/anime/worker`.
- Public route: `/anime` on the Kairo origin.
- Dedicated Worker and legacy compatibility Worker are deployed by `.github/workflows/deploy-anime.yml`.
- The root deploy workflow checks the Anime Service Binding and its API after deploying Kairo.
- Provider architecture, setup, health response and playback details are documented in `apps/anime/README.md`.

## Verification

The repository's GitHub Actions previously reported successful main Kairo and Anime deployment workflows on 2026-12-03 before this cleanup. The cleanup branch must pass the root typecheck, tests, build, and the integrated Anime smoke checks before merging.
