# Phase 7 — unified Movies + TV My List

## Scope

Phase 7 extends the existing Movies library into a single typed library for TMDB Movies and TV shows. Both media types support Watchlist, Watched and Favorite states. The Kairo shell, Movies/Anime switcher, Movies progress flow, TV episode progress flow and separate Anime Worker remain intact.

## Identity and migration

The D1 table `user_movie_library_refs` now carries an explicit `media_type` value (`movie` or `tv`). The primary key is `user_id + media_type + provider_id + external_id`; this is required because numeric Movie and TV identifiers are separate TMDB namespaces and can overlap.

Migration `0016_unified_media_library.sql` rebuilds the library table and copies every existing row as `media_type='movie'`. Existing user Movies lists are preserved. The Worker readiness check also verifies the `media_type` column before reporting the D1 schema as ready. The new local-storage reader similarly treats entries without a `mediaType` property as Movies so existing guest and account browser caches remain readable.

## Persistence and API

- Signed-in users read/write the unified library through `GET/POST /api/v1/me/media/library`.
- A single title can be removed with `DELETE /api/v1/me/media/library/:mediaType/:providerId/:externalId`.
- All account rows are scoped by the authenticated server-side user ID. Writes/deletes validate the request Origin, provider, media type, TMDB identifier, status, favorite flag and optional rating.
- Guest entries remain browser-local. Guest and account storage scopes remain isolated.
- The existing `/api/v1/me/movies/library` routes remain as Movie-only compatibility endpoints. Their writes and deletes explicitly use `media_type='movie'`.

## User interface

- Movie and TV cards expose the same Add/Remove from My List and Favorite actions.
- The Home hero My List action is available for both Movies and TV.
- TV show detail modals expose Add to My List, Favorite and Mark as watched actions alongside Browse episodes.
- The My List page loads both Movies and TV metadata, supports the shared All, Continue Watching, My List, Watched and Liked filters, and shows the TV episode Continue Watching rail in its Continue Watching view.
- Movie progress remains independent from library status. Removing a title from My List does not delete its playback history. TV episode progress remains keyed by show, season and episode.

## Validation

Run:

```sh
npm run typecheck
npm test
npm run build
```

Focused tests cover unified library payload validation, guest/account isolation, legacy Movie cache compatibility, media-type identity collisions and explicit removal.

## Explicitly deferred

Multiple viewing profiles and securely hashed profile PINs remain Phase 8. Trailer previews remain Phase 9. Anime remains a separate app and Worker. No Cloudflare deployment is part of this pull request.
