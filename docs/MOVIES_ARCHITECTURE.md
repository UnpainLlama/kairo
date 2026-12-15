# Kairo Movies and TV: catalogue foundation

Movies is a standalone product domain. It does not depend on Anime's `anime`, `episodes`,
`user_library`, `watch_progress`, AniList, Jikan, HiAnime, or anime episode/playback routes.
Only shared account identity and low-level application infrastructure may be reused.

## Current foundation

- D1 migration: `0012_movies_catalogue.sql`.
- Persisted Movie catalogue contracts and adapter: `worker/movies/types.ts` and `worker/movies/providers/tmdb.ts`.
- Shared Movies/TV metadata contract and TMDB adapter: `worker/media/types.ts` and `worker/media/providers/tmdb.ts`.
- Shared metadata adapter tests: `worker/media/providers/tmdb.test.ts`.
- Sole playback integration: `src/lib/moviePlayback.ts` and `src/components/CineSrcEmbedPlayer.tsx` (CineSrc).
- Cached request orchestration: `worker/movies/service.ts`.
- D1 upsert and local search: `worker/movies/repository.ts`.
- API routes: `worker/index.ts` under `/api/v1/movies/*`.
- Repository/service tests: `worker/movies/repository.test.ts` and `worker/movies/service.test.ts`.

The migration adds canonical movie records, namespaced external IDs, genres, credits,
a standalone user movie library, and country-scoped availability offers. A movie remains
globally discoverable even if it has no availability offers for a user's country.

## Provider boundaries

### Catalogue and metadata

The shared `MediaCatalogProvider` contract covers Movies and TV discovery, search, detail
lookups, genres, seasons, and episodes. The TMDB adapter supports:

- trending today and this week;
- popular, top-rated, upcoming, now-playing, airing-today and currently-airing lists;
- a **New TV Shows** discovery query for series whose first-air date falls within the previous
  90 days, ordered newest first (this is a show premiere date, not a new-season date);
- search and year/genre/original-language filters;
- movie and TV details, external IMDb IDs, genres, production countries, languages, cast and crew;
- TV season and episode metadata.

The adapter deliberately omits region/watch-region filters from catalogue calls. Locale is
only used to select display language and does not limit which countries' films are listed.

TMDB's developer API is free for non-commercial use with attribution. The project owner
confirmed on 2026-11-13 that Kairo is a personal, non-commercial website. Kairo's `/about`
page displays a TMDB logo and the required notice:
"This product uses the TMDB API but is not endorsed or certified by TMDB."
The adapter's `termsVerified` flag records that approval. Keep staging enabled for this
personal-use scope; do not enable commercial or revenue-generating use without a separate
TMDB commercial licence.

The TMDB Read Access Token must be stored as a Cloudflare Worker secret named
`TMDB_ACCESS_TOKEN`. It must never be shipped to the React client.

### Playback

CineSrc is Kairo's **only Movie and TV episode playback provider**. Movie pages use
`https://cinesrc.st/embed/movie/{tmdb_id}`; TV episode pages use
`https://cinesrc.st/embed/tv/{tmdb_id}?s={season}&e={episode}`. Kairo passes the numeric TMDB
identifier returned by the catalogue and does not extract stream URLs. TV playback enables
autonext. The shared player accepts messages only from `https://cinesrc.st` and the active iframe.

