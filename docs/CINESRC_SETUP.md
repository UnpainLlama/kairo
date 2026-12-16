# CineSrc Movie and TV playback

CineSrc is Kairo's **sole playback provider** for Movies and individual TV episodes. There is no
VidLink integration, alternate player, provider switcher, playback proxy or direct-stream
fallback.

TMDB supplies discovery, search, show/movie metadata and numeric IDs. CineSrc supplies the
embedded playback experience; it does not replace Kairo's catalogue or metadata service.

## Official embed URLs

Official documentation: https://cinesrc.st/docs

Movie:

```text
https://cinesrc.st/embed/movie/{tmdb_id}
```

TV episode:

```text
https://cinesrc.st/embed/tv/{tmdb_id}?s={season}&e={episode}
```

Kairo builds both URLs with the documented parameters:

- `autoplay=true`
- `back=close` — CineSrc posts `cinesrc:close` when its back control is used.
- `color=%23e5e5e5` — grayscale player accent.
- TV season and episode are supplied as `s` and `e` query parameters.

Movie resume uses CineSrc's documented `t` parameter with `continueprompt=false`.
TV episode resume/progress persistence is intentionally not included in this phase.

The documented iframe embeds require no CineSrc API key, no Worker secret, no Kairo playback
proxy and no direct-stream resolver.

## Kairo implementation

- `src/lib/moviePlayback.ts` validates numeric TMDB IDs and builds Movie and TV episode URLs.
- `src/components/CineSrcEmbedPlayer.tsx` renders the shared full-screen CineSrc iframe.
- `src/components/MovieEmbedPlayer.tsx` preserves the Movie player interface using the shared
  component.
- `src/pages/MoviesWatchPage.tsx` loads Movie metadata and uses CineSrc.
- `src/pages/MoviesTvEpisodePage.tsx` presents episode metadata and the Play episode action.
- `src/pages/MoviesTvWatchPage.tsx` loads show/episode metadata and opens the CineSrc TV embed.
- `src/lib/moviePlayback.test.ts` covers Movie and TV URL construction and invalid identifiers.

Message handling verifies both the exact `https://cinesrc.st` origin and the active iframe
source. Kairo handles `cinesrc:ready`, `cinesrc:error` and `cinesrc:close`; Movie progress
events remain available to the existing Movie progress integration. For TV,
`cinesrc:nextepisode` updates the Kairo episode URL. When CineSrc reports
`internalNavigation=true`, Kairo preserves the active iframe instead of reloading it.

The provider owns stream/source selection and title availability. Kairo does not scrape or
extract stream URLs and does not silently switch providers.

## Troubleshooting

1. Open the generated CineSrc embed URL directly. If the title or episode is unavailable there,
   Kairo cannot make it playable.
2. If the direct embed works but the iframe does not, inspect browser console errors and browser
   privacy/extension settings.
3. Use Kairo's player retry control for a transient iframe/player error. There is no alternate
   provider to switch to.
4. CineSrc's player and source availability are controlled by CineSrc. Check its current
   [documentation](https://cinesrc.st/docs) for changes to embed parameters or player events.
