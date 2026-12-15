# Kairo architecture

Kairo is deployed as one public site with separate application Workers behind it. The root Kairo Worker owns the platform shell and non-Anime services. Anime is a dedicated application and Worker; it is not duplicated inside the root application.

## Deployment layout

```text
Browser
  |
  | https://kairo.unpainllama.workers.dev/
  v
Main Kairo Worker (wrangler.jsonc, worker/index.ts)
  |-- Root React app (src/)
  |-- Movies API, account/authentication, YouTube services
  |
  |-- /anime/* ------+
  |-- /api/anime/* -+--> ANIME_SERVICE Cloudflare Service Binding
                         |
                         v
                   Anime Worker (apps/anime/)
                     |-- React UI (apps/anime/src/)
                     |-- Anime API and providers (apps/anime/worker/)
                     |-- MIRURO_API Service Binding
                         |
                         v
                   Vendored compatibility Worker (apps/miruro-api/)
```

The user-facing Anime application is served at `/anime` on the Kairo origin. The root Worker forwards `/anime/*` and `/api/anime/*` to the dedicated Anime Worker. The root Worker does not implement Anime catalogue, detail, episode, history, or playback features.

## Platform entry points

- `/` is the Kairo Center and must remain renderable even when a media section is disabled or unavailable.
- `/movies` owns the Movies homepage; all existing `/movies/*` detail, browse, library and playback routes remain within the Movies domain.
- `/anime` remains a separately deployed application behind `ANIME_SERVICE`.
- `/profile` and `/settings` are root-owned global account destinations.
- The public section registry at `/api/v1/platform/sections` reports Movies, Anime and YouTube section enablement separately from catalogue/service availability. It does not expose provider credentials.
- YouTube UI routes (`/youtube`, `/youtube/search`, `/youtube/channels`, `/youtube/recommendations`, `/youtube/watch/:videoId`, `/youtube/history`, `/youtube/watch-later`) are served by the root app only when the YouTube feature flag and server-side Data API key are configured. Disabled direct visits show an availability page rather than redirecting to Kairo Center.
- Production Anime remains explicitly disabled until its own production Worker and Service Binding have been provisioned; do not point the production Kairo Worker at the staging Anime Worker.

## Application ownership

| Area | Owning code | Responsibility |
|---|---|---|
| Main Kairo frontend | `src/` | Movies workspace, account pages, shared platform shell |
| Main Kairo backend | `worker/` | Movies APIs, identity/session endpoints, YouTube endpoints, Anime request forwarding |
| Anime frontend | `apps/anime/src/` | All Anime pages, navigation, watch history UI and playback interface |
| Anime backend | `apps/anime/worker/` | AnimeSchedule catalogue, metadata, episode discovery, artwork and playback adapters |
| Legacy Anime compatibility | `apps/miruro-api/` | Service-bound compatibility layer used only by the Anime Worker |

Do not add Anime catalogue or playback endpoints back into the root Worker. New Anime features belong in `apps/anime`.

## Service boundaries

- The root Worker keeps the `ANIME_SERVICE` binding and only forwards Anime UI/API requests.
- The Anime Worker keeps its own Wrangler config, build, test suite, health endpoint and deployment workflow.
- The Anime Worker may call the legacy Miruro compatibility Worker through `MIRURO_API`; that dependency does not make Miruro the active Kairo Anime frontend or catalogue.
- Movies APIs and data types remain under `worker/movies`. CineSrc is the only Movie playback embed.
- Shared identity/session endpoints remain in the root Worker. The standalone Anime app currently manages its own local Anime list/history as implemented in `apps/anime/src/lib/watchHistory.ts`.
- Historical D1 migrations are retained. Removing unused root Anime routes does not drop existing database tables or delete user data.

## Main Kairo code boundaries

- `src/pages`, `src/components`, and `src/lib` own the root app's Movies and platform UI.
- `worker/movies` owns Movie provider contracts, catalogue service and persistence.
- `worker/auth` owns account identity, OAuth and session behavior.
- `worker/youtube` owns YouTube API endpoints and account-linked channel functionality.
- `worker/cache.ts` and `worker/errors.ts` provide provider-neutral primitives for platform services.

## Security and reliability

- Keep credentials in Cloudflare Worker secrets or GitHub Actions secrets, never in browser bundles.
- Authenticate and authorize account-owned operations using the server-side session; never trust a client-supplied account ID.
- Validate request parameters and use parameterized SQL.
- Keep third-party media playback within the owning provider's approved integration; do not extract protected streams or bypass access controls.
- Keep provider timeouts and bounded retries so one upstream service cannot take down unrelated application areas.
