# Kairo Anime

Independent React/Vite application and Cloudflare Worker for Kairo Anime.

## Implemented in the first Miruro slice

- A server-side Miruro adapter behind the Anime Worker. The browser only calls same-origin `/api/anime/*` endpoints.
- Search with pagination, browse collections and filters, seasonal lists, genres/tags, title details, relations, recommendations, schedule and episode-list discovery.
- A common AniList-style Anime model used by cards, discovery rails and detail pages.
- Input validation, fixed HTTPS upstream host, 12-second upstream timeout, safe provider error responses, and short public cache hints for catalogue responses.
- Unit/contract tests for response normalization, URL routing and invalid request handling.

## Deliberately not enabled yet

- The watch page currently exposes episode listings/provider groups only. It does not play HLS/M3U8 streams or embed a provider until the Cloudflare-compatible Miruro embed contract has been tested end to end.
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

## Deployment

The repository workflow `.github/workflows/deploy-anime.yml` tests this app on pull requests that change `apps/anime/**`. On merge to `main`, it builds and deploys only this app to the Worker named `anime`, then verifies `https://anime.unpainllama.workers.dev/api/health`.

No custom-domain route is configured yet. Kairo remains on its separate `kairo` Worker.
