# Kairo Live TV Worker

This is a dedicated Cloudflare Worker inside the Kairo repository. Kairo's root Worker forwards `/live-tv/*` and `/api/live-tv/*` requests to this Worker through a Cloudflare Service Binding.

## Route inventory

The pinned Catch-up TV & More route map contains 491 entries across 31 regions. Kairo adds one French-language Nickelodeon channel from the separate IPTV playlist source, bringing the live-TV inventory to 492 entries: 448 enabled and 44 disabled. Of the enabled entries, 442 are direct resolver callbacks and six are menu/category routes. The inventory preserves the original Kodi resolver callback identifier so unported routes remain visible and can be prioritised. The Worker currently implements 102 resolver callbacks covering 230 enabled catalogue entries. The latest completed 4 December 2026 staging scan (run 47341963577 at 13:18:41.405 UTC) checked all 447 entries from the pinned Catch-up TV & More catalogue and returned 74 video-classified HTTP 200 results. That scan predates the separate Nickelodeon France addition; its HLS manifest and first media segment are probed in pull-request CI. Within the first 80 selected channels, 69 still return HTTP 200: 68 HLS and one DASH (TV7 Colmar). Eleven selected channels returned HTTP 403: LRT PLIUS and ten Rai services. RT remains an unassigned video reserve. The browser player supports HLS and MP4, not DASH; therefore only 68 of the first 80 are currently format-compatible at the diagnostic stage. Real-player verification is still zero. Radio/audio-only services are excluded; DRM-protected, account-gated and geographically restricted content is not bypassed.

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

## Staging acceptance snapshot (2026-12-04)

At PR head `440be1eb15f85f4391d1398ec31740d446a85659`, the staging workflow checked all 447 enabled entries successfully. The full route-by-route JSON and CSV are attached to PR #125 as the `kairo-live-tv-catalogue-check` Actions artifact.

| Diagnostic result | Entries |
| --- | ---: |
| HTTP 200 HLS/DASH manifests | 47 |
| HTTP 200 non-manifest streams (Rai MP4) | 10 |
| Resolver extraction errors | 2 |
| Manifest HTTP 403 | 34 |
| Resolver-stage provider-restricted HTTP 403 | 24 |
| Other upstream HTTP errors | 19 |
| Region-restricted | 1 |
| Authentication required | 1 |
| Not ported direct routes | 303 |
| Menu routes | 6 |
| **Total checked** | **447** |

The 447-entry scan predates Nickelodeon France, which is an additional source entry and is not yet counted as player-verified or rights-cleared.\n\nThe earlier 14-entry provider-restriction inventory is superseded by the current classifier output: 24 resolver-stage HTTP 403s are explicitly labelled `provider_restricted` (BX1, 22 TVP services and ARTE). Manifest-stage 403s remain separately labelled `http_403`; they are not counted as extraction failures. The 10 Rai MP4 responses are successful HTTP 200 non-manifest responses and are deliberately not counted as HLS/DASH manifests.

The two remaining extraction errors are Public Sénat and TG4. The 19 other upstream HTTP errors comprise 14 Mediaset station-feed HTTP 400s, Télé-Québec and TéléPaese HTTP 404s, Rai Sport and Rai Scuola HTTP 404s, and EPT3 HTTP 401. LN24 is region-restricted and TVA requires authentication. See `DIAGNOSTICS-2026-12-04.md` for the route-by-route status inventory.

## Local development

```sh
cd apps/live-tv
npm install
npm test
npm run typecheck
npx wrangler dev --config wrangler.jsonc
```


## Updated target: 200 television channels

The project owner has set the target to **200 TV channels, with no radio category or radio services counted**.

- [200-channel lineup and category progress](./LINEUP-200.md)
- [Structured lineup data](./lineup-200.json)
- [Prioritised development queue](./DEVELOPMENT-QUEUE.md)

Radio entries remain in the pinned source inventory for audit but are excluded from TV browse endpoints and target counts. Diagnostics label known radio entries as audio; only video-classified HTTP 200 results contribute to diagnostic progress. A diagnostic pass is not real-player verification or rights clearance.

## Public playback

- `POST /api/live-tv/playback/session` accepts `{ "regionCode": "wo", "channelId": "arirang" }` and resolves the enabled TV channel server-side.
- `GET /api/live-tv/playback/resource/:ticket` proxies the stream. HLS playlists are rewritten so variant playlists, media segments and key resources stay under the same-origin Kairo endpoint. MP4 responses support byte ranges.
- Tickets are AES-GCM encrypted with the Worker secret `LIVE_TV_PLAYBACK_SECRET` and expire after four hours. Source URLs and resolver headers are never sent to the browser.
- The staging deploy workflow provisions a fresh random secret. Local Worker playback tests must provide `LIVE_TV_PLAYBACK_SECRET`.
- The browser uses native HLS where available and a pinned HLS.js browser bundle otherwise. MP4 is passed through directly. DASH is not yet supported.
- Playback does not bypass broadcaster authentication, geographic restrictions, DRM or HTTP 401/403 responses. A diagnostics PASS is not the same as confirmed playback; only an actual browser `playing` event is a playback success.

The playback interface is an early integration. Channel-by-channel real-player and rights verification remains separate from HTTP diagnostics.