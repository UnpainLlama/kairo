# Kairo Live TV — 200-TV development queue

**No radio.** Only television channels with video-classified HTTP 200 diagnostics and actual playback verification count toward the 200-channel goal.

## Priority 1 — Music TV

1. **TVM3** (`ch:tvm3`) — PORT. Official site has a live TV player and describes distribution on Swiss cable/IP. Inspect the official player, verify a video manifest and test playback: https://tvm3.ch/.
2. **LFM TV** (`ch:lfmtv`) — PORT. Inspect official broadcaster player and test that the stream is video.
3. **CStar** (`fr:cstar`) — BLOCKED until a free public stream and permitted usage basis are verified.
4. **NRJ Hits TV** (`be:nrjhitstvbe`) — do not assume the historic catalogue entry represents a current linear feed; verify status before porting.
5. **CCTV-15** (`cn:cctv15`) — BLOCKED while the source catalogue entry is disabled.

Do not use MNM, Contact, City-Music, France Inter, Europe 1, Fun Radio, RTL/RTL 2, Sud Radio, RTL Radio Lëtzebuerg, RTL Today Radio, Macedonsko Radio or RTS Couleur 3. These are radio/audio services, not TV candidates.

## Priority 2 — Religion

KTO has recovered to a current Religion diagnostic PASS in the 12:19:14 UTC scan. DieuTV and Die Neue Zeit TV remain current Religion diagnostic PASSes. Next investigate Glory of GOD TV, Holy Spirit TV and Vav TV. Assadissa remains blocked after HTTP 403. Daystar, EWTN and Hope Channel Africa are external public-viewing candidates; verify direct public access, actual playback and usage terms before implementation.

## Priority 3 — Lifestyle & factual

QVC US and QVC Japan are currently BLOCKED after HTTP 418 from their official live pages; do not attempt bot-check bypasses. Continue with RMC Life and The Pet Collective through their official players. Treat the UK 5-family candidates cautiously: Channel 5's published access policy restricts its service to the UK. Do not bypass geographic controls; mark inaccessible services BLOCKED.

## Priority 4 — Sports

RTVE Teledeporte is in the RTVE resolver family. A Spor passed the latest staging scan and is counted under Sports. Next investigate L'Équipe and Equidia. Keep Rai Sport (HTTP 404), Sport en France (HTTP 403) and TVP Sport (provider-restricted HTTP 403) blocked unless their providers restore permitted public access.

## Priority 5 — Kids

TRT Çocuk has recovered to a current video-classified HTTP 200 diagnostic PASS. Investigate Ketnet, Gulli and RTÉjr next; Cúla4's official live page currently reports that the channel is unavailable in the current region, so do not bypass that restriction. Minika streams remain to be validated separately. NPO Zapp's provider path is DRM/region constrained. The NPO upstream resolver uses Widevine and documents a geographic restriction; do not implement DRM or geo bypasses.

## Priority 6 — Public affairs

Investigate LCP and NPO Politiek through official player pages, then UK Parliament, Oireachtas TV, European Parliament, Swedish Riksdag and Bundestag public proceedings. Keep TVP Sejm/Senat blocked after provider-restricted 403s.

## Priority 7 — Shared resolver families implemented

- **TRT:** TRT 1, TRT 2, TRT Avaz, TRT Belgesel, TRT Çocuk and TRT Haber share one resolver family. Current scan: TRT 1, TRT Avaz, TRT Haber and TRT Çocuk pass; TRT 2 returned HTTP 403; TRT Belgesel is not a qualifying pass.
- **RTVE:** La 1, La 2, Teledeporte and Canal 24 horas share one resolver family.

These are unit-tested implementations based on the pinned GPL-2.0 upstream resolver patterns. They still require current staging diagnostics and actual player verification. Do not bypass access restrictions or DRM.

## Latest resolver batch — awaiting staging validation

The following official-player adapters and fixture tests were implemented in earlier batches. Their current status is recorded in the latest staging snapshot below; resolver unit tests alone do not count toward the 200-TV target:

- notélé (`be:notele`)
- TV Com (`be:tvcom`) and Boukè (`be:bouke`) via the public Freecaster player
- ATB (`bo:atb`) and Red Uno (`bo:reduno`) via their official Dailymotion embeds
- Real Madrid TV (`es:realmadridtv`)
- Trece (`es:trece`)
- Panamericana TV (`pe:panamericana`) via its official live player
- Banat TV (`ro:banat-tv`)

The resolver callbacks passed the unit test suite. The subsequent full scan changed several statuses; see the latest 12:19:14 UTC snapshot below for current results.
## New adapter batch — 2026-12-04 staging results

