# Phase 5 — CineSrc-only TV episode playback

## Scope

Add playback for individual TMDB TV episodes using CineSrc's documented iframe embed. Preserve
the Phase 4 show, season and episode detail pages and the Kairo Movies/Anime platform shell.

## User flow

1. Open a TV show and choose a season.
2. Open an episode detail page.
3. Select **Play episode** to open the deep-linked watch route:
   `/movies/tv/:externalId/season/:seasonNumber/episode/:episodeNumber/watch`.
4. CineSrc plays the selected episode inside Kairo's full-screen player. The player back control
   returns to the episode detail page.
5. When CineSrc reports an episode change, Kairo updates the route. For provider-internal
   navigation, the existing iframe remains mounted as required by CineSrc's event contract.

## Provider boundary and validation

- TMDB remains the catalogue and metadata provider; its numeric TV-show ID is passed to CineSrc.
- TV embeds use `https://cinesrc.st/embed/tv/{tmdb_id}?s={season}&e={episode}`.
- The URL builder validates a positive numeric TMDB ID and bounded non-negative integer season
  and episode numbers. Season zero remains valid for specials.
- The shared player accepts messages only from the exact CineSrc origin and the active iframe
  window. Episode-change message values are validated before route navigation.
- No alternate provider, stream extraction, server-side resolver, or playback proxy is added.
- No Worker route, D1 migration, account write, TV My List write or progress persistence is
  introduced. TV progress is reserved for Phase 6.

## Files

- `src/lib/moviePlayback.ts` and `src/lib/moviePlayback.test.ts`: official Movie and TV URL
  construction plus identifier validation tests.
- `src/lib/media.ts` and `src/lib/media.test.ts`: canonical TV episode watch route helper.
- `src/components/CineSrcEmbedPlayer.tsx`: shared iframe, origin/source checks and next-episode
  route synchronization.
- `src/pages/MoviesTvEpisodePage.tsx`: Play episode action.
- `src/pages/MoviesTvWatchPage.tsx`: watch route and episode metadata.
- `src/App.tsx`: watch route registration.
- `docs/CINESRC_SETUP.md`, `README.md` and `docs/PRODUCT_SPEC.md`: provider boundary.

## Explicitly deferred

- TV episode progress persistence and Continue Watching: Phase 6.
- TV My List/library writes: Phase 7.
- Profile PINs and multi-profile authorization: Phase 8.
- Trailer previews: Phase 9.
- No production or staging deployment is part of this phase.
