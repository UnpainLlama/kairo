# Kairo Live TV — 200 television-channel target

**Target: 200 distinct television services. Radio stations and audio-only streams never count.**

Repository: [UnpainLlama/kairo](https://github.com/UnpainLlama/kairo) · branch `feature/live-tv-worker` · [PR #125](https://github.com/UnpainLlama/kairo/pull/125).

## Progress

- **70 / 200** category-assigned TV diagnostic passes.
- **130** remain to the 200-channel diagnostic target.
- **74** video-classified HTTP 200 results, including **5** unassigned reserves.
- **1** ambiguous-media candidate excluded pending video confirmation.
- **0** channels are marked real-player verified; HTTP diagnostics and actual playback are separate checks.
- **88** resolver callbacks have adapters covering **211** enabled catalogue entries; adapter coverage is not evidence of a working stream.
- **16** radio entries are excluded from TV browsing and target counts.

Latest full scan: [workflow run 47323394801](https://github.com/UnpainLlama/kairo/actions/runs/47323394801) · 2026-12-04T11:17:20.165Z · 447/447 enabled entries.

## Category allocation

Targets add to exactly 200. “Current PASS” counts unique category-assigned video-classified HTTP 200 diagnostic results only.

| Category | Target | Current PASS | Remaining |
|---|---:|---:|---:|
| News | 19 | 19 | 0 |
| Sports | 16 | 3 | 13 |
| General entertainment | 16 | 8 | 8 |
| Movies | 15 | 1 | 14 |
| Series | 15 | 2 | 13 |
| Kids | 16 | 5 | 11 |
| Documentaries | 16 | 2 | 14 |
| Culture & education | 16 | 9 | 7 |
| Music | 12 | 1 | 11 |
| Local & regional | 20 | 16 | 4 |
| Public affairs | 12 | 3 | 9 |
| Religion | 12 | 1 | 11 |
| Lifestyle & factual | 15 | 0 | 15 |
| **Total** | **200** | **70** | **130** |

## Definitions

- **PASS:** the latest diagnostic returns HTTP 200 and classifies the response as video.
- **PORT:** a resolver or channel candidate has not passed the latest staging diagnostic.
- **BLOCKED:** provider access, authentication, geographic or DRM restrictions prevent a qualifying public stream; restrictions are not bypassed.
- **RESERVE:** a successful TV result intentionally held outside the category target pending review.

A diagnostic PASS is not proof of real-player playback, licensing or permission to redistribute. The final acceptance target requires 200 distinct television services with video diagnostics and actual player verification. Do not count audio or infer playback from a URL response alone.

## Current category inventory

### News — 19/19 diagnostic PASS

Remaining: **0**

- **Al Jazeera** — PASS · `wo:aljazeera` · `http_200_manifest`
- **France 24** — PASS · `wo:france24` · `http_200_manifest`
- **DW** — PASS · `wo:dw` · `http_200_manifest`
- **Euronews** — PASS · `wo:euronews` · `http_200_manifest`
- **CGTN** — PASS · `wo:cgtn` · `http_200_manifest`
- **Channel NewsAsia** — PASS · `wo:channelnewsasia` · `http_200_manifest`
- **NHK World** — PASS · `wo:nhkworld` · `http_200_manifest`
- **ABC News** — PASS · `us:abcnews` · `http_200_manifest`
- **CBS News** — PASS · `us:cbsnews` · `http_200_manifest`
- **Africa 24** — PASS · `wo:africa24` · `http_200_manifest`
- **Afrique Media** — PASS · `wo:afriquemedia` · `http_200_manifest`
- **Rai News 24** — PASS · `it:rainews24` · `http_200_manifest`
- **EPT News** — PASS · `gr:eptnews` · `http_200_manifest`
- **NTV News24** — PASS · `jp:ntvnews24` · `http_200_manifest`
- **ATV+** — PASS · `pe:atvmas` · `http_200_manifest`
- **Haber Türk** — PASS · `tr:haberturk` · `http_200_manifest`
- **TRT Haber** — PASS · `tr:trthaber` · `http_200_manifest`
- **Tvnet** — PASS · `tr:tvnet` · `http_200_manifest`
- **A Haber** — PASS · `tr:ahaberhd` · `http_200_manifest`
- **Canal 24 horas** — PORT · `es:24h` · Resolver implementation and fixture tests added; waiting for a current staging diagnostic and actual player verification.
- **Panamericana TV** — PORT · `pe:panamericana` · Official page no longer uses the expected Iblups-only iframe; search result indicates a current geo.dailymotion.com player. Confirm actual official iframe host and video ID before allowlisting.

### Sports — 3/16 diagnostic PASS

Remaining: **13**

- **EPT Sport 1** — PASS · `gr:eptsport1` · `http_200_manifest`
- **EPT Sport 2** — PASS · `gr:eptsport2` · `http_200_manifest`
- **A Spor** — PASS · `tr:asporhd` · `http_200_manifest`
- **Teledeporte** — PORT · `es:tdp` · Resolver implementation and fixture tests added; waiting for a current staging diagnostic and actual player verification.
- **Realmadrid TV** — PORT · `es:realmadridtv` · Historical official live JSON endpoint returned HTTP 404; find a current public official live page/API before retrying.

### General entertainment — 8/16 diagnostic PASS

Remaining: **8**

- **Rai 1** — PASS · `it:rai1` · `http_200_non_manifest`
- **MRT1 SAT** — PASS · `mk:МРТ 1 САТ` · `http_200_manifest`
- **MRT2 SAT** — PASS · `mk:МРТ 2 САТ` · `http_200_manifest`
- **EPT World** — PASS · `wo:eptw` · `http_200_manifest`
- **Rai 2** — PASS · `it:rai2` · `http_200_non_manifest`
- **ATV** — PASS · `pe:atv` · `http_200_manifest`
- **TV SLO 1** — PASS · `si:slo1` · `http_200_manifest`
- **TRT 1** — PASS · `tr:trt1` · `http_200_manifest`
- **La 1** — PORT · `es:la1` · Resolver implementation and fixture tests added; waiting for a current staging diagnostic and actual player verification.
- **ATB** — PORT · `bo:atb` · Official player endpoint returned HTTP 404; re-check provider's current live-player source before another implementation attempt.
- **Red Uno** — PORT · `bo:reduno` · Official page no longer exposes the expected Dailymotion embed; current page advertises an iframemultimedia player. Inspect the official player integration before adapting.

### Movies — 1/15 diagnostic PASS

Remaining: **14**

- **Rai Movie** — PASS · `it:raimovie` · `http_200_non_manifest`

### Series — 2/15 diagnostic PASS

Remaining: **13**

- **Rai 4** — PASS · `it:rai4` · `http_200_non_manifest`
- **Rai Premium** — PASS · `it:raipremium` · `http_200_non_manifest`

### Kids — 5/16 diagnostic PASS

Remaining: **11**

- **EPT Kids** — PASS · `gr:eptkids` · `http_200_manifest`
- **Rai Gulp** — PASS · `it:raigulp` · `http_200_non_manifest`
- **Rai Yoyo** — PASS · `it:raiyoyo` · `http_200_non_manifest`
- **PBS Kids** — PASS · `us:pbskids` · `http_200_manifest`
- **TRT Çocuk** — PASS · `tr:trtcocuk` · `http_200_manifest`

### Documentaries — 2/16 diagnostic PASS

Remaining: **14**

- **CGTN Documentary** — PASS · `wo:cgtndocumentary` · `http_200_manifest`
- **Rai Storia** — PASS · `it:raistoria` · `http_200_non_manifest`
- **TRT Belgesel** — PORT · `tr:trtbelgesel` · Shared TRT adapter is implemented; latest staging still does not return a qualifying public video stream. Keep PORT until a new public feed responds with video.

### Culture & education — 9/16 diagnostic PASS

Remaining: **7**

- **Arirang** — PASS · `wo:arirang` · `http_200_manifest`
- **Rai 3** — PASS · `it:rai3` · `http_200_non_manifest`
- **Rai 5** — PASS · `it:rai5` · `http_200_non_manifest`
- **LRT Lituanica** — PASS · `lt:WORLD` · `http_200_manifest`
- **Atomic Academy TV** — PASS · `ro:atomicacademytv` · `http_200_manifest`
- **TV SLO 2** — PASS · `si:slo2` · `http_200_manifest`
- **TRT 2** — PASS · `tr:trt2` · `http_200_manifest`
- **TRT Avaz** — PASS · `tr:trtavaz` · `http_200_manifest`
- **LRT PLIUS** — PASS · `lt:LTV2` · `http_200_manifest`
- **La 2** — PORT · `es:la2` · Resolver implementation and fixture tests added; waiting for a current staging diagnostic and actual player verification.

### Music — 1/12 diagnostic PASS

Remaining: **11**

- **Atomic TV** — PASS · `ro:atomictv` · `http_200_manifest`
- **TVM3** — PORT · `ch:tvm3` · Official live player exists; direct video manifest and player playback still need checking.
- **LFM TV** — PORT · `ch:lfmtv` · Inspect official live player and verify video format.

### Local & regional — 16/20 diagnostic PASS

Remaining: **4**

- **ATV Antwerpen** — PASS · `be:atv` · `http_200_manifest`
- **BRUZZ** — PASS · `be:bruzz` · `http_200_manifest`
- **Focus & WTV** — PASS · `be:focuswtv` · `http_200_manifest`
- **ROB-tv** — PASS · `be:robtv` · `http_200_manifest`
- **TVL Limburg** — PASS · `be:tvl` · `http_200_manifest`
- **TV Oost** — PASS · `be:tvoost` · `http_200_manifest`
- **MATELE** — PASS · `be:matele` · `http_200_manifest`
- **Teleticino** — PASS · `ch:teleticino` · `http_200_manifest`
- **LATELE** — PASS · `ch:latele` · `http_200_manifest`
- **CANALALPHA** — PASS · `ch:canalalpha` · `http_200_manifest`
- **20 Minutes Île-de-France** — PASS · `fr:20minutes` · `http_200_manifest`
- **TV7 Colmar** — PASS · `fr:tv7colmar` · `http_200_manifest`
- **TvMonaco** — PASS · `fr:tvmonaco` · `http_200_manifest`
- **Koper** — PASS · `si:kp1` · `http_200_manifest`
- **Maribor** — PASS · `si:mb1` · `http_200_manifest`
- **notélé** — PASS · `be:notele` · `http_200_manifest`
- **Figaro TV Île-de-France** — PORT · `fr:figarotv` · Last diagnostic returned HTTP 200 but an audio/x-mpegurl content type; confirm that the manifest actually carries video.
- **TV Com** — BLOCKED · `be:tvcom` · Official Freecaster resolver returned HTTP 403 in the latest staging scan; respect provider restriction and do not retry through alternate origins.
- **Boukè** — BLOCKED · `be:bouke` · Official Freecaster resolver returned HTTP 403 in the latest staging scan; respect provider restriction and do not retry through alternate origins.
- **Banat TV** — PORT · `ro:banat-tv` · Official live page no longer exposes the historical source property expected by the adapter; investigate the current player metadata.

### Public affairs — 3/12 diagnostic PASS

Remaining: **9**

- **Sobraniski Kanal** — PASS · `mk:СОБРАНИСКИ КАНАЛ` · `http_200_manifest`
- **TV SLO 3** — PASS · `si:slo3` · `http_200_manifest`
- **MMC** — PASS · `si:mmctv` · `http_200_manifest`

### Religion — 1/12 diagnostic PASS

Remaining: **11**

- **KTO** — PASS · `fr:kto` · `http_200_manifest`
- **Trece** — PORT · `es:trece` · Historical COPE streaming API returned HTTP 404; re-check Trece's current public player before retrying.

### Lifestyle & factual — 0/15 diagnostic PASS

Remaining: **15**

No selected diagnostic PASS or queued channel yet.

## Latest diagnostic reconciliation

The latest full staging scan checked **447 / 447 enabled entries** on 4 December 2026 at 11:17:20 UTC. It returned **74 video-classified HTTP 200 results**: 64 HLS/DASH manifests and 10 Rai MP4 responses. Five successful TV entries (CARAC1–4 and RT) remain unassigned reserves. Figaro TV returned HTTP 200 with the ambiguous `audio/x-mpegurl` content type and is excluded.

This gives **70 category-assigned TV diagnostic passes / 200**, with **130** still required. notélé was the only new pass in the latest batch. TV Com and Boukè were provider-restricted; ATB, Real Madrid TV and Trece returned 404; Red Uno, Panamericana TV and Banat TV need player extraction follow-up.

The diagnostic result does not prove real-player playback; **0** are marked player-verified. Adapter coverage is 88 callbacks over 211 enabled catalogue entries.

## Unassigned TV reserves

- `ch:CARAC1` — CARAC1 · HTTP 200 diagnostic result; category and role not yet reviewed.
- `ch:CARAC2` — CARAC2 · HTTP 200 diagnostic result; category and role not yet reviewed.
- `ch:CARAC3` — CARAC3 · HTTP 200 diagnostic result; category and role not yet reviewed.
- `ch:CARAC4` — CARAC4 · HTTP 200 diagnostic result; category and role not yet reviewed.
- `wo:rt` — RT · HTTP 200 diagnostic result; held as unassigned News reserve.

## Radio excluded from TV

- `be:mnm` — MNM
- `be:contact` — Contact
- `be:citymusic` — City-Music
- `fr:franceinter` — France Inter
- `fr:europe1` — Europe 1
- `fr:funradio` — Fun Radio
- `fr:rtl` — RTL
- `fr:rtl2` — RTL 2
- `fr:sudradio` — Sud Radio
- `it:rtl` — RTL 102.5 Radiovisione
- `lu:radio` — RTL Radio Lëtzebuerg
- `lu:rtl-today-radio` — RTL Today Radio
- `mk:МАКЕДОНСКО РАДИО 1` — Macedonsko Radio 1
- `mk:МАКЕДОНСКО РАДИО 2` — Macedonsko Radio 2
- `mk:МАКЕДОНСКО РАДИО 3` — Macedonsko Radio 3
- `mk:МАКЕДОНСКО РАДИО САТ` — Macedonsko Radio SAT

## Stop condition

Stop expanding the target lineup after 200 unique TV services have both video-classified HTTP 200 diagnostic passes and real-player verification. Keep rights/access review separate. Do not bypass DRM, authentication, geographic restrictions or provider policies.