The nine new adapters have been exercised in the 11:17:20 UTC full-catalogue scan. Only **notélé** returned a video-classified HTTP 200 and is now counted under Local & regional. TV Com and Boukè returned HTTP 403 and remain provider-blocked. ATB, Real Madrid TV and Trece returned HTTP 404. Red Uno, Panamericana TV and Banat TV need their official player extraction reviewed. None of these results is counted until a fresh video HTTP 200 pass is recorded.

## Latest confirmed staging passes

- **DieuTV** (`ch:dieutv`) — current PASS, Religion.
- **Banat TV** (`ro:banat-tv`) — current PASS, Local & regional.
- **Die Neue Zeit TV** (`ch:dieneuezeit`) — current PASS, Religion.

LRT TELEVIZIJA remains BLOCKED after HTTP 403. KTO and TRT Çocuk recovered to current PASS. See the latest snapshot below.

## Next resolver candidates

- **Alpen-Welle** (`ch:alpenwelle`) — original pinned resolver uses a public Infomaniak HLS feed.
- **Die Neue Zeit TV** (`ch:dieneuezeit`) — broadcaster maintains a public Web-TV player; pinned upstream resolver includes its HLS feed.
- **DritaTV** (`ch:dritatv`) — investigate the current official live-player source before adding an adapter.

## Latest Swiss TV adapter scan

- **Die Neue Zeit TV** (`ch:dieneuezeit`) — PASS, current HLS video HTTP 200.
- **Alpen-Welle** (`ch:alpenwelle`) — HTTP 404 in the latest full scan; not counted. Recheck only after the official feed changes.
- **DritaTV** (`ch:dritatv`) — not ported yet; inspect its current official source.

## Engineering gates

1. Provider redirects are manual; each destination is validated against HTTPS and the provider allowlist before it is contacted. Redirects are capped at five.
2. Stream redirects are manual, HTTPS-only, reject non-public destinations and are capped at five hops.
3. Diagnostics label known radio records as audio and exclude them from TV discovery. Only video-classified HTTP 200 responses count toward the 200 diagnostic total.
4. Add fixture tests and targeted staging diagnostics for each new resolver family.
5. Treat stream response, actual player playback and rights/access review as separate acceptance gates.
6. Keep PR #125 open and unmerged until the 200-channel acceptance target is met.


## Previous staging snapshot — 2026-12-04 12:00:51 UTC

