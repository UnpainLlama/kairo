# Kairo

Kairo is a React, TypeScript, Vite and Cloudflare Workers media-discovery application for Anime, Movies and YouTube.

## Platform entry points

- **Kairo Center (`/`):** the platform homepage and entry point for the independent media sections.
- **Movies (`/movies`):** the root application's Movies and TV workspace.
- **Anime (`/anime`):** the separately deployed Anime application, forwarded through the root Worker's `ANIME_SERVICE` binding.

## Project areas

- **Anime:** a separate React/Vite application and Cloudflare Worker in `apps/anime/`, integrated at `/anime` through the main Kairo Worker's `ANIME_SERVICE` binding.
- **Movies:** TMDB-powered Movies and TV catalogue discovery/details, with **CineSrc as the only Movie and TV episode playback provider**.
- **YouTube:** public video/channel discovery, recommendations, watch history and Watch Later through the official YouTube Data API. The `/youtube/*` workspace is exposed only when `YOUTUBE_ENABLED=true` and the server-side `YOUTUBE_DATA_API_KEY` is configured.

## Movies and TV provider boundary

TMDB supplies Movies and TV discovery, search and metadata. The Movies home includes a New TV Shows rail for series whose first episode premiered in the previous 90 days. CineSrc is the sole Movie and TV episode playback provider, using `https://cinesrc.st/embed/movie/{tmdb_id}` for films and `https://cinesrc.st/embed/tv/{tmdb_id}?s={season}&e={episode}` for TV episodes.

There is no VidLink integration, alternate player, or Kairo-side stream extraction fallback. CineSrc manages source selection inside its iframe and does not require a Kairo Worker secret. See [docs/CINESRC_SETUP.md](docs/CINESRC_SETUP.md) and the [official CineSrc documentation](https://cinesrc.st/docs).

## Local development

Requirements: Node.js 22 and npm.

```bash
npm ci
npm run dev
```

Useful checks:

```bash
npm run typecheck
npm test
npm run build
```

Cloudflare environments, D1 migrations, Worker secrets and release gates are documented in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Start with [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the wider system design.

## Repository conventions

- Keep secrets in Cloudflare Worker secrets or local git-ignored files; never commit credentials.
- Keep migrations additive and versioned.
- Keep provider integrations behind their current domain boundaries.
- Retain automated tests and CI checks; remove scratch prototypes and one-off setup artifacts once superseded.
