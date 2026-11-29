# Kairo Anime

This is the independently buildable Anime application and Cloudflare Worker planned for the Kairo Anime extraction.

## Current scope

- Separate React/Vite frontend and TypeScript Worker entry point.
- Separate Wrangler configuration targeting the Worker name `anime`.
- Static assets served by the Anime Worker with SPA fallback.
- `GET /api/health` liveness endpoint.
- Same-origin client API boundary at `/api/anime/*`.
- Miruro API base configured as a non-secret Worker variable.

The API adapter is intentionally not connected yet. Until the next integration step, unimplemented `/api/*` paths return HTTP 501. No Kairo production routes are changed by this app.

## Local development

From this directory:

```bash
npm install
npm run dev
```

Vite serves the frontend at `http://localhost:5174`. To run the built static application through the Worker runtime:

```bash
npm run dev:worker
```

## Staging deployment

```bash
npm install
npm run deploy:staging
```

This deploys only the Worker named `anime` to `https://anime.unpainllama.workers.dev`. Its runtime `APP_ENV` remains `staging` for now. It does not configure custom-domain routes or alter the existing Kairo Worker.

## Automatic deployment

The repository workflow `.github/workflows/deploy-anime.yml` verifies this app on pull requests that change `apps/anime/**`. After those changes are merged to `main`, it builds and deploys only this app to the Worker named `anime`, then checks `https://anime.unpainllama.workers.dev/api/health`. It uses the GitHub Actions `staging` environment and requires `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` there. The workflow can also be started manually from GitHub Actions. The main Kairo deploy workflow remains separate.

## Planned routing

The later domain-routing step will direct Anime page paths (including `/anime/*`, `/search`, `/browse/*` and `/watch/*`) to this Worker, while shared Kairo account endpoints continue to be served by the existing Kairo Worker. Do not configure these routes until the Anime API, frontend and account integration have passed staging checks.

## Shared account boundary

Kairo remains the owner of sign-in, session validation and user-owned watch history. This application must use the same-origin Kairo endpoints once routed on the shared Kairo hostname. It must not create a second account database or a second session-cookie system.
