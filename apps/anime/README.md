# Kairo Anime

Independent React/Vite application and Cloudflare Worker for Kairo Anime.

## Miruro API architecture

Kairo Anime does **not** use the public `mirurotvapi.vercel.app` demo. Run your own Miruro API instance and configure the Anime Worker to call that instance.

The upstream project documents a standalone Node.js/Express server and Docker deployment. Its Cloudflare Worker variant is experimental; the upstream README says streaming through it is not guaranteed. Kairo's self-host instructions therefore use Docker on a VPS, with Caddy providing HTTPS in front of the API.

Deployment files are in [`infra/miruro-api`](../../infra/miruro-api/README.md). They build the upstream [`Shineii86/MiruroAPI`](https://github.com/Shineii86/MiruroAPI) source at the pinned `v2.3.3` release tag.

### Connect the Anime Worker

Set the `MIRURO_API_BASE` **secret** in the GitHub `staging` environment to your self-hosted HTTPS API base, including `/api`, for example:

```text
https://anime-api.example.com/api
```

The Anime deployment workflow writes this secret into the `anime` Cloudflare Worker, then runs a live search smoke test. The Worker accepts only HTTPS origins and no longer contains a default provider hostname.

For a manual Worker configuration:

```bash
cd apps/anime
npx wrangler secret put MIRURO_API_BASE --config wrangler.jsonc
```

Enter the full self-hosted base URL when prompted.

## Implemented in the catalogue slice

- A server-side Miruro adapter behind the Anime Worker. The browser only calls same-origin `/api/anime/*` endpoints.
- Search with pagination, browse collections and filters, seasonal lists, genres/tags, title details, relations, recommendations, schedule and episode-list discovery.
- A common AniList-style Anime model used by cards, discovery rails and detail pages.
- Input validation, operator-configured HTTPS upstream origin, 12-second timeout, safe provider error responses, and short public cache hints for catalogue responses.
- Unit/contract tests for response normalization, URL routing and invalid request handling.

## Current playback and account boundaries

- The watch page currently exposes episode listings/provider groups only. It does not yet play HLS/M3U8 streams or embed a provider. The API deployment supports upstream stream/embed routes, but the end-to-end player and provider-origin validation still need to be implemented and tested.
- M3U8 resolution should remain on the VPS-hosted API; the Cloudflare Worker should proxy catalogue data and compatible embed metadata only.
- Character/staff detail pages, comparison UI, calendar UI and statistics UI are still follow-on work.
- Shared Kairo account/session and watch-history synchronization have not yet been connected. This app does not create a separate account system.

## Development

From this directory:

```bash
npm install
npm test
npm run build
npm run dev
```

Vite runs at `http://localhost:5174`. The Worker runtime can be tested after building:

```bash
npm run dev:worker
```

For local Worker testing, provide `MIRURO_API_BASE` through a local `.dev.vars` file. Do not commit that file.

## Deployment

The repository workflow `.github/workflows/deploy-anime.yml` tests this app on pull requests that change `apps/anime/**`. On merge to `main`, it requires the `staging` GitHub environment's Cloudflare credentials and `MIRURO_API_BASE`, deploys only the Worker named `anime`, injects the self-hosted API URL as a Worker secret, and checks health plus live search.

No custom-domain route is configured for the Anime app yet. Kairo remains on its separate `kairo` Worker.
