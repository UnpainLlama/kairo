# Implementation status

Last reviewed: 2026-12-03.

## Application split

- The root Kairo app owns Movies, account/authentication and YouTube platform services.
- The dedicated Anime app lives in `apps/anime` and owns the complete Anime UI and backend.
- The root Worker exposes Anime at the Kairo origin by forwarding `/anime/*` and `/api/anime/*` through `ANIME_SERVICE`.
- The legacy root Anime UI and root Anime catalogue/episode/playback backend are retired by the cleanup branch. The standalone Anime application and its independent deployment workflow are retained.
- Existing Anime-related D1 migrations are retained for compatibility and data preservation. They are not a reason to keep the old root API implementation.

## Main Kairo

- Movies frontend routes and TMDB catalogue API remain in the root application.
- CineSrc remains the only Movie playback integration.
- Account identity, Google OAuth and session handling remain in the root Worker.
- YouTube backend modules and their feature flags remain in the root Worker.
- Root readiness checks the Kairo account and Movies schema; Anime health and API smoke checks are performed against the dedicated Anime Worker through its Service Binding.

## Anime

- Source of truth: `apps/anime/src` and `apps/anime/worker`.
- Public route: `/anime` on the Kairo origin.
- Dedicated Worker and legacy compatibility Worker are deployed by `.github/workflows/deploy-anime.yml`.
- The root deploy workflow checks the Anime Service Binding and its API after deploying Kairo.
- Provider architecture, setup, health response and playback details are documented in `apps/anime/README.md`.

## Verification

The repository's GitHub Actions previously reported successful main Kairo and Anime deployment workflows on 2026-12-03 before this cleanup. The cleanup branch must pass the root typecheck, tests, build, and the integrated Anime smoke checks before merging.
