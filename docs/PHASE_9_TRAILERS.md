# Phase 9 — trailer previews and grayscale refinement

## Scope

Add trailer discovery and preview playback to the Kairo Movies and TV detail experiences. Refine only the Movies interface styling; preserve the Kairo shell, Anime app, and full-colour film artwork.

## Trailer source and validation

- TMDB detail requests append `videos` for both Movie and TV records.
- Only YouTube `Trailer` and `Teaser` records with keys matching a strict URL-safe identifier pattern are exposed.
- Official trailers rank first, then trailers before teasers, then newest publication date.
- At most eight entries are returned per title.
- No arbitrary provider URL, third-party embed host, or unvalidated video key is accepted.
- Trailer previews are click-to-play. No iframe is created until the user selects a trailer.
- Playback uses YouTube's privacy-enhanced `youtube-nocookie.com` embed host; it is not used as the Movie/TV playback provider.
- The iframe is labelled, responsive 16:9, and loaded only after an explicit trailer selection.
- The modal dialog receives initial focus, closes on Escape, keeps Tab and Shift+Tab navigation inside the dialog, and restores focus to the trailer button that opened it.
- The dialog has a unique accessible heading, and its close control has a title-specific accessible name.

## UI

- Movie and TV detail views show a shared Trailers and Clips section when validated trailer metadata exists.
- A monochrome preview card and player frame match the existing grayscale Movies design.
- Artwork remains in its original colour.
- Focus-visible styling and reduced-motion handling are included.

## Boundaries

- CineSrc remains the exclusive Movie and TV playback provider.
- Trailer previews are promotional clips only and do not replace the watch routes or progress tracking.
- Anime and YouTube app experiences are not changed.
- No autoplay on page load or hover.

## Validation

- Shared mapper tests cover Movie/TV-identical ranking, teaser handling, malformed records, invalid YouTube keys, rejection of non-YouTube hosts, and the eight-item limit.
- Movie and TV provider tests continue to exercise the shared mapping through their detail responses.
- Full typecheck, unit tests, and build are required before merge.
- Real desktop/mobile keyboard and screen-reader checks, iframe privacy verification, and isolated local D1 / YouTube.js integration checks remain release acceptance work.
