# Kairo

Kairo is a React, TypeScript, Vite and Cloudflare Workers media-discovery application for Anime, Movies and YouTube.

## Project areas

- **Anime:** a separate React/Vite application and Cloudflare Worker in `apps/anime/`, integrated at `/anime` through the main Kairo Worker's `ANIME_SERVICE` binding.
- **Movies:** TMDB-powered catalogue search and details, with **CineSrc as the only movie and TV-episode playback provider**.
- **YouTube:** public video/channel discovery and the user's saved channel feed through the official YouTube Data API.

## Playback provider boundary

TMDB supplies Movies and TV discovery, search, metadata, and numeric identifiers. CineSrc is Kairo's sole playback provider for both Movies and individual TV episodes:

- Movie: `https://cinesrc.st/embed/movie/{tmdb_id}`
- TV episode: `https://cinesrc.st/embed/tv/{tmdb_id}?s={season}&e={episode}`

There is no VidLink integration, alternate player, Kairo-side stream extraction, or playback proxy. CineSrc's documented iframe embeds do not require a Kairo Worker secret. TV episode progress persistence is a separate later phase. See [docs/CINESRC_SETUP.md](docs/CINESRC_SETUP.md) and the [official CineSrc documentation](https://cinesrc.st/docs).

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
