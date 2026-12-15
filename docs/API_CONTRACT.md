# Kairo API contract

The root Kairo Worker serves platform, account, Movies and YouTube endpoints. Anime has a separate API namespace and Worker; it is forwarded through a Cloudflare Service Binding and documented in [apps/anime/README.md](../apps/anime/README.md).

## Root Worker endpoints

All root API endpoints are same-origin under `/api`. JSON responses use the standard success/error envelope implemented in `worker/index.ts`.

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/health` | Main Kairo Worker liveness |
| GET | `/api/ready` | Main Kairo D1 and schema readiness |
| GET | `/api/v1/platform/sections` | Public, read-only section registry with Movies catalogue, Anime service, and YouTube feature/key status |
| GET | `/api/v1/me` | Current signed-in account |
| POST | `/api/v1/auth/logout` | Revoke current session |
| GET | `/api/v1/movies/discover` | Provider-backed Movies discovery |
| GET | `/api/v1/media/discover` | Unified TMDB Movies/TV discovery, including `kind=new_shows` for recently premiered TV series |
| GET | `/api/v1/movies/search` | Provider-backed Movies search |
| GET | `/api/v1/movies/genres` | Movies genre metadata |
| GET | `/api/v1/movies/:externalId` | Movie details |
| GET | `/api/v1/movies/catalogue/search` | Search the locally ingested Movies catalogue |
| POST | `/api/v1/movies/ingest` | Bounded, admin-only Movie catalogue ingestion |
| POST | `/api/v1/movies/ingest/:externalId` | Admin-only Movie detail ingestion |
| GET/POST/DELETE | `/api/v1/me/movies/library` | Account-scoped Movies list |
| GET/POST/DELETE | `/api/v1/me/movies/progress` | Account-scoped Movie playback progress |
| GET/POST | `/api/v1/me/tv/progress` | Read and save account-scoped TV episode playback progress |
| DELETE | `/api/v1/me/tv/progress/:showId/:seasonNumber/:episodeNumber` | Permanently delete one TV episode's progress |
| POST | `/api/v1/me/tv/progress/:showId/:seasonNumber/:episodeNumber/dismiss` | Hide one episode from Continue Watching without deleting its progress |
| GET/POST | `/api/v1/youtube/*` | YouTube discovery and connected feed endpoints (when enabled) |

Authentication routes are registered by `worker/auth/routes.ts`; YouTube routes are registered by `worker/youtube`. Refer to those route modules for exact method, payload and validation contracts.

## Anime endpoints

The root Worker forwards these paths without implementing Anime business logic:

- `/anime` and `/anime/*` — Anime React application and its assets/routes.
- `/api/anime` and `/api/anime/*` — Anime API.

The destination is the dedicated Worker configured as `ANIME_SERVICE` in the root `wrangler.jsonc`. Its endpoint contracts and provider boundaries are documented in [apps/anime/README.md](../apps/anime/README.md).

## Shared response and safety rules

- `/api/v1/platform/sections` is public and read-only. It reports Movies, Anime and YouTube section states separately from provider/service readiness and never returns credentials. YouTube is available only when `YOUTUBE_ENABLED=true` and the server-side `YOUTUBE_DATA_API_KEY` is configured.
- `/api/v1/media/discover?type=tv&kind=new_shows&page=1` returns TV series with first-air dates in the previous 90 days, newest first. `type=all` also resolves this kind to TV only.
- `MOVIES_SECTION_ENABLED` and `ANIME_SECTION_ENABLED` are platform section switches; they are independent of `MOVIES_TMDB_ENABLED` and `MOVIES_TMDB_TERMS_APPROVED`.
- Disabled Movies and Anime sections are rejected by their respective root Worker API/proxy boundaries. A provider outage does not automatically disable the other section or Kairo Center.

- Validate and bound every externally supplied ID, query value and pagination parameter.
- Use parameterized SQL for all D1 queries.
- Do not return provider credentials, tokens, stack traces or internal configuration.
- Account-owned data must be scoped to the authenticated server-side session.
- Movie and TV episode playback use CineSrc iframes; the root Worker does not resolve or proxy media streams.
- TV progress is stored separately from movie progress and keyed by show, season and episode.
- Anime playback is owned and validated by the Anime Worker.
