# Live TV UI catalogue — extension guide

The Live TV UI is data-driven. It does not contain a fixed channel count, fixed category list, or per-channel React component.

## Current sources

- The channel catalogue and service endpoints are served by the Live TV Worker.
- Curated category targets and lineup classifications are maintained in `apps/live-tv/lineup-200.json` on the channel-development branch. The filename is a repository path, not a UI limit; the UI reads the target and categories from its contents.
- The UI consumes the same-origin `/api/live-tv/*` endpoints through the Kairo Worker Service Binding.

## Add a channel

1. Add the channel and region identity to `apps/live-tv/worker/catalogue.ts` on the backend branch. Use a stable `regionCode` and `id`.
2. Add or update its resolver adapter when it qualifies for implementation. Do not expose resolver URLs or provider tokens to the browser.
3. Add one lineup record with the same `regionCode` and `channelId` to one of:
   - `verifiedDiagnosticPass` for a current video-classified diagnostic PASS;
   - `portQueue` for PORT or BLOCKED candidates;
   - `reserves` for an unassigned successful candidate.
4. Set `primaryCategory` to an existing category key. The UI discovers the channel automatically, uses the channel API for its display name and country when available, and falls back to the lineup name for external candidates.

A PASS record must contain current diagnostic evidence and use `mediaKind: "video"`. An HTTP 200 alone is not playback verification. Keep `playerVerified` and `rightsReviewed` explicit.

## Add a category

Add a key and numeric target to the `categories` object in the lineup data, then assign channel records to that exact category name. The UI builds the category cards and filter options from these keys. Unknown categories use a generic TV icon; no component changes are required.

## Derived values

The UI derives total target from the sum of category targets, category progress from the PASS records, and player-verified count from their `playerVerified` values. Do not edit React code to adjust lineup totals. Keep the JSON's descriptive progress fields current for reports, but the UI does not rely on a fixed target or fixed-length channel array.

## Pagination and API

The channel list is fetched from `GET /api/live-tv/channels` in pages and continues until the API-reported total has been loaded. Do not add a separate browser URL for the dedicated Worker, and do not call the private diagnostics endpoint from the public UI. Use the same-origin `/api/live-tv/health`, `/api/live-tv/regions`, `/api/live-tv/channels`, and `/api/live-tv/adapters` endpoints.

Playback now uses the same-origin `POST /api/live-tv/playback/session` contract. The Worker resolves public adapters server-side, returns an encrypted short-lived playback ticket, and proxies the master HLS playlist, media segments and key resources under `/api/live-tv/playback/resource/*`. MP4 media is passed through with byte-range support. The browser never receives resolver source URLs or provider headers. HLS.js is loaded at a pinned version when native HLS is unavailable. DASH, DRM, authentication-gated and provider-restricted streams are not bypassed. Only current PASS entries enable Watch; the persistent player-verified count remains unchanged until a source is confirmed playing.
