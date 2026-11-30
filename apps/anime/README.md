# Kairo Anime

Independent React/Vite application and Cloudflare Worker for Kairo Anime.

## Kitsu catalogue and Cloudflare-only Miruro playback architecture

Kairo deploys the upstream Miruro API as its own Cloudflare Worker named `miruro-api`. The Anime Worker calls Miruro through a Cloudflare **Service Binding** named `MIRURO_API` for episode lookup and stream resolution. Catalogue search, discovery, seasonal browsing and title details use the public Kitsu JSON:API from the Anime Worker runtime. Requests are server-side; no browser-to-provider calls or VPS are used. The deployment disables the Miruro Worker’s `workers.dev` route, so the API is only reachable through the Service Binding.

The upstream project documents this deployment command:

```bash
wrangler deploy worker.js --name miruroapi
```

The upstream Worker source is vendored in [`apps/miruro-api`](../miruro-api/README.md), including its MIT license. Its declared API version is `2.3.2`. The Kairo workflow deploys this committed source as `miruro-api` and then deploys the Anime Worker; no runtime Git clone or external API URL is required. The later `v2.3.3` release added direct-embed routes to the Node API but did not include an updated Cloudflare Worker implementation, so it is not used as the Worker source.

### Automatic deployment

On merge to `main`, `.github/workflows/deploy-anime.yml`:

1. Deploys the committed, vendored Miruro Worker source to Cloudflare as `miruro-api`.
2. Deploys the Kairo Anime Worker.
3. Verifies Anime health and smoke-tests live Kitsu catalogue search.

Only the existing Cloudflare credentials are required in the GitHub `staging` environment:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

No `MIRURO_API_BASE` secret or provider hostname is required.

### Upstream Cloudflare Worker limitations

The upstream Cloudflare Worker implementation is explicitly marked **experimental**. Its release notes list search, suggestions, filter, collections, info, episodes, watch/stream, genres, tags, providers and health endpoints. The release notes say streaming requests may still be blocked and that edge-to-edge access overcoming Miruro's Cloudflare protection is not verified.

The Kairo adapter uses the endpoints available in that Worker release for episode lookup and stream resolution. Routes not included in that release (such as direct embeds, schedule, calendar, detailed characters/staff, relations and recommendations) remain unavailable rather than silently calling the public demo. The watch UI remains an episode guide until playback has been verified end to end.

## Independent cross-catalogue ID mapping

Kitsu remains the catalogue authority. Kitsu relationship mappings are preferred, and the Anime Worker calls the public ARM ID-mapping service only when one or more supported IDs are missing. ARM can supply AniList, MyAnimeList and AniDB IDs from the Kitsu ID without calling AniList GraphQL.

- Kitsu IDs remain the app's canonical record and route identifiers.
- AniList, MAL and AniDB IDs are optional external compatibility identifiers; they are never substituted for the Kitsu record ID.
- Kitsu-supplied mappings win. ARM fills only missing values.
- Positive ARM responses are cached at the Cloudflare edge for 24 hours; empty mapping results are cached for 6 hours. The Worker also coalesces concurrent lookups in the same isolate.
- ARM lookup failure is non-fatal. Kitsu detail data still loads, and the AniList-based Miruro episode guide remains unavailable only when no AniList compatibility ID can be resolved.
- No AniList catalogue or GraphQL request is made by this mapping path.

ARM is an external best-effort dependency, not a service hosted by Kairo. Its API documentation is at https://arm.haglund.dev/docs and its source project is https://github.com/BeeeQueue/arm-server.

## Playback migration status

AnimeParadise is the primary independent episode-list provider. It receives the Kitsu ID, fetches the Kitsu title, searches the AnimeParadise catalogue, and accepts only a high-confidence title match (with year validation when both sources publish a year). Episode IDs and playback lookup identifiers remain provider-native.

Miruro is retained as a compatibility fallback only. Its episode interface accepts AniList IDs, so Kairo passes a separately resolved AniList compatibility ID only after the independent provider fails to return a confident match. Kitsu IDs are never sent to Miruro as though they were AniList IDs.

The provider adapter uses Workers-native `fetch` and does not import the Node server layer from anime-sdk. The SDK's other providers (AllManga, AniNeko/Gogoanime and Anikoto) remain candidates for subsequent adapters after Cloudflare and live-service checks. MegaPlay is excluded because it relies on AniList. The deployment workflow probes AnimeParadise's live search/episode endpoints and tests the Kitsu-title episode route without making those external dependencies deployment blockers.

The Worker also exposes a provider-native HLS resolver at `/api/anime/stream?provider=animeparadise&kitsuId=<kitsu-id>&slug=<episode-uid>`, returning the HLS URL and subtitle tracks. Direct embed and M3U8 playback are still not enabled in the UI. This migration removes the episode-discovery dependency on AniList/Miruro where AnimeParadise has a confident match; an end-to-end player and HLS proxy still need a separate pass.

## Implemented catalogue

- Kitsu-backed search, discovery, seasonal browsing and title details through the Anime Worker; the browser calls only same-origin `/api/anime/*` endpoints.
- Search with pagination (Kitsu maximum page size 20), popularity/rating-ranked collections, upcoming/recent collections, genre/category filters and seasonal views.
- Kitsu IDs are used as catalogue/detail identifiers. Kitsu external mappings are retained separately; missing AniList, MAL and AniDB IDs are filled by ARM when available. The AniList ID is passed to Miruro only for episode and stream lookups.
- Common Anime model used by cards, discovery rails and details.
- Input validation, 12-second timeout, sanitized downstream errors and catalogue cache hints.
- Unit/contract tests for response normalization, service binding and invalid requests.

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

Vite runs at `http://localhost:5174`. Kitsu catalogue requests are made by the Anime Worker. To test episode lookup locally, run the vendored Miruro Worker in a separate Wrangler process and configure the local service binding.

## Deployment

The GitHub workflow tests Anime changes on pull requests. On merge to `main`, it deploys the vendored Miruro Worker and the separate Anime Worker, then smoke-tests live Kitsu catalogue search. Kairo remains on its own `kairo` Worker.
