# Kairo

Kairo is a React, TypeScript, Vite and Cloudflare Workers media-discovery application for Anime, Movies and YouTube.

## Project areas

- **Anime:** a separate React/Vite application and Cloudflare Worker in `apps/anime/`, integrated at `/anime` through the main Kairo Worker's `ANIME_SERVICE` binding.
- **Movies:** TMDB-powered catalogue search and details, with **CineSrc as the only movie playback provider**.
- **YouTube:** public video/channel discovery and the user's saved channel feed through the official YouTube Data API.

## Movie provider boundary

TMDB supplies Movies discovery, search, metadata and the numeric movie IDs used by Kairo. CineSrc is the sole Movie playback provider and is embedded through its documented iframe URL:

`https://cinesrc.st/embed/movie/{tmdb_id}`

There is no VidLink integration, alternate Movie player, or Kairo-side stream extraction fallback. CineSrc's iframe embed does not require a Kairo Worker secret. See [docs/CINESRC_SETUP.md](docs/CINESRC_SETUP.md) and the [official CineSrc documentation](https://cinesrc.st/docs).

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


## Live TV — 200 television-channel target

The Live TV target is 200 television channels. Radio stations and audio-only streams are excluded. See [the 200-channel lineup](apps/live-tv/LINEUP-200.md), [structured progress data](apps/live-tv/lineup-200.json), and [prioritised development queue](apps/live-tv/DEVELOPMENT-QUEUE.md). Diagnostic HTTP 200 does not establish actual playback or redistribution rights.