There is no VidLink integration, alternate Movie player, source switcher, or Kairo-side
stream resolver. CineSrc manages the sources and availability inside its own player. The
documented iframe integration requires no CineSrc API key and no Kairo Worker proxy or
secret. CineSrc supplies playback only; it does not replace the TMDB discovery/search and
metadata adapter described above. See [CineSrc setup](CINESRC_SETUP.md) and
[the official CineSrc docs](https://cinesrc.st/docs).

### Availability

Availability is not catalogue membership and is not playback. An availability offer records
the selected region, service, monetisation type, format/quality, price/currency, and an outbound
service URL. It never stores a stream URL.

`MovieAvailabilityProvider` is the extension point for JustWatch or another contracted
availability service. JustWatch's Content Partner API requires a concluded partner contract
and partner token, and its partner docs require JustWatch-branded links next to availability
integrations. No JustWatch adapter is enabled until Kairo has partner access and the live
response schema/contract has been reviewed.

## Global search and ingestion

The Movie catalogue and shared Movies/TV metadata APIs expose:

- `GET /api/v1/movies/discover?kind=trending_week&page=1` for the persisted Movie catalogue's provider-backed discovery.
- `GET /api/v1/media/discover?type=tv&kind=new_shows&page=1` for New TV Shows (first-air dates within the previous 90 days, newest first).
- `GET /api/v1/movies/search?q=dune&page=1` for provider-backed global search.
- `GET /api/v1/movies/genres?language=en-US` for genre metadata.
- `GET /api/v1/movies/:externalId` for detail metadata.
- `GET /api/v1/movies/catalogue/search?q=dune` for the locally ingested D1 catalogue.
- `POST /api/v1/movies/ingest` for a bounded, admin-only page ingestion (one page, capped at page 10).
- `POST /api/v1/movies/ingest/:externalId` for admin-only detail ingestion including genres and credits.

The provider service uses short-lived KV/memory caching, provider timeouts and stale-on-error
responses. Global catalogue endpoints omit country/watch-region filters. Country is relevant
only to the separate availability data, not catalogue visibility.

All provider endpoints require the server-side Wrangler vars
`MOVIES_TMDB_ENABLED=true` and `MOVIES_TMDB_TERMS_APPROVED=true`. Staging opts in to
read-only TMDB discovery/search; local development and production remain off by default.
The separate `MOVIES_INGESTION_ENABLED` flag remains false in every environment and also
requires an authenticated Kairo administrator session. The adapter is not activated by
simply supplying a TMDB token.

The initial ingestion operation is deliberately incremental: one selected discovery page
per request, and one detail record per request. It is not a TMDB database mirror or unbounded
background crawler. Search itself is live and cached; it does not silently persist search
results. This keeps provider retention and data-licence review separate from read-only search.

## TV show My List

TV show watchlist, watched and favorite state is stored separately from movie library refs
in `user_tv_show_library_refs`. This is intentional: TMDB movie and TV IDs occupy separate
namespaces and can share the same numeric value. The TV list uses the authenticated account
when signed in and an isolated browser-storage namespace for guests.

- `GET /api/v1/me/tv/library` reads the signed-in account's TV show list.
- `POST /api/v1/me/tv/library` adds or updates watchlist, watched and favorite state.
- `DELETE /api/v1/me/tv/library/:providerId/:externalId` removes one TV show reference.
- Display metadata remains provider-backed and is cached in the user's browser; it is not
  copied into the account library table.
- The existing `/movies/library` route and My List navigation destination include both
  movies and TV shows. No separate Series workspace or navigation item is added.

## Unified Movies and TV library

The existing `/movies/library` page presents saved Movies and TV shows in one mixed grid.
Items are ordered by their most recent library or playback update and retain their
media-type-specific detail and playback actions. Movie playback progress remains available
on Movie cards; TV episode progress continues to use the existing episode-level Continue
Watching rail. The media identity includes type, provider and external ID, so a Movie and
TV show with the same TMDB numeric ID remain separate items.

## Persistence rules

- Generate Kairo-owned IDs for `movies.id`; do not use a bare provider ID as the primary key.
- Store provider identifiers only in `movie_external_ids`, namespaced by provider.
- Keep movie user-library state in `user_movie_library`; do not reuse Anime's library table.
- Availability rows are region-scoped. They must never determine whether the movie appears
  in global search or discovery.
- Do not bulk-import or persist provider payloads until the provider's current licence and
  retention terms have been reviewed for Kairo's intended use.
- Do not treat metadata or availability links as authorisation to play a movie.

## Noir frontend

The Movies and TV workspace is routed independently in `src/App.tsx`:

- `/movies`: cinematic Noir home with a featured backdrop and horizontal rails for trending, popular, top-rated, upcoming and now-playing titles, plus a New TV Shows rail when the filter is All or TV.
- `/movies/browse/new-shows?type=tv`: paginated TV series that first aired within the previous 90 days; selecting a card opens the existing TMDB show details, seasons and episodes, with CineSrc used for episode playback.
- `/movies/browse/:category`: paginated collections, including genre-specific discovery.
- `/movies/search?q=...`: global movie search results.
- `/movies/:externalId`: movie details, cast, crew and genre links.

The Movies workspace reuses Kairo's existing fixed navigation rail, persistent search bar,
menu popover and mobile navigation. Only their context-specific destinations and labels
change while the user is in Movies. The shared search component switches to the Movies
search API and never calls the Anime catalogue in Movies mode. Movie cards and all page
types use the independent Movies API contracts in `src/lib/movies.ts`.

## Current boundary

The Movies/TV catalogue API and frontend are independent of Anime and YouTube. TMDB remains
the catalogue/discovery and metadata source; CineSrc is the single Movie and TV episode playback
provider. The player embeds CineSrc directly using a TMDB movie ID or TV show ID plus
season/episode numbers, with no alternate provider or stream extraction fallback. Staging's TMDB discovery opt-in remains subject to the owner's
confirmed personal, non-commercial use and TMDB attribution; production stays disabled until
separately approved. Movie ingestion remains disabled pending a separate review of durable
metadata retention.