Workflow: [Deploy KAIRO Live TV Worker run 47329855744](https://github.com/UnpainLlama/kairo/actions/runs/47329855744). The scan checked **447 / 447 enabled entries** and completed successfully after deploying both Workers and passing both health checks.

- **78** video-classified HTTP 200 results: 68 HLS/DASH video manifests and 10 Rai MP4 responses.
- **77 / 200** category-assigned diagnostic passes; **123** remained at that scan. One video result, RT, stayed in the unassigned reserve. Figaro TV is excluded because its audio/x-mpegurl classification is ambiguous.
- New/confirmed passes include 24 TV, 360 TV, TV 8, TV7 Colmar, CARAC1–4 and LRT PLIUS.
- At that scan KTO returned HTTP 503 and was PORT. LRT TELEVIZIYA, TRT 2 and TRT Çocuk returned HTTP 403; do not bypass provider restrictions.
- TV8 International remains PORT because no separate official public feed has been verified; do not reuse the domestic TV 8 stream.
- Resolver coverage is **96 callbacks / 220 enabled catalogue entries**. This is not a channel pass count.
- Real-player verified channels remain **0**. A diagnostic HTTP 200 does not prove playback or redistribution rights.

Prioritize categories with remaining quota (Sports, Movies, Series, Kids, Documentaries, Culture & education, Music, Public affairs, Religion, Lifestyle & factual). Local & regional and News have reached their present category allocations. Continue with official public TV sources only; exclude radio/audio and any DRM, authentication or geographic restrictions.


## Latest staging snapshot — 2026-12-04 12:19:14 UTC

Workflow: [Deploy KAIRO Live TV Worker run 47332598949](https://github.com/UnpainLlama/kairo/actions/runs/47332598949), commit `7b3d3eac2e9f6fbd42c4fe83083324753344b81f`. Both Workers deployed, health checks passed, the 447-route scan completed, and the temporary diagnostics credential was removed.

- **447 / 447** enabled routes checked.
- **80** video-classified HTTP 200 results: 70 HLS/DASH video manifests and 10 Rai MP4 responses.
- **79 / 200** category-assigned TV diagnostic passes; **121** remain. RT is the one unassigned video reserve. Figaro TV remains excluded because its `audio/x-mpegurl` classification is ambiguous.
- KTO and TRT Çocuk recovered to video-classified HLS HTTP 200 and are counted again. The existing passes for 24 TV, 360 TV, TV 8, TV7 Colmar, CARAC1–4 and LRT PLIUS remain current.
- LRT TELEVIZIJA and TRT 2 returned HTTP 403. QVC US and QVC Japan returned HTTP 418. CCTV-1 and CCTV-13 still do not yield the expected HLS URL from the official JavaScript-wrapped API response. None of these four candidates is counted; do not bypass provider restrictions.
- TV8 International remains PORT because its own public stream is not verified; do not reuse domestic TV 8.
- Resolver coverage is **98 callbacks / 223 enabled catalogue entries**. This is not a channel count.
- Real-player verified channels remain **0**. A diagnostic HTTP 200 is not proof of actual playback or redistribution rights.

Prioritize categories with remaining quota (Sports, Movies, Series, Kids, Documentaries, Culture & education, Music, Public affairs, Religion and Lifestyle & factual). Local & regional and News have reached their current targets. Continue adding official public TV services only, and stop adding resolvers once 200 qualifying distinct TV channels have been reached.


## Previous staging snapshot — 2026-12-04 12:32:30 UTC

Workflow: [Deploy KAIRO Live TV Worker run 47334778055](https://github.com/UnpainLlama/kairo/actions/runs/47334778055), commit `60677d18a7819c63f06bcc0fa21b917e76fa7432`. Live TV Worker verification passed, Kairo root verification passed, the staging migrations and both Worker deployments completed successfully, both health checks passed, and all 447 enabled routes were checked.

- **81** video-classified HTTP 200 results: **71** HLS/DASH video manifests and **10** Rai MP4 responses.
- **80 / 200** category-assigned TV diagnostic passes; **120** remain. Sky News is the newest pass. RT remains the one unassigned video reserve. Figaro TV remains excluded because its `audio/x-mpegurl` classification is ambiguous.
- Sky News (`uk:skynews`) resolved through the official public player to an HLS video manifest with HTTP 200.
- CNN Türk (`tr:cnnturk`) did not expose its expected `contentUrl`; Teve2 (`tr:teve2`) redirected to an unapproved host; Haber Global (`tr:haberglobal`) did not expose its expected Dailymotion ID. Keep all three PORT and uncounted.
- QVC US/Japan remain HTTP 418, CCTV-1/CCTV-13 remain unresolved, LRT TELEVIZIJA and TRT 2 remain HTTP 403, and TV8 International remains unverified. Do not bypass provider restrictions.
- Resolver coverage: **102 callbacks / 227 enabled catalogue entries**. This is not the number of verified channels.
- Real-player verified channels remain **0**. Actual in-app playback and rights review remain required after diagnostic qualification.

Prioritize Sports, General entertainment, Movies, Series, Kids, Documentaries, Culture & education, Music, Public affairs, Religion and Lifestyle & factual. News now has 21/21 category-assigned passes; Local & regional remains 21/21. Continue with official public video sources only and stop resolver expansion when 200 distinct qualifying TV channels are reached.



## Latest staging snapshot — 2026-12-04 12:47:20 UTC

Workflow: [Deploy KAIRO Live TV Worker run 47336998500](https://github.com/UnpainLlama/kairo/actions/runs/47336998500), commit `737f0c28521c04ab6e010ad31c29e6c73c55f815`. This run completed successfully after staging deployments were serialized across branches; Live TV verification, Kairo root verification, additive migrations, both Worker deployments, both health checks, the full route scan, report publication and temporary diagnostics-secret cleanup all passed.

- **447 / 447** enabled routes checked.
- **85** HTTP 200 responses, including **84** video-classified TV results: **74** HLS/DASH manifests and **10** Rai MP4 responses.
- **83 / 200** category-assigned TV diagnostic passes; **117** remain. RT remains the one unassigned video reserve. Figaro TV is excluded because its response is classified as `audio/x-mpegurl`.
- Three BFM television services passed their official public HLS pages: **BFM TV** (`fr:BFM TV`), **BFM Business** (`fr:BFM Business`) and **BFM2** (`fr:BFM2`). The shared BFM Régions menu route returned a resolver error and is not counted.
- Sky News, KTO, TRT Çocuk, 24 TV, 360 TV, TV 8, TV7 Colmar, CARAC1–4 and LRT PLIUS remain passing.
- RTVE La 1, La 2, Teledeporte and Canal 24 horas currently return HTTP 530; do not count them until the official streams recover. CNN Türk, Teve2 and Haber Global remain PORT. QVC US/Japan, CCTV-1/13, LRT TELEVIZIJA, TRT 2 and TV8 International remain unqualified for the reasons recorded above; do not bypass provider restrictions.
- Resolver coverage is **103 callbacks / 231 enabled catalogue entries**. This is not the number of verified channels.
- Real-player verified channels remain **0**. Manifest checks do not establish actual browser playback or redistribution rights.

Next priorities: Sports, General entertainment, Movies, Series, Kids, Documentaries, Culture & education, Music, Public affairs, Religion and Lifestyle & factual. News and Local & regional have reached their current category quotas. Continue with official public TV services only, and stop resolver expansion when 200 distinct qualifying TV channels have been reached.
