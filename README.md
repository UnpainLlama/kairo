# KAIRO

KAIRO is a unified React, TypeScript, Vite and Cloudflare Workers media platform for Movies, TV and Anime. The public experience uses one global navigation, discovery flow, details system, Library, account area and shared Player entry point. Anime is a media type inside KAIRO, not a second public application.

## Platform architecture

- **Movies and TV:** TMDB supplies discovery, search, metadata and artwork. CineSrc is the playback provider for Movies and individual TV episodes.
- **Anime catalogue:** AnimeSchedule is the primary source for discovery, Browse, Search, title details, latest episodes and the weekly Schedule.
- **Anime playback:** the main KAIRO player selects ZokoAnime when a valid MyAnimeList identifier is available. AnimeParadise is the secondary sub-only HLS path when its independent media and episode mapping is available. Numeric legacy Kitsu watch IDs remain supported.
- **Anime service boundary:** the Anime Worker remains independently deployed and is called through the private `ANIME_SERVICE` Cloudflare Service Binding. The public KAIRO app forwards only same-origin `/api/anime/*` requests to it; legacy Anime browser routes redirect into KAIRO's canonical pages.
- **Personal data:** Movie/TV account and viewing-profile data retain their existing server-side scopes. Anime My List and watch history retain their existing device-local keys and formats; Phase 3 adds Anime resume/completion updates without moving those records into account storage.

The Anime Worker integration and provider notes are maintained in [apps/anime/README.md](apps/anime/README.md). The full route and phase contract is in [docs/IMPLEMENTATION_PHASES.md](docs/IMPLEMENTATION_PHASES.md).

## Main routes

| Experience | Route |
|---|---|
| Home | `/` |
| Browse | `/browse` |
| Search | `/search` |
| Anime Schedule | `/schedule` |
| Details | `/title/:mediaType/:externalId` |
| Movie player | `/watch/movie/:externalId` |
| TV player | `/watch/tv/:externalId/season/:seasonNumber/episode/:episodeNumber` |
| Anime player | `/watch/anime/:id/:episode` |
| Library | `/library` |
| Settings | `/settings` |
| Account | `/profile` |
| Viewing profiles | `/profiles` |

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

The Anime Worker has its own dependencies and scripts. Follow [apps/anime/README.md](apps/anime/README.md) when working on Anime provider adapters. Cloudflare environments, D1 migrations, Worker bindings and release gates are documented in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Start with [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the wider service design.

## Provider documentation

- [ZokoAnime embed documentation](https://zokoanime.video/docs) — first-party player embed contract.
- [AnimeParadise provider reference](https://anime-sdk.hexxt.dev/docs/providers/animeparadise/) — community-maintained technical reference, not first-party AnimeParadise API documentation.
- [CineSrc documentation](https://cinesrc.st/docs) — Movie/TV iframe player contract.

## Repository conventions

- Keep credentials in Cloudflare Worker secrets or local git-ignored files; never commit credentials.
- Keep migrations additive and versioned. Review target D1 state before applying them.
- Keep provider integrations behind their current service boundaries.
- Retain automated tests and CI checks.
- A green build does not mean a Worker or D1 database has been deployed. Staging and production releases are separate approval gates.
