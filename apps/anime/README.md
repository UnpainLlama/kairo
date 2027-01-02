# Kairo Anime

The canonical browser entry point is https://kairo.unpainllama.workers.dev/anime. The frontend and API are served on the main Kairo origin through a Cloudflare Service Binding to the independently deployed anime Worker. The former anime.unpainllama.workers.dev UI hostname redirects to the integrated route; its health and API endpoints remain available for deployment diagnostics.

The Anime Worker is a React/Vite application and playback service. Its frontend is built with the /anime/ asset base and React Router basename so deep links, assets and playback stay under the Kairo domain.

## Catalogue architecture

AnimeSchedule is the primary catalogue provider for homepage discovery, search, browse, seasonal pages, title details and the weekly airing schedule. All provider requests are made by the Anime Worker; the browser only calls same-origin /api/anime/* routes.

- AnimeSchedule route slugs are the canonical catalogue IDs and frontend detail/watch route IDs.
- AnimeSchedule route slugs remain the only canonical KAIRO title IDs. MyAnimeList, AniDB and Kitsu references are optional external metadata. AnimeSchedule also exposes a legacy Miruro-compatible numeric mapping; KAIRO stores it as `miruroId` and never queries the AniList API.
- Kitsu endpoints remain available for legacy numeric routes and fallback compatibility. The current frontend does not depend on Kitsu numeric IDs for AnimeSchedule title detail or playback.
- The AnimeSchedule API adapter supports paginated catalogue queries, slug-based detail, category discovery and weekly timetable queries.
- AnimeSchedule v3 does not document `countryOfOrigin` on its Anime object. KAIRO makes no AniList or other catalogue-origin lookup. Unknown origin is allowed; records are excluded only when AnimeSchedule explicitly marks them as donghua or supplies an explicit non-Japanese origin value. This is not a guarantee that every title with unknown origin is Japanese.
- The same explicit-only origin policy is applied to catalogue, search, browse, detail and latest-episode routes. AnimeSchedule is the source of truth; there is no external country cross-check.
- The homepage's **Latest Episodes** section reads AnimeSchedule's separate `/timetables/sub` and `/timetables/dub` feeds. It keeps already-aired episodes from the most recent 21 days, orders newest first, removes duplicates, and exposes separate Sub and Dub views. The feed includes 12 cards per page, episode numbers, relative release age and format/year/rating metadata when supplied by the source, plus previous/next pagination.
- Latest Sub and Dub feeds come from AnimeSchedule. Dub cards open playback when the title has a MyAnimeList mapping; without one they open the anime details page.
- The weekly timetable defaults to Africa/Johannesburg. The schedule page supports All, Sub and Dub views and renders release times in South African time.
- The app includes visible AnimeSchedule attribution linking to https://animeschedule.net.

AnimeSchedule v3 documentation: https://animeschedule.net/api/v3/documentation  
Anime endpoints and data objects: https://animeschedule.net/api/v3/documentation/anime

## Artwork

AnimeSchedule imageVersionRoute is the preferred poster source. KAIRO appends that route to the documented AnimeSchedule image CDN base:
https://img.animeschedule.net/production/assets/public/img/

When an AnimeSchedule poster is missing, the Anime Worker uses the existing KAIRO TMDB title-matching artwork provider as a fallback. For the homepage featured hero, KAIRO calls a dedicated hero endpoint that always replaces the backdrop with the confident TMDB backdrop match; it never uses an AnimeSchedule banner or poster as the hero background. If TMDB cannot confidently match a backdrop or the TMDB secret is unavailable, the hero renders without a backdrop. The matcher compares title variants and release year and rejects weak matches. Artwork lookup results are cached for six hours in the Worker isolate.

Configure TMDB directly as a Cloudflare Worker secret on the anime Worker:

    cd apps/anime
    npx wrangler secret put TMDB_ACCESS_TOKEN --config wrangler.jsonc

Paste the TMDB API Read Access Token when Wrangler prompts for it. Do not add this secret to wrangler.jsonc vars, the React app, GitHub source files or a commit. The Anime Worker health response reports only whether TMDB_ACCESS_TOKEN is configured; it never returns the secret. A missing TMDB token does not block AnimeSchedule catalogue requests.

## Title language

AnimeSchedule is asked for English names first. KAIRO selects `names.english`, then `names.romaji`, then the provider's preferred title; `names.native` is retained as the secondary Japanese label. The API's separate top-level `title` field is not assumed to be English. This ordering applies to catalogue results, title details, latest episodes and the weekly timetable.

## Playback and episode metadata architecture

### Primary player: ZokoAnime

ZokoAnime is the primary MAL-based iframe player. AnimeSchedule supplies the cross-service `websites.mal` mapping, and KAIRO constructs the documented `/stream/mal/{malId}/{episode}/{sub|hsub|dub}` iframe URL only when the user presses Play. The iframe is hosted on ZokoAnime; KAIRO does not proxy its stream.

The player accepts Sub, HSub and Dub tracks, custom accent color and autoplay parameters. KAIRO listens for its documented `progress`, `complete` and `error` postMessage events, validates the event origin and iframe source, and uses valid progress updates for local watch history. When parent-page auto-next is enabled, KAIRO advances on the documented `complete` event or on an `ended` event that echoes `auto_next`.

ZokoAnime embed reference: https://zokoanime.video/docs

The embed supports `color`, `autoplay`, `muted`, `time`, `resume`, `asi`/`autoskip` and `autonext` query parameters. KAIRO uses the documented `time`/`resume` controls for resume behaviour, `asi` for optional intro/outro skipping, and `autonext` for parent-page episode navigation. The parent handles the documented `complete` event, or an `ended` event that echoes `auto_next`; the iframe does not navigate KAIRO's route itself.

### Episode metadata and artwork: AniZip first, Tenrai fallback

The Worker first calls AniZip's public `/mappings?anilist_id={id}` endpoint using AnimeSchedule's AniList mapping (the existing `miruroId` field); when that mapping is unavailable, it uses `/mappings?mal_id={id}`. AniZip supplies episode numbers, English/Japanese titles, descriptions, air dates and individual episode images where its upstream sources have them. Responses are cached for six hours and normalized into KAIRO's episode model.

If AniZip has no episode list, KAIRO calls Tenrai's public, Jikan-compatible `/v1/anime/{malId}/episodes?page={page}` endpoint. Tenrai contributes titles, synopsis, dates, scores, runtime and episode images where available. AnimeParadise episode IDs are matched by episode number separately and are never confused with AniZip/Tenrai metadata IDs. If neither metadata provider returns episodes, AnimeParadise's episode list is used; if that is also unavailable, AnimeSchedule's episode count creates numbered entries so ZokoAnime can still be opened by MAL ID.

AniZip API: https://api.ani.zip/mappings?mal_id=1  
AniZip API implementation reference: https://github.com/az4if/Anilink  
Tenrai API documentation: https://api.tenrai.org/documentation  
Tenrai changelog: https://api.tenrai.org/changelog

### Secondary player: AnimeParadise

AnimeParadise (api.animeparadise.moe) remains an optional subtitle-only playback fallback. There is no first-party public developer reference located for this integration; the linked anime-sdk documentation is a community-maintained implementation reference, not an official AnimeParadise specification.

1. The Worker searches AnimeParadise using English, Romaji and native title variants and checks release year and episode count where known.
2. Ambiguous low-confidence matches are rejected rather than silently selecting a sequel or special.
3. The AnimeParadise native media ID and episode IDs are kept separate from MAL episode numbers.
4. Stream URLs are resolved on demand because the returned signed token is short-lived and documented by the community SDK reference as IP-bound. HLS manifests and media segments are requested through a same-origin Worker proxy restricted to HTTPS AnimeParadise hosts. The `/ep/:uid` response also includes external subtitle metadata (`subData`); KAIRO accepts HTTPS VTT tracks only and passes them to the HLS player. Requests include the provider site's Referer header. The manifest exposes an adaptive quality ladder; HLS.js is preferred when Media Source Extensions are supported so the user can choose Auto or a rendition. Native HLS is the fallback for browsers without HLS.js support. External VTT subtitle URLs are validated against the AnimeParadise HTTPS host allowlist and routed through the same-origin proxy so the provider Referer and CORS handling are consistent.

Legacy numeric Kitsu routes remain supported for compatibility. The watch page uses HLS.js when Media Source Extensions are supported and falls back to native HLS where they are not. Signed streams may be short-lived or subject to upstream restrictions.

AnimeParadise community SDK reference: https://anime-sdk.hexxt.dev/docs/providers/animeparadise/ (source: https://github.com/hexxt-git/anime-sdk)

### Legacy Miruro deployment

The vendored Miruro Worker remains deployed behind the MIRURO_API Service Binding for legacy compatibility. It is not the default catalogue or playback provider.

The Miruro source is vendored in apps/miruro-api, including its MIT license. Its 12 pipe providers require a numeric identity field in their upstream request contract. KAIRO obtains the compatibility mapping from the AnimeSchedule `websites.aniList` field, exposes it internally as `miruroId`, and translates it to MiruroAPI’s legacy `anilistId` parameter only at the service-binding boundary. KAIRO does not call `graphql.anilist.co`, use AniList for catalogue records, or expose AniList as the user-facing identity. A Miruro deployment without that AnimeSchedule mapping cannot resolve the 12 pipe providers. ZokoAnime is the separate MAL-based iframe player.

## Worker secrets and deployment

The GitHub staging environment requires:

- CLOUDFLARE_API_TOKEN
- CLOUDFLARE_ACCOUNT_ID
- ANIMESCHEDULE_API_TOKEN

The Anime deployment workflow uploads ANIMESCHEDULE_API_TOKEN to the anime Worker as an encrypted Cloudflare secret. The Wrangler variable ANIMESCHEDULE_CATALOGUE_ENABLED=true enables the AnimeSchedule-backed frontend routes in this branch.

TMDB_ACCESS_TOKEN is configured separately on the Cloudflare anime Worker using the Wrangler command above. It is intentionally not required by GitHub Actions; TMDB fallback is optional and fails open when the secret is absent.

The Anime Worker workflow runs adapter tests, typechecking and build checks, then on deployment verifies health, AnimeSchedule catalogue/detail/timetable and Sub/Dub latest-episode routes, the TMDB-only hero endpoint, Tenrai episode metadata and the AnimeParadise fallback path. The main KAIRO Worker redirects legacy /anime/* browser routes into the unified platform and forwards only /api/anime/* Service Binding routes to this internal Anime Worker. It no longer serves the standalone Anime watch shell.

## API terms and data handling

KAIRO requests normal catalogue pages and timetable data as users browse; it does not run a bulk ingestion or mirror job and does not expose an API-wide scraping route. Responses are cached briefly in the Worker for routine operation. Keep AnimeSchedule's application token private, respect documented rate limits and review AnimeSchedule's current API Terms of Use before commercial use or any systematic catalogue replication.

## Development

From this directory:

    npm install
    npm test
    npm run build
    npm run dev

Vite runs at http://localhost:5174. Provider calls are made by the Anime Worker. Run npm run dev:worker to test the Worker locally with Wrangler.
