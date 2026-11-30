# Kairo Anime

The canonical browser entry point is `https://kairo.unpainllama.workers.dev/anime`. The frontend and API are served on the main Kairo origin through a Cloudflare Service Binding to this independently deployed Worker. The former `anime.unpainllama.workers.dev` UI hostname redirects to the integrated route; its health and API endpoints remain available for deployment diagnostics.

The Anime Worker remains an independently deployed React/Vite application and playback service. Its frontend is built with the `/anime/` asset base and React Router basename so deep links, assets and playback all stay under the Kairo domain.

## Catalogue and ID architecture

Kitsu is the catalogue authority. Search, discovery, seasonal browsing and title details use the Kitsu JSON:API from the Anime Worker. The browser calls only same-origin `/api/anime/*` routes.

- Kitsu IDs remain the canonical record and route identifiers.
- Kitsu relationship mappings are preferred. ARM (`arm.haglund.dev`) fills missing AniList, MyAnimeList and AniDB IDs using the Kitsu ID; it is not an AniList API client.
- AniList IDs are optional compatibility metadata, not catalogue IDs and not required for the default playback path.
- ARM failures are non-fatal. A Kitsu title can still be browsed and played through a provider that supports title matching.
- Positive ARM mappings are cached in the Worker isolate for 24 hours; empty results are cached for 6 hours. Successful ARM subrequests use Cloudflare's fetch cache for 6 hours, and non-success responses are not cached.

No AniList GraphQL or AniList catalogue request is made by the Kitsu + ARM path.

ARM documentation: https://arm.haglund.dev/docs  
ARM source: https://github.com/BeeeQueue/arm-server

## Playback architecture

### Default provider: AnimeParadise

The default playback adapter is `AnimeParadise` (`api.animeparadise.moe`), a separate content provider from the Kitsu catalogue. It does not require an AniList ID.

1. The Worker loads the Kitsu record using its canonical Kitsu ID.
2. It searches AnimeParadise using available English/preferred/romaji title variants.
3. It ranks candidates by normalized title similarity and uses release year and episode count as additional checks. Ambiguous low-confidence matches are rejected rather than silently selecting a different title.
4. AnimeParadise's native media ID and episode IDs are retained for episode and stream requests.
5. Stream URLs are resolved on demand. HLS manifests and media segments are requested through a same-origin Worker proxy restricted to HTTPS AnimeParadise hosts; this avoids exposing provider requests directly from the browser and prevents the proxy from becoming an arbitrary URL fetcher.

The watch page uses `hls.js` for browsers without native HLS support. Some provider streams may be short-lived or subject to upstream restrictions. CI has mocked adapter tests; the post-deployment diagnostic checks live episode lookup, stream resolution and retrieval of an HLS manifest for Naruto (Kitsu ID `11`) and Naruto: Shippuden (Kitsu ID `1555`). A successful manifest response is a useful availability check, not a guarantee that every segment will play on every network/device.

AnimeParadise SDK reference: https://github.com/hexxt-git/anime-sdk  
The upstream SDK documents the REST endpoints and notes that its signed stream links may be requester-IP-bound.

### Legacy Miruro deployment

The vendored Miruro Cloudflare Worker remains deployed behind a Cloudflare Service Binding named `MIRURO_API` for legacy compatibility. It is no longer the default playback provider.

The production diagnostic on 2026-11-30 showed both known AniList compatibility IDs (`20` and `1735`) failing through Miruro with HTTP 502; Miruro reported `All pipe methods failed: direct(Pipe request failed: 404)`. That is why the default path now uses AnimeParadise and provider-native IDs instead of depending on Miruro's AniList-ID lookup.

The Miruro Worker source is vendored in [`apps/miruro-api`](../miruro-api/README.md), including its MIT license. Its declared API version is `2.3.2`. It is still deployed by the Anime workflow, but not used for the default episode/stream routes.

## Deployment

`.github/workflows/deploy-anime.yml`:

1. Runs Anime Worker tests, typechecking and frontend build on pull requests.
2. On merge to `main`, deploys the vendored legacy Miruro Worker and the separate Anime Worker.
3. Verifies Anime Worker health and smoke-tests live Kitsu search, detail and seasonal routes.
4. Performs a non-blocking live AnimeParadise diagnostic for episode lookup, stream resolution and HLS manifest retrieval for Naruto and Naruto: Shippuden.

The GitHub `staging` environment requires these secrets:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`
- `ANIMESCHEDULE_API_TOKEN`

The deploy workflow uploads the AnimeSchedule token to the `anime` Worker as an encrypted Cloudflare secret. No `MIRURO_API_BASE` secret or provider hostname is required.

The `staging` GitHub environment also requires `ANIMESCHEDULE_API_TOKEN`. The Anime deployment uploads it to the `anime` Cloudflare Worker as an encrypted Worker secret; it is never stored in Wrangler vars or sent to the browser. The AnimeSchedule adapter is currently disabled by `ANIMESCHEDULE_CATALOGUE_ENABLED=false` until the intended catalogue use is cleared with AnimeSchedule. The existing Kitsu catalogue and AnimeParadise playback remain active.

## AnimeSchedule integration foundation

A server-side AnimeSchedule v3 adapter is available at `/api/animeschedule/*` for catalogue, detail, category and timetable contract testing. It requires the `ANIMESCHEDULE_API_TOKEN` Worker secret and the explicit `ANIMESCHEDULE_CATALOGUE_ENABLED=true` switch. The switch remains false by default; no frontend route uses AnimeSchedule yet. This avoids changing the live catalogue before its terms/permission review. The timetable adapter defaults to `Africa/Johannesburg` and preserves AnimeSchedule route slugs plus external AniList, MAL, AniDB and Kitsu IDs.

AnimeSchedule requires visible credit/link when its API is used. Add the attribution to the Anime UI before enabling the provider.

## Implemented catalogue

- Kitsu-backed search, discovery, seasonal browsing and title details through the Anime Worker.
- Pagination (Kitsu maximum page size 20), popularity/rating-ranked collections, upcoming/recent collections, genre/category filters and seasonal views.
- Optional AniList, MAL and AniDB compatibility IDs from Kitsu mappings and ARM fallback.
- AnimeParadise playback adapter with native provider IDs, episode listing, on-demand stream resolution and a restricted same-origin HLS proxy.
- Input validation, request timeouts, sanitized downstream errors and catalogue cache hints.
- Unit/contract tests for response normalization, Kitsu/ARM mapping, AnimeParadise title matching, episode lookup, stream resolution, HLS proxy rewriting and invalid requests.

## Current account boundary

Shared Kairo account/session and watch-history synchronization have not yet been connected. This app does not create a separate account system.

## Development

From this directory:

```bash
npm install
npm test
npm run build
npm run dev
```

Vite runs at `http://localhost:5174`. Provider calls are made by the Anime Worker. Run `npm run dev:worker` to test the Worker locally with Wrangler.

## Deployment

The GitHub workflow tests Anime changes on pull requests. On merge to `main`, it deploys the Anime Worker and legacy Miruro Worker, then runs catalogue and non-blocking playback smoke tests. Kairo remains on its own `kairo` Worker.
