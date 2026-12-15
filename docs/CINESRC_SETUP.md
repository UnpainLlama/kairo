# CineSrc Movie and TV playback

CineSrc is Kairo's **sole Movie and TV episode playback provider**. There is no VidLink integration, alternate
Movie player, or playback fallback.

TMDB supplies Movies and TV discovery, search, details, artwork, and metadata. CineSrc is the
playback provider, not Kairo's catalogue or metadata API. Movies use a TMDB movie ID; TV playback
uses a TMDB show ID together with season and episode numbers.

## Official embed

Official documentation: https://cinesrc.st/docs

Movie embed URL:

```text
https://cinesrc.st/embed/movie/{tmdb_id}
```

TV episode embed URL:

```text
https://cinesrc.st/embed/tv/{tmdb_id}?s={season_number}&e={episode_number}
```

Kairo builds the URL with these documented parameters:

- `autoplay=true`
- `back=close` — CineSrc sends `cinesrc:close` when its back control is used.
- `color=%23e5e5e5` — grayscale player accent.
- TV episodes also pass `s` and `e` for the requested season and episode, and enable `autonext=true`.

The documented iframe embed requires no CineSrc API key, no Worker secret, no Kairo playback
proxy and no direct-stream resolver.

## Kairo implementation

- `src/lib/moviePlayback.ts` validates a positive numeric TMDB ID and builds the embed URL.
- `src/components/CineSrcEmbedPlayer.tsx` renders the shared CineSrc iframe player.
- `src/pages/MoviesWatchPage.tsx` passes a TMDB movie ID for films.
- `src/pages/MoviesTvWatchPage.tsx` passes the TMDB show ID and season/episode numbers for TV.
- `src/lib/moviePlayback.ts` validates identifiers and builds both embed URL types.
- `src/lib/moviePlayback.test.ts` covers URL construction and invalid identifier rejection.
- Message handling verifies both the exact `https://cinesrc.st` origin and the active iframe
  source. Kairo handles player readiness/errors/close, progress messages and next-episode events.
- The provider owns the internal stream/source selection and title availability. Kairo does
  not scrape or extract stream URLs and does not silently switch to another movie provider.

## Troubleshooting

1. Open the generated CineSrc embed URL directly. If the title is unavailable there, Kairo
   cannot make it playable.
2. If the direct embed works but the iframe does not, inspect browser console errors and
   browser privacy/extension settings.
3. Use Kairo's player retry control for a transient iframe/player error. There is no alternate
   provider to switch to.
4. CineSrc's player and source availability are controlled by CineSrc. Check its current
   [documentation](https://cinesrc.st/docs) for changes to embed parameters or player events.
