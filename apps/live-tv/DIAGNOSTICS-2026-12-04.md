# Live TV staging diagnostics — 2026-12-04

## Acceptance snapshot

- Catalogue: 491 entries across 31 regions; 447 enabled, 44 disabled
- Checked: **447 / 447 enabled entries**
- Staging check timestamp: 2026-12-04 08:32:49 UTC
- PR head checked: `440be1eb15f85f4391d1398ec31740d446a85659`
- Adapter coverage: 58 resolver implementations across 136 direct channels
- Direct routes not yet ported: 305
- Test/typecheck evidence: [Live TV Worker PR workflow](https://github.com/UnpainLlama/kairo/actions/runs/47298137459)
- Deployment and full-catalogue evidence: [staging workflow](https://github.com/UnpainLlama/kairo/actions/runs/47298128643)
- Full JSON and CSV route reports: [`kairo-live-tv-catalogue-check` artifact](https://github.com/UnpainLlama/kairo/actions/runs/47298128643/artifacts/15823436104)

## Status totals

| Status | Entries | Meaning |
| --- | ---: | --- |
| `http_200_manifest` | 47 | HLS or DASH manifest returned HTTP 200 |
| `http_200_non_manifest` | 10 | Rai MP4 returned HTTP 200; not counted as HLS/DASH |
| `resolve_error` | 2 | Resolver could not extract a playable public stream |
| `http_403` | 34 | Manifest endpoint returned HTTP 403 |
| `provider_restricted` | 24 | Resolver-stage HTTP 403; kept explicitly restricted |
| `http_error` | 19 | Other upstream HTTP failures |
| `region_restricted` | 1 | Explicit provider region restriction |
| `auth_required` | 1 | Provider flow requires authentication |
| `not_ported` | 303 | Direct resolver route not implemented |
| `menu` | 6 | Menu/category route, not a direct stream |
| **Total** | **447** | |

## Resolver extraction failures (2)

| Region | Route | Resolver |
| --- | --- | --- |
| France | Public Sénat | `/resources/lib/channels/fr/publicsenat:get_live_url` |
| Ireland | TG4 | `/resources/lib/channels/ie/tg4:get_live_url` |

20 Minutes now resolves through its official embedded player and is no longer in the extraction-error set.

## Manifest HTTP 403 (34)

These are manifest-stage responses and remain `http_403`, distinct from resolver-stage `provider_restricted`.

| Region | Routes |
| --- | --- |
| Belgium | Télé MB; RTC Télé Liège; TV Lux; Antenne Centre TV; Télésambre; Canal Zoom |
| Switzerland | Léman Bleu; Tele M1; CANAL9 |
| France | Télévision Loire 7; France Inter; Sud Radio; Sport en France |
| Greece | EPT1; EPT2 |
| Morocco | Al Aoula (57); Al Aoula Laâyoune (58); Arryadia (59); Arryadia TNT (60); Arryadia HD1 (66); Athaqafia (61); Al Maghribia (62); Assadissa (63); Tamazight (64) |
| North Macedonia | MPT1; MPT2; MPT3; MPT4; MPT5 |
| Poland | TVP Info; TVP World; TVP Polonia |
| International | TV5Monde Info; TV5Monde France Belgique Suisse |

## Provider-restricted resolver responses (24)

The latest classifier marks 24 resolver-stage HTTP 403s as `provider_restricted`. This is broader than the earlier 14-entry inventory; the full latest per-route JSON/CSV is the source of truth for this staging snapshot. These routes are not bypassed.

| Region | Routes |
| --- | --- |
| Belgium | BX1 |
| Poland | TVP 1; TVP 2; TVP 3; TVP Wilno; TVP Alfa; TVP ABC; TVP ABC 2; TVP Kryminały; TVP Miłość; TVP Muzyka i Koncerty; TVP Kultura; TVP Kobieta; TVP Sport; TVP Historia; TVP Dokument; TVP Nauka; TVP Rozrywka; TVP Historia 2; TVP Kultura 2; Belsat; TVP Parlament Sejm; TVP Parlament Senat |
| International | ARTE |

## Other upstream HTTP failures (19)

| Region | Route(s) | Result |
| --- | --- | --- |
| Canada | Télé-Québec | HTTP 404 |
| France | TéléPaese | HTTP 404 |
| Greece | EPT3 | HTTP 401 |
| Italy | Rai Sport; Rai Scuola | HTTP 404 |
| Italy | Canale 5; Italia 1; Rete 4; 20; La 5; Italia 2; Cine34; Mediaset Extra; Focus; Top Crime; Iris; Boing Plus; Cartoonito; TGCom | HTTP 400 from the shared Mediaset station feed |

## Authentication and region restrictions

| Region | Route | Status |
| --- | --- | --- |
| Canada | TVA | `auth_required`; provider redirects into its QUB authentication flow |
| Belgium | LN24 | `region_restricted`; official player reports that the content is unavailable in this region |

## HTTP 200 non-manifest responses (10)

The following Rai channels return MP4 with HTTP 200. They are listed separately because the checker’s manifest-pass status only represents HLS/DASH.

Rai 1; Rai 2; Rai 3; Rai 4; Rai 5; Rai Movie; Rai Premium; Rai Yoyo; Rai Gulp; Rai Storia.

## Not yet ported

303 enabled direct channels remain `not_ported`. Their exact route IDs and catalogue metadata are in the full CSV/JSON artifact linked above. The six menu routes are classified separately as `menu`.

## Interpretation

- CI typecheck, adapter tests and diagnostic-script syntax check passed for the PR revision.
- Staging deployment, root/service health verification and the bounded full-catalogue scan passed.
- A successful deployment is not equivalent to all routes being playable.
- HTTP 403, provider restrictions, regional blocks, authentication and DRM are not treated as resolver extraction bugs and are not circumvented.
- The 24 resolver-stage restricted responses and 34 manifest-stage 403s are separate diagnostic classes.


## Television-only 200-channel target — 2026-12-04

The project owner changed the requirement to **200 television channels, no radio**. The 13-category allocation is recorded in `LINEUP-200.md` and `lineup-200.json`.

The latest full diagnostic checked 447 enabled source entries. It returned 56 HTTP 200s: 47 HLS/DASH manifests and 9 non-manifest streams. Four manifest successes were Macedonian Radio services and must be excluded. Five TV successes (CARAC1–4 and RT) remain unassigned reserves. Figaro TV returned HTTP 200 with an ambiguous `audio/x-mpegurl` MIME type and is not counted pending video verification.

The current category-assigned TV diagnostic-pass baseline is **46 / 200**; 154 remain. These 46 are stream-response checks, not proof of real-player playback or redistribution rights. Rai 2 returned HTTP 503 in the latest run and is not counted; EPT World replaces it in General entertainment.

The Live TV Worker now:
- Labels the 16 known radio catalogue records as `mediaKind: audio`.
- Excludes those records from TV regions, channel discovery, channel details and adapter coverage.
- Retains the raw 447-entry enabled catalogue for audit.
- Reports 200-target diagnostic progress using video-classified HTTP 200 responses only.
- Includes new shared resolver families for TRT (six catalogue channels) and RTVE (four); these remain PORT until current staging diagnostics and player verification pass.

The implementation does not bypass authentication, DRM, geographic restrictions or provider access policies.


## Updated staging snapshot — 2026-12-04 10:51:37 UTC

Commit: `6766a1fac3d4e01e88154cd9fc66741695920ccc`
Workflow: [Deploy KAIRO Live TV Worker run 47319426752](https://github.com/UnpainLlama/kairo/actions/runs/47319426752)

- Checked: 447 / 447 enabled entries.
- HTTP 200 HLS/DASH: 60.
- HTTP 200 non-manifest video responses: 10 (Rai MP4).
- Video-classified TV HTTP 200 results: 69.
- Unknown media-type HTTP 200: 1 (Figaro TV; `audio/x-mpegurl`, excluded pending video confirmation).
- Unassigned TV reserves: 5 (CARAC1–4 and RT).
- Category-assigned TV diagnostic passes: 64 / 200; 136 remain.
- Player-verified channels: 0; rights/access review remains separate.
- Known radio records: 16, excluded from TV discovery and target counts.

The latest run completed deployment, dedicated Worker and Kairo root health checks, the bounded full-catalogue scan, artifact publication, and temporary diagnostics-token cleanup. The matching PR checks for Live TV Worker, Kairo build, and YouTube.js verification passed. The `kairo-live-tv-catalogue-check` artifact contains the route-level JSON and CSV for this run.

This snapshot supersedes the earlier 08:32 and 08:47 summaries in this file for current staging totals. The historical sections above are retained as prior evidence.


## Latest staging snapshot — 2026-12-04 11:07:33 UTC

Commit: `ce835c91adfc28b9c6ce01729f1438073de5dce3`
Workflow: [Deploy KAIRO Live TV Worker run 47321915536](https://github.com/UnpainLlama/kairo/actions/runs/47321915536)

- Checked: 447 / 447 enabled entries.
- HTTP 200 HLS/DASH manifests: 64.
- HTTP 200 non-manifest video responses: 10 (Rai MP4).
- Video-classified TV HTTP 200 results: 74.
- Unassigned TV reserves: 5 (CARAC1–4 and RT).
- Ambiguous HTTP 200 candidate: 1 (Figaro TV; `audio/x-mpegurl`, excluded pending video confirmation).
- Category-assigned TV diagnostic passes: 69 / 200; 131 remain.
- Newly passed since the previous snapshot: KTO, LRT PLIUS, A Haber, A Spor and TRT Çocuk.
- Player-verified channels: 0; rights/access review remains separate.
- Audio catalogue entries: 17, excluded from TV discovery and target counts.
- Adapter coverage: 79 supported resolver callbacks, 202 enabled catalogue entries with adapters.

The workflow completed dedicated Worker deployment, root Worker deployment with the Live TV service binding, health verification, the bounded full-catalogue HTTP check, report artifact publication and temporary diagnostics credential cleanup. The artifact is named `kairo-live-tv-catalogue-check`.

This snapshot supersedes the 10:51:37 UTC scan above for current totals.


## Latest staging snapshot — 2026-12-04 11:17:20 UTC

Commit: `7d64f2f53b3152f5352f5b2283f88287a09887b5`
Workflow: [Deploy KAIRO Live TV Worker run 47323394801](https://github.com/UnpainLlama/kairo/actions/runs/47323394801)

- Checked: 447 / 447 enabled entries.
- HTTP 200 HLS/DASH manifests: 64.
- HTTP 200 non-manifest video responses: 10 (Rai MP4).
- Video-classified TV HTTP 200 results: 74.
- Category-assigned TV diagnostic passes: 70 / 200; 130 remain.
- Five unassigned TV reserves: CARAC1–4 and RT.
- One ambiguous result: Figaro TV (`audio/x-mpegurl`), excluded pending video confirmation.
- Newly passed in this scan: notélé (`be:notele`).
- New adapters returning provider HTTP 403: TV Com and Boukè.
- New adapters returning upstream HTTP 404: ATB, Real Madrid TV and Trece.
- Other new adapters needing extraction follow-up: Red Uno, Panamericana TV and Banat TV.
- Player-verified channels: 0; rights/access review remains separate.
- Audio catalogue services: 17, excluded from TV discovery and target counts.
- Adapter coverage: 88 supported callbacks across 211 enabled catalogue entries.

The workflow completed deployment of the dedicated Worker and Kairo service binding, health checks, all 447 bounded checks, report publication and temporary diagnostics-token cleanup. The `kairo-live-tv-catalogue-check` artifact is attached to the run.

This snapshot supersedes the previous 11:07:33 UTC summary above.


## Latest staging snapshot — 2026-12-04 11:27:59 UTC

Commit: `93515413c1443b1a4b7d63004260ffec1ee350a2`
Workflow: [Deploy KAIRO Live TV Worker run 47325116921](https://github.com/UnpainLlama/kairo/actions/runs/47325116921)

- Checked: 447 / 447 enabled entries.
- HTTP 200 HLS/DASH manifests: 67 (one has ambiguous media classification).
- HTTP 200 non-manifest video responses: 10 (Rai MP4).
- Video-classified TV HTTP 200 results: 76.
- Category-assigned TV diagnostic passes: 71 / 200; 129 remain.
- Unassigned TV reserves: 5 (CARAC1–4 and RT).
- Ambiguous-media candidate: 1; excluded.
- Newly passed in this scan: DieuTV, LRT TELEVIZIJA and Banat TV.
- Previously passing in prior scan but no longer passing: KTO and TRT Çocuk; returned to PORT.
- Provider-restricted new candidates: TV Com and Boukè (HTTP 403).
- Adapter coverage: 90 supported callbacks, 213 enabled catalogue entries.
- Real-player verified: 0; broadcaster rights/access review remains separate.
- Seventeen audio services are marked audio and excluded from TV discovery and target counts.

The staging workflow completed dedicated Worker and root service-binding deployments, both health checks, all 447 bounded route diagnostics, report artifact publication and temporary diagnostics-token cleanup. Artifact: `kairo-live-tv-catalogue-check`.

This snapshot supersedes the 11:17:20 UTC scan above for current counts.


## Latest staging snapshot — 2026-12-04 11:35:14 UTC

Commit: `b96f5c04463bdcc6ee5a8c865c7d9fba1074be3d`
Workflow: [Deploy KAIRO Live TV Worker run 47326064457](https://github.com/UnpainLlama/kairo/actions/runs/47326064457)

- Checked: 447 / 447 enabled entries.
- Video-classified HTTP 200 results: 76 (66 HLS/DASH manifests and 10 Rai MP4).
- Ambiguous HTTP 200 candidate: 1 (Figaro TV, `audio/x-mpegurl`); excluded.
- Unassigned TV reserves: 5 (CARAC1–4 and RT).
- Category-assigned TV diagnostic passes: 71 / 200; 129 remain.
- Latest new passes: KTO and Die Neue Zeit.
- Provider HTTP 403: TV Com, Boukè and LRT PLIUS; keep restricted feeds blocked.
- Provider HTTP 500: TV7 Colmar; keep PORT until a current video HTTP 200.
- Alpen-Welle returned HTTP 404; do not count.
- Real-player verified: 0; broadcaster rights/access review remains separate.
- Audio-only services remain excluded from TV discovery and target counts.
- Resolver adapter coverage: 92 supported callbacks across 215 enabled catalogue entries.

The workflow completed dedicated Worker deployment, root Worker deployment with service binding, health checks, all 447 diagnostics, artifact publication and temporary diagnostics credential cleanup. Artifact `kairo-live-tv-catalogue-check` is attached to the run.

This snapshot supersedes the 11:27:59 UTC scan above for current staging status.


## Latest staging snapshot — 2026-12-04 12:00:51 UTC

Commit: `895f3ed48583e399cd9bc718bab3e59bb6a00d8a`
Workflow: [Deploy KAIRO Live TV Worker run 47329855744](https://github.com/UnpainLlama/kairo/actions/runs/47329855744)

- Checked: **447 / 447 enabled entries**.
- Video-classified HTTP 200 results: **78** — 68 HLS/DASH manifests and 10 Rai MP4 responses.
- Category-assigned TV diagnostic passes: **77 / 200**; **123** remain.
- Unassigned video reserve: **RT** (`wo:rt`).
- Ambiguous-media candidate: Figaro TV (`fr:figarotv`), HTTP 200 with `audio/x-mpegurl`; excluded until video content is confirmed.
- Newly passing versus the preceding full scan: 24 TV (`tr:24tv`), 360 TV (`tr:360tv`), TV 8 (`tr:tv8`) and TV7 Colmar (`fr:tv7colmar`). CARAC1–4 and LRT PLIUS also returned current video HLS HTTP 200 and are now category-assigned.
- Regressions versus the preceding full scan: KTO (`fr:kto`) HTTP 503; LRT TELEVIZIJA (`lt:LTV1`), TRT 2 (`tr:trt2`) and TRT Çocuk (`tr:trtcocuk`) HTTP 403. These were removed from the current PASS set. Do not bypass provider restrictions.
- TV8 International (`tr:tv8int`) remains unverified and is not mapped to the domestic TV 8 stream.
- Resolver coverage: **96 callbacks**, with adapters for **220 enabled catalogue entries**. Adapter coverage is not a channel-availability count.
- Player-verified channels: **0**. Manifest checks do not establish actual browser playback or redistribution rights.
- Audio/radio services excluded from TV discovery: **17**.

Both Live TV Worker and Kairo root Worker verification passed. The dedicated Worker deployment, root Worker deployment with the Live TV Service Binding, additive staging migrations, both health checks, all 447 diagnostics, report publication and temporary diagnostics-token cleanup completed successfully. The full report artifact is attached to the workflow run.

This snapshot supersedes the 11:35:14 UTC section above for current staging status.



## Latest staging snapshot — 2026-12-04 12:19:14 UTC

Commit: `7b3d3eac2e9f6fbd42c4fe83083324753344b81f`  
Workflow: [Deploy KAIRO Live TV Worker run 47332598949](https://github.com/UnpainLlama/kairo/actions/runs/47332598949)

- Checked: **447 / 447 enabled entries**.
- Video-classified HTTP 200 results: **80** — 70 HLS/DASH video manifests plus 10 Rai MP4 responses.
- Category-assigned TV diagnostic passes: **79 / 200**; **121** remain.
- Unassigned video reserve: **RT** (`wo:rt`).
- Ambiguous-media candidate: Figaro TV (`fr:figarotv`), HTTP 200 with `audio/x-mpegurl`; excluded until video content is confirmed.
- Recovered passes: KTO (`fr:kto`) and TRT Çocuk (`tr:trtcocuk`) returned video-classified HLS HTTP 200 again and are restored to the category-assigned count.
- Confirmed current passes also include 24 TV (`tr:24tv`), 360 TV (`tr:360tv`), TV 8 (`tr:tv8`), TV7 Colmar (`fr:tv7colmar`), CARAC1–4 and LRT PLIUS (`lt:LTV2`).
- Current restrictions/failures: LRT TELEVIZIJA (`lt:LTV1`) and TRT 2 (`tr:trt2`) returned HTTP 403. QVC US (`wo:qvc`) and QVC Japan (`jp:qvc`) returned HTTP 418. CCTV-1 and CCTV-13 still do not expose the expected HLS URL in the official API payload. These are not counted; do not bypass provider restrictions.
- TV8 International (`tr:tv8int`) remains unverified and is not mapped to the domestic TV 8 stream.
- Resolver coverage: **98 callbacks**, with adapters for **223 enabled catalogue entries**. Adapter coverage is not channel availability.
- Player-verified channels: **0**. Manifest checks do not establish actual browser playback or redistribution rights.
- Audio/radio services excluded from TV discovery: **17**.

Live TV Worker verification passed. Dedicated Worker deployment, temporary diagnostics token setup, root Worker verification, staging migrations, root Worker deployment with the Live TV Service Binding, both health checks, all 447 diagnostics, artifact publication and temporary diagnostics credential cleanup completed successfully.

This snapshot supersedes the 12:00:51 UTC section above for current staging status.


## Latest staging snapshot — 2026-12-04 12:32:30 UTC

Commit: `60677d18a7819c63f06bcc0fa21b917e76fa7432`  
Workflow: [Deploy KAIRO Live TV Worker run 47334778055](https://github.com/UnpainLlama/kairo/actions/runs/47334778055)

- Checked: **447 / 447 enabled entries**.
- Video-classified HTTP 200 results: **81** — 71 HLS/DASH video manifests and 10 Rai MP4 responses.
- Category-assigned TV diagnostic passes: **80 / 200**; **120** remain.
- New pass: Sky News (`uk:skynews`), resolved via its official page and Brightcove public non-DRM HLS source.
- Unassigned video reserve: RT (`wo:rt`). Figaro TV is excluded due to ambiguous `audio/x-mpegurl` media classification.
- Latest attempted integrations not counted: CNN Türk could not be resolved from its current official page; Teve2 redirected to an unapproved host (`www.tv2.com.tr`); Haber Global's current official page did not expose its Dailymotion video ID.
- QVC US/Japan returned HTTP 418; CCTV-1/CCTV-13 did not expose an expected HLS URL. LRT TELEVIZIJA and TRT 2 returned HTTP 403. TV8 International remains unverified. These are not counted and access restrictions are not bypassed.
- Resolver coverage: **102 callbacks** and **227 enabled catalogue entries** have mappings. This is not channel availability.
- Player-verified channels: **0**. A diagnostic response is not proof of end-to-end player playback or redistribution rights.
- Radio/audio services excluded: **17**.

Live TV Worker typecheck/tests and diagnostic-script syntax passed. Kairo root typecheck/tests/build, staging migrations, both Worker deployments, both health checks, 447 diagnostics, report publication and temporary diagnostics credential cleanup all completed successfully.

This snapshot supersedes the 12:19:14 UTC section above for current staging status.


## Latest staging snapshot — 2026-12-04 12:47:20 UTC

Commit: `737f0c28521c04ab6e010ad31c29e6c73c55f815`  
Workflow: [Deploy KAIRO Live TV Worker run 47336998500](https://github.com/UnpainLlama/kairo/actions/runs/47336998500)

- Checked: **447 / 447 enabled entries**.
- HTTP 200 responses: **85**, including **84 video-classified TV results** — 74 HLS/DASH manifests plus 10 Rai MP4 responses.
- Category-assigned TV diagnostic passes: **83 / 200**; **117** remain.
- New passes: BFM TV (`fr:BFM TV`), BFM Business (`fr:BFM Business`) and BFM2 (`fr:BFM2`). Each resolved from the broadcaster's official player page and returned a video-classified HLS HTTP 200. BFM Régions is a menu route and is not counted.
- Previous passes, including Sky News, KTO, TRT Çocuk, 24 TV, 360 TV, TV 8, TV7 Colmar, CARAC1–4 and LRT PLIUS, remained successful in this scan.
- RT (`wo:rt`) is the single unassigned video reserve. Figaro TV has an HLS response but its content type is `audio/x-mpegurl`, so it remains ambiguous and excluded.
- RTVE La 1, La 2, Teledeporte and Canal 24 horas returned HTTP 530. CNN Türk, Teve2 and Haber Global remain unqualified. QVC US/Japan returned HTTP 418; CCTV-1/13 did not expose an HLS URL; LRT TELEVIZIJA and TRT 2 returned HTTP 403; TV8 International remains unverified. These are not counted and provider restrictions are not bypassed.
- Resolver coverage: **103 callbacks**, with mappings for **231 enabled catalogue entries**. This is not channel availability.
- Player-verified channels: **0**. A diagnostic response is not proof of end-to-end playback or redistribution rights.
- Radio/audio services excluded: **17**.

Live TV Worker typecheck/tests passed. Kairo root typecheck/tests/build, staging migrations, both Worker deployments, both health checks, all 447 diagnostics, artifact publication and temporary diagnostics credential cleanup completed successfully. The workflow now serializes all branches deploying to this shared staging environment to prevent concurrent runs from replacing one another's temporary diagnostics secret.

This snapshot supersedes the 12:32:30 UTC section above for current staging status.
