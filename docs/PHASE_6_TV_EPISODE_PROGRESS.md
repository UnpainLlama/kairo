# Phase 6 — TV episode playback progress

## Scope

Phase 6 adds episode-specific Continue Watching and resume support for the Movies + TV catalogue. Episode identity is the compound key `providerId + externalId + seasonNumber + episodeNumber`; a show-level record is never used as a substitute for a particular episode.

The playback provider remains CineSrc. Kairo does not resolve, proxy, extract, or store media streams.

## Persistence

- Signed-in progress is stored in D1 in `user_tv_episode_watch_progress`, with every read, write and delete scoped to the authenticated session's server-side user ID.
- Guest progress is stored only in browser-local storage under the guest scope.
- Signed-in progress also has an account-scoped browser cache. When the browser and D1 have different event timestamps, the newest event wins and the local copy is reconciled to D1 when possible.
- The composite primary key keeps different seasons and episodes separate. Progress is bounded and validated before D1 writes.

Apply migration `0015_tv_episode_watch_progress.sql` before deploying the Worker revision. The readiness endpoint includes the new table and reports the schema as not ready until the migration has been applied.

## Playback lifecycle

CineSrc `cinesrc:timeupdate`, `cinesrc:pause` and `cinesrc:ended` messages update the active episode. Browser `pagehide` and visibility changes flush the latest event. Browser writes are throttled to roughly five seconds during playback; account API writes are throttled to roughly fifteen seconds, with pause/end/unload events flushed immediately.

A resumed episode uses CineSrc's documented `t` timestamp and `continueprompt=false` URL parameters. Completed episodes are not resumed from the prior position.

CineSrc's `cinesrc:nextepisode` event is validated and saves the previous episode before the watch route changes. Internal provider navigation keeps the active iframe mounted as required by the embed contract.

## User interface

- The Home page shows TV episode Continue Watching when the catalogue filter is `tv` or `all`; Movie Continue Watching remains on its existing code path.
- TV title cards open a URL-backed detail overlay with the same modal pattern as Movie titles. The direct `/movies/tv/:externalId` route remains available for shared links and new tabs.
- TV show details expose a direct Browse episodes action. Episode progress cards show the episode and season/episode number with a grayscale progress bar.

## API

- `GET /api/v1/me/tv/episodes/progress` returns the most recent 100 rows for the signed-in account.
- `GET /api/v1/me/tv/episodes/progress?providerId=tmdb&externalId=...&seasonNumber=...&episodeNumber=...` reads one episode.
- `POST /api/v1/me/tv/episodes/progress` validates and upserts one episode position; an older event timestamp cannot overwrite a newer row.
- `DELETE /api/v1/me/tv/episodes/progress/:providerId/:externalId/:seasonNumber/:episodeNumber` removes one episode position.

Guest data never reaches the account API. The API accepts TMDB identifiers only and validates season, episode, duration, position and timestamp bounds.

## Validation

Run:

```sh
npm run typecheck
npm test
npm run build
```

Relevant focused tests cover progress input validation, browser storage isolation, per-episode identity, completion normalization and CineSrc resume URL generation.

## Explicitly deferred

TV My List writes remain Phase 7. Multiple viewing profiles and PINs remain Phase 8. Anime remains a separately deployed application and Worker. No Cloudflare migration or deployment is performed by this phase's pull request.
