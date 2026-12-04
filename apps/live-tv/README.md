# Kairo Live TV Worker

This is a dedicated Cloudflare Worker inside the Kairo repository. Kairo's root Worker forwards `/live-tv/*` and `/api/live-tv/*` requests to this Worker through a Cloudflare Service Binding.

## Route inventory

The pinned route map contains 491 entries across 31 regions: 447 enabled and 44 disabled. Of the enabled entries, 441 are direct resolver callbacks and six are menu/category routes. The inventory preserves the original resolver callback identifier so unported routes remain visible and can be prioritised. The Worker currently ports 60 resolver callbacks across 138 enabled channel entries. Public callbacks still requiring porting remain visible as `not_ported`; DRM-protected, account-gated and geographically restricted content is not bypassed.

The catalogue comes from Catch-up TV & More's public `dev` branch at commit `fb0aa6d933fc53ba62ffaf4d791b17113b1f2516`. See `THIRD_PARTY_NOTICES.md` and `LICENSE.txt`.

## API

- `GET /api/health` — Worker health and inventory counts
- `GET /api/live-tv/regions` — all region groups and counts
- `GET /api/live-tv/channels?region=fr&enabled=true` — filtered channels
- `GET /api/live-tv/channels?enabled=all` — full catalogue
- `GET /api/live-tv/channels/:region/:channelId` — one channel
- `GET /api/live-tv/adapters` — resolver callbacks and adapter coverage
- `GET /api/live-tv/check?cursor=0&limit=12` — bounded diagnostics; requires a temporary Bearer token

## Status checks

The diagnostics route only tries resolver adapters implemented in this Worker. Unsupported Kodi callbacks are returned as `not_ported`, and menu routes are returned as `menu`; neither is falsely reported as an HTTP failure. A playable manifest pass requires an HTTP 200 response and an HLS or DASH manifest. HTTP 403 is classified as a provider access-policy response, not a playable stream. Resolver-stage HTTP 403s are labelled `provider_restricted`; 403s returned by a resolved manifest endpoint are labelled `http_403`. Authentication, region restrictions and DRM requirements have their own explicit classifications; the Worker does not circumvent geographic, account, or provider restrictions. The checker stores only status, MIME type, provider name, and final hostname; it never returns full stream URLs or query tokens.

The diagnostics token is intended to be created temporarily by the deployment workflow and deleted after the test run. Do not set a permanent public diagnostics token.

## Local development

```sh
cd apps/live-tv
npm install
npm test
npm run typecheck
npx wrangler dev --config wrangler.jsonc
```
