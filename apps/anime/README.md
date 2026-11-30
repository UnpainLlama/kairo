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

1. Clones the pinned Miruro API release and verifies its commit.
2. Deploys `worker.js` to Cloudflare as `miruro-api`.
3. Deploys the Kairo Anime Worker.
4. Verifies Anime health and smoke-tests search through the service binding.

Only the existing Cloudflare credentials are required in the GitHub `staging` environment:

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

No `MIRURO_API_BASE` secret or provider hostname is required.

### Upstream Cloudflare Worker limitations

The upstream Cloudflare Worker implementation is explicitly marked **experimental**. Its release notes list search, suggestions, filter, collections, info, episodes, watch/stream, genres, tags, providers and health endpoints. The release notes say streaming requests may still be blocked and that edge-to-edge access overcoming Miruro's Cloudflare protection is not verified.

The Kairo adapter uses the endpoints available in that Worker release. Routes not included in that release (such as direct embeds, schedule, calendar, detailed characters/staff, relations and recommendations) return a clear not-available response rather than silently calling the public demo. The watch UI remains an episode guide until playback has been verified against the deployed Worker.

## Implemented catalogue

- Kitsu-backed search, discovery, seasonal browsing and title details through the Anime Worker; the browser calls only same-origin `/api/anime/*` endpoints.
- Search with pagination (Kitsu maximum page size 20), popularity/rating-ranked collections, upcoming/recent collections, genre/category filters and seasonal views.
- Kitsu IDs are used as catalogue/detail identifiers. The adapter includes AniList mappings when available; the mapping is retained separately as `anilistId` and passed to Miruro only for episode and stream lookups.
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

Vite runs at `http://localhost:5174`. To test the Anime Worker locally, run the Miruro Worker in a separate Wrangler process as the upstream docs describe, then use Wrangler's local service-binding configuration or test the deployed binding.

## Deployment

The GitHub workflow tests Anime changes on pull requests. On merge to `main`, it deploys the vendored Miruro Worker and the separate Anime Worker, then smoke-tests live Kitsu catalogue search. Kairo remains on its own `kairo` Worker.
