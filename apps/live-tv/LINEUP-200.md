# Kairo Live TV — 200 television-channel target

**Target: 200 television channels. No radio category, radio station or audio-only stream is included.**

Repository: [UnpainLlama/kairo](https://github.com/UnpainLlama/kairo) · branch `feature/live-tv-worker` · [PR #125](https://github.com/UnpainLlama/kairo/pull/125).

## Progress

- **69 / 200** category-assigned, video-classified HTTP 200 diagnostic passes.
- **131** remain to the target.
- **0** of these 69 are marked real-player verified in the project evidence.
- **79** resolver callbacks now have adapters covering **202** enabled catalogue entries; this is adapter coverage, not proof of playback.
- TVM3 and LFM TV are first-priority Music candidates. KTO, LRT PLIUS, A Haber, A Spor and TRT Çocuk passed the latest staging diagnostic.
- Five HTTP 200 TV entries (CARAC1–4 and RT) remain unassigned reserves.
- Figaro TV remains PORT because its last response used an ambiguous `audio/x-mpegurl` content type.
- **16** radio records are excluded from TV browsing and target counts while the pinned source catalogue remains intact.

Latest staging snapshot: [4 December 2026 run](https://github.com/UnpainLlama/kairo/actions/runs/47321915536), 11:07:33 UTC, all 447 enabled source entries checked.

## Category allocation

The 13 categories replace the former radio category. Targets add to exactly 200.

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
| Local & regional | 20 | 15 | 5 |
| Public affairs | 12 | 3 | 9 |
| Religion | 12 | 1 | 11 |
| Lifestyle & factual | 15 | 0 | 15 |
| **Total** | **200** | **69** | **131** |

## Definitions

- **PASS:** the latest diagnostic returned HTTP 200 and media is classified as video.
- **PORT:** the resolver has not yet passed the latest staging diagnostic, or the source/player still needs implementation.
- **BLOCKED:** disabled source entry, unresolved provider failure, authentication, geographic restriction, DRM or other provider access/rights barrier.
- **RESERVE:** a successful TV response intentionally held outside the category target until its role is reviewed.

A diagnostic PASS is not real-player verification or rights clearance. The final 200-channel stop condition means 200 distinct TV services that pass the video diagnostic and actual playback checks; do not count audio or assume playback from a URL response alone.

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
- **TVNET** — PASS · `tr:tvnet` · `http_200_manifest`
- **A Haber** — PASS · `tr:ahaberhd` · `http_200_manifest`
- **Canal 24 horas` — PORT · `es:24h`
- **TRT Haber** — PORT · `tr:trthaber`

### Sports — 2/16 diagnostic PASS

Remaining: **14**

- **EPT Sport 1** — PASS · `gr:eptsport1` · `http_200_manifest`
- **EPT Sport 2** — PASS · `gr:eptsport2` · `http_200_manifest`
- **A Spor** — PASS · `tr:asporhd` · `http_200_manifest`
- **Teledeporte` — PORT · `es:tdp`

### General entertainment — 8/16 diagnostic PASS

Remaining: **12**

- **Rai 1** — PASS · `it:rai1` · `http_200_non_manifest`
- **MRT1 SAT** — PASS · `mk:МРТ 1 САТ` · `http_200_manifest`
- **MRT2 SAT** — PASS · `mk:МРТ 2 САТ` · `http_200_manifest`
- **EPT World** — PASS · `wo:eptw` · `http_200_manifest`
- **Rai 2** — PASS · `it:rai2` · `http_200_non_manifest`
- **ATV** — PASS · `pe:atv` · `http_200_manifest`
- **TV SLO 1** — PASS · `si:slo1` · `http_200_manifest`
- **TRT 1** — PASS · `tr:trt1` · `http_200_manifest`
- **La 1** — PORT · `es:la1`
- **TRT 1** — PORT · `tr:trt1`

### Movies — 1/15 diagnostic PASS

Remaining: **15**

- **Rai Movie** — PASS · `it:raimovie` · `http_200_non_manifest`

### Series — 2/15 diagnostic PASS

Remaining: **14**

- **Rai 4** — PASS · `it:rai4` · `http_200_non_manifest`
- **Rai Premium** — PASS · `it:raipremium` · `http_200_non_manifest`

### Kids — 5/16 diagnostic PASS

Remaining: **12**

- **EPT Kids** — PASS · `gr:eptkids` · `http_200_manifest`
- **Rai Gulp** — PASS · `it:raigulp` · `http_200_non_manifest`
- **Rai Yoyo** — PASS · `it:raiyoyo` · `http_200_non_manifest`
- **PBS Kids** — PASS · `us:pbskids` · `http_200_manifest`
- **TRT Çocuk** — PASS · `tr:trtcocuk` · `http_200_manifest`

### Documentaries — 2/16 diagnostic PASS

Remaining: **14**

- **CGTN Documentary** — PASS · `wo:cgtndocumentary` · `http_200_manifest`
- **Rai Storia** — PASS · `it:raistoria` · `http_200_non_manifest`
- **TRT Belgesel** — PORT · `tr:trtbelgesel`

### Culture & education — 9/16 diagnostic PASS

Remaining: **13**

- **Arirang** — PASS · `wo:arirang` · `http_200_manifest`
- **Rai 3** — PASS · `it:rai3` · `http_200_non_manifest`
- **Rai 5** — PASS · `it:rai5` · `http_200_non_manifest`
- **LRT Lituanica** — PASS · `lt:WORLD` · `http_200_manifest`
- **LRT PLIUS** — PASS · `lt:LTV2` · `http_200_manifest`
- **Atomic Academy TV** — PASS · `ro:atomicacademytv` · `http_200_manifest`
- **TV SLO 2** — PASS · `si:slo2` · `http_200_manifest`
- **TRT 2** — PASS · `tr:trt2` · `http_200_manifest`
- **TRT Avaz** — PASS · `tr:trtavaz` · `http_200_manifest`
- **La 2** — PORT · `es:la2`
- **TRT 2** — PORT · `tr:trt2`
- **TRT Avaz** — PORT · `tr:trtavaz`

### Music — 1/12 diagnostic PASS

Remaining: **12**

- **TVM3** — PORT · `ch:tvm3`
- **Atomic TV** — PASS · `ro:atomictv` · `http_200_manifest`
- **LFM TV** — PORT · `ch:lfmtv`

### Local & regional — 15/20 diagnostic PASS

Remaining: **7**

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
- **Figaro TV Île-de-France** — PORT · `fr:figarotv`

### Public affairs — 3/12 diagnostic PASS

Remaining: **11**

- **Sobraniski Kanal** — PASS · `mk:СОБРАНИСКИ КАНАЛ` · `http_200_manifest`
- **TV SLO 3** — PASS · `si:slo3` · `http_200_manifest`
- **MMC** — PASS · `si:mmctv` · `http_200_manifest`

### Religion — 1/12 diagnostic PASS

Remaining: **12**

- **KTO** — PASS · `fr:kto` · `http_200_manifest`

### Lifestyle & factual — 0/16 diagnostic PASS

Remaining: **16**

No selected diagnostic PASS yet; slots remain open.


## Latest diagnostic reconciliation

The latest full run checked 447 enabled entries and returned 56 HTTP 200 responses: 47 HLS/DASH and 9 non-manifest. Four HLS responses were known Macedonian Radio services and are excluded. Five TV successes (CARAC1–4 and RT) are reserves. Figaro TV returned HTTP 200 but an audio MIME type and is not counted until video is verified.

That leaves 46 assigned video-classified diagnostic PASS entries. Rai 2 returned HTTP 503 in the latest report and is not counted; EPT World was assigned to General entertainment as an alternative. Rai MP4 results remain non-manifest successes and are kept distinct from HLS/DASH results.

## Radio excluded from TV

MNM, Contact, City-Music, France Inter, Europe 1, Fun Radio, RTL, RTL 2, Sud Radio, RTL 102.5 Radiovisione, RTL Radio Lëtzebuerg, RTL Today Radio and the four Macedonian Radio services remain visible in the source inventory for audit only. They are excluded from TV discovery, category totals and the 200 target.

## Stop condition

Continue until 200 unique television channels have current video-classified diagnostic passes and real-player verification. Keep rights/access checks separate. Do not bypass DRM, authentication, geographic restrictions or provider policies. Keep PR #125 open and unmerged until the acceptance criteria are met.
