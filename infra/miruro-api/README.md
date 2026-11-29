# Self-hosted Miruro API

This deployment runs the upstream Miruro API as a Docker service on your VPS. It does not call or depend on `https://mirurotvapi.vercel.app/api`.

The source is pinned to the upstream `v2.3.3` release tag of [`Shineii86/MiruroAPI`](https://github.com/Shineii86/MiruroAPI). The upstream project documents standalone Node.js and Docker deployment. Its Cloudflare Worker implementation is marked experimental and its streaming paths are not guaranteed, so this Compose setup uses the full Node.js/Express server.

## Requirements

- A Linux VPS with Docker Engine and the Docker Compose plugin
- A DNS hostname with an A/AAAA record pointing to the VPS
- Inbound TCP ports 80 and 443 available for Caddy to issue and renew HTTPS certificates
- At least 1 GB RAM recommended if you also plan to run a browser-based FlareSolverr fallback

## Deploy

From the Kairo repository on the VPS:

```bash
cd infra/miruro-api
cp .env.example .env
```

Edit `.env` and set `MIRURO_DOMAIN` to the DNS hostname pointing at this VPS. Keep `MIRURO_ALLOWED_ORIGINS` restricted to the Anime app's browser origin.

Start the stack:

```bash
docker compose up -d --build
docker compose ps
docker compose logs -f miruro-api
```

Caddy terminates HTTPS on ports 80/443 and forwards requests to the API container on the private Compose network. Port 3000 is not published to the public internet.

Verify the deployment:

```bash
curl --fail https://${MIRURO_DOMAIN}/api/health
curl --fail "https://${MIRURO_DOMAIN}/api/search?query=naruto&page=1&per_page=3"
```

The first Docker build downloads the upstream source at the pinned tag and builds its supplied Dockerfile.

## Connect Kairo Anime

In the GitHub repository, open **Settings → Environments → staging → Environment secrets** and add:

- `MIRURO_API_BASE`: `https://${MIRURO_DOMAIN}/api`

The existing Anime deploy workflow uses that value to configure the `anime` Cloudflare Worker and then runs a live search smoke test. Do not set it to the public Vercel demo.

For manual setup from `apps/anime`:

```bash
npx wrangler secret put MIRURO_API_BASE --config wrangler.jsonc
```

Enter the self-hosted HTTPS URL ending in `/api`.

## Streaming note

The Miruro API provides metadata, episode lists, direct embed metadata and upstream streaming resolution. Keep M3U8/watch resolution on this VPS-hosted API rather than moving the full Miruro service into a Cloudflare Worker. The upstream project explicitly marks its Worker implementation experimental and says streaming there is not guaranteed.

The Compose file leaves `FLARESOLVERR_URL` unset by default. The upstream API documents FlareSolverr as an optional self-hosted fallback for Cloudflare challenges. Only enable it after running FlareSolverr and setting a reachable URL in `.env`. Never expose the FlareSolverr control port publicly.

## Operations

```bash
docker compose pull
docker compose up -d --build
docker compose logs --tail=200 miruro-api
docker compose down
```

The API uses in-memory caching, so cache contents reset when the container restarts. No database volume is required.
