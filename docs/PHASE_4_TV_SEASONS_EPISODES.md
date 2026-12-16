# Phase 4 — TV seasons and episodes

**Branch:** `phase-4/tv-seasons-episodes`  
**Parent:** Phase 3 unified Movies and TV catalogue  
**Baseline:** merged Phase 3 `main` at `30393db8287d818abbc300fe0682c54c39abdbb7`

## What this phase introduces

- Worker endpoints for TV season metadata and a specific episode's metadata.
- Use of the existing cached TMDB media provider/service season and episode methods.
- Season cards and a season selector on the TV show detail page.
- A responsive season screen with an ordered episode list, episode stills, air dates, runtimes and summaries.
- Direct deep links to season and episode detail screens.
- An episode detail screen with synopsis, cast/crew metadata and previous/next episode navigation within the selected season.
- Shared URL builders and unit tests for season and episode paths.

## Routes

- `GET /api/v1/media/tv/:externalId/season/:seasonNumber`
- `GET /api/v1/media/tv/:externalId/season/:seasonNumber/episode/:episodeNumber`
- `/movies/tv/:externalId/season/:seasonNumber`
- `/movies/tv/:externalId/season/:seasonNumber/episode/:episodeNumber`

## Boundaries

- The existing TMDB credential, provider-terms gate, response cache and typed metadata mapping are reused.
- No D1 migrations or watch-progress persistence are introduced.
- No CineSrc iframe/player or playback URL is introduced. Episode play is Phase 5.
- No TV My List persistence or unified library writes are introduced. Those remain Phase 7.
- The outer Kairo shell, Movies/Anime switcher, Anime app/Worker and Movie playback are unchanged.
- New Movies styles remain `.nf`-scoped and grayscale/Noir.

## Verification

The existing TMDB provider tests cover TV season mapping, episode ordering, individual episode metadata and invalid identifiers. The new media URL helper tests cover direct season and episode deep links. GitHub Actions runs typecheck, tests and build for this PR.