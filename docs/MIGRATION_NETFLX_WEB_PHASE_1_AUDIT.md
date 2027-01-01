# Historical audit — Netflx Web migration baseline

**Status (2027-01-01):** Historical audit superseded for product navigation and shell direction by `docs/IMPLEMENTATION_PHASES.md`. Netflix remains a selective search/discovery reference only; CloudStream is now the primary UI/UX reference. The prior protected Movies/Anime section switcher is retired. The Anime Worker/service boundary remains preserved.  
**Reference source:** `UnpainLlama/netflx-web`, source snapshot reviewed 2026-12-15 at `676e5ddd15d68fe6b83c2f9cc2494c6ece8b2258`  
**Destination baseline:** `UnpainLlama/kairo`, `main` at `b850c6519142590d1d9b0b87236fe9db877ca1ed`  
**Audit branch:** `phase-1/netflx-web-baseline-audit`  
**Scope:** Read-only reconciliation of the source product patterns, current Kairo main implementation, merged phase PRs, open remediation PRs, architecture boundaries and release risks.

This document supersedes the earlier version in this PR, which was based on Kairo `main` at `51c58571b6294a842721859143fb4ea9173b2f04` and incorrectly described Kairo as Movies-only. The later Movies/TV and profile work is now merged into the current main baseline.

## 1. Executive conclusion

This remains a selective product-pattern migration, not a wholesale application or technology-stack migration.

Kairo `main` now includes the core Movies and TV programme:
- Unified TMDB Movies/TV catalogue, discovery and search.
- TV show details, seasons and episodes.
- CineSrc TV episode playback using the shared player architecture.
- Episode-specific playback progress and Continue Watching integration.
- Unified Movies/TV My List.
- Multiple viewing profiles, PIN protection and profile-scoped library/progress state.
- The existing Kairo account/session system and independent Anime application/Worker.

The feature-phase state at this audit:
- PR #139 (Phase 1 Movies catalogue/library stability) merged on 2026-12-14.
- PRs #149–#155 (Phases 2–8) merged to `main`.
- PR #156 (Phase 9 trailer previews and grayscale refinement) remains an open draft. Its current branch contains shared Movie/TV trailer mapping and dialog keyboard/focus handling; CI passed for the reviewed commit. Browser/device, screen-reader, live iframe privacy and playback checks remain release acceptance work.
- PR #157 (Priority 1 profile security/data integrity) remains an open draft. It contains further PIN rate-limit hardening, migration 0018 and broader authorization tests. These changes are not in `main`; its latest checked commit passed typecheck, unit tests and build. Staging migration and runtime/production checks remain outstanding.

Therefore, the earlier statement that Kairo has no TV catalogue, TV routes, episode playback or profile support is obsolete and must not be used as a current baseline.

## 2. Netflix Web product patterns to retain

The source repository is a Next.js/T3-style application. Its useful reference is the Movies product information architecture and interaction model, not its implementation stack.

Target Movies-section navigation:
- Home
- TV Shows
- Movies
- New & Popular
- My List

Source-inspired secondary flows include profile selection/management, account settings and Help Center. Use Kairo-native components and route state. Normal catalogue-card selection can use the source's show-detail modal pattern, while retaining Kairo's direct show, season, episode and playback URLs as deep links.

Kairo's product surface may evolve:
- Movies/TV page layouts, Movies-section labels/navigation, catalogue rails, title detail interactions and canonical paths are in scope for Netflix Web parity.
- The outer Kairo platform shell and existing Movies/Anime section switcher remain protected.
- Keep Kairo's grayscale/Noir visual identity and branding. Do not import Netflix logos, red styling, Next.js components or source navigation code.
- Maintain compatible redirects/aliases for any existing route whose canonical destination changes, especially the previous library path.
- Exclude Stripe billing/subscriptions unless separately approved.

## 3. Architecture and provider boundaries

| Area | Kairo implementation / constraint |
|---|---|
| Frontend | React, Vite and React Router; preserve Kairo app and route ownership. |
| Root shell | Preserve Kairo navigation shell and Movies/Anime section switcher. |
| Movies/TV metadata | TMDB through server-side Worker providers; keep credentials server-side, validate responses and preserve caching/terms gates. |
| Actual Movie/TV playback | CineSrc only. Trailer previews are promotional clips, not a playback alternative. |
| Account authentication | Kairo's existing Worker/session architecture; account authentication is distinct from viewing-profile selection. |
| Viewing profiles | Active profile is derived from the authenticated server-side session. Never trust client-provided account/profile ownership claims. |
| Database | Cloudflare D1 and versioned SQL migrations. Avoid Prisma/MySQL source assumptions. |
| Anime | Dedicated `apps/anime` source and independent Worker. Root Kairo proxies the UI/API via `ANIME_SERVICE`; keep Anime separate. |
| Deployment | Cloudflare Workers, D1, Wrangler and separate staging/production gates. |

The Netflx Web profile implementation is a product reference only. Its client-side PIN comparison and profile-by-ID operations are not suitable to copy. Kairo must keep PIN verifiers server-side, rate-limit attempts, check ownership on every operation, and never return verifier material to the client.

## 4. Current Kairo feature and gap assessment

| Surface | Current baseline on `main` | Remaining verification or work |
|---|---|---|
| Movies home/catalogue/search | Implemented | Visual parity, provider failure/cache behavior, responsive and accessibility review. |
| TV catalogue/search | Implemented in unified media domain | Pagination/filter/provider integration and real catalogue edge cases. |
| TV details/seasons/episodes | Implemented | Specials, irregular numbering, missing artwork and incomplete metadata browser cases. |
| Movie playback | CineSrc | Regression against shared-player changes. |
| TV episode playback | CineSrc episode routes | Real browser/mobile fullscreen, provider failure and recovery testing. |
| Movie progress | Account/guest persistence | Race/lifecycle and account-switch testing. |
| TV episode progress | Episode-specific D1 and guest/account sync | Delayed writes, tab close, episode switching and completion tests. |
| Unified My List | Movies and TV with media-type identity | Data preservation, guest/account and filter regression tests. |
| Viewing profiles | Up to five profiles, PIN protection, server-side active-profile sessions | Worker CPU benchmark, concurrent D1 rate-limit checks, full cross-account/profile authorization and migration safety. |
| Trailer preview | Implemented on PR #156 branch, not yet merged | Keyboard/focus, desktop/mobile, screen reader, privacy-enhanced iframe and no-autoplay verification. |
| Anime | Separate app and Worker | Continue independent adapter, UI, deployment and Service Binding smoke checks. |

Keep media identity type-specific. A TMDB Movie and TV record may share the same numeric external ID; library and progress identities must include media type and the relevant show/season/episode identifiers.

## 5. Database and migration audit

Current main migration sequence includes:
- `0015_tv_episode_watch_progress.sql`
- `0016_unified_media_library.sql`
- `0017_viewing_profiles.sql`

Migration 0017 rebuilds sessions and media/progress tables to introduce profile ownership and backfill existing data to each account's default profile. The Phase 8 PR records successful staging application and verification; Phase 10 must recheck the exact staging schema and `d1_migrations` journal.

Two migration files share the numeric prefix `0012`:
- `0012_movies_catalogue.sql`
- `0012_youtube_recommendations.sql`

Do not rename or reorder these files based only on their filenames. Inspect and reconcile the actual D1 migration journal in each target environment first.

PR #157 adds `0018_auth_rate_limit_retention.sql` to remove expired rate-limit rows after seven days. It is not yet part of main and has not been applied remotely. Do not apply it to staging/production until the PR is reviewed and its migration is tested against an isolated D1 database.

Production D1 schema, backup restoration and migration rollback/recovery are not independently verified. The production database identifier remains a deployment configuration issue, not something to infer from staging.

## 6. Phase and PR reconciliation

| Work | Current record | Status |
|---|---|---|
| Phase 1 Movies stability | PR #139 | Merged |
| Phase 1 Netflx Web migration/baseline audit | PR #148 (this PR) | Open draft; this document now reflects current main |
| Phase 2 platform shell guardrails | PR #149 | Merged |
| Phase 3 unified Movies/TV catalogue | PR #150 | Merged |
| Phase 4 TV seasons and episodes | PR #151 | Merged |
| Phase 5 CineSrc TV playback | PR #152 | Merged |
| Phase 6 TV episode progress | PR #153 | Merged |
| Phase 7 unified Movies/TV My List | PR #154 | Merged |
| Phase 8 viewing profiles and PIN | PR #155 | Merged |
| Phase 9 trailer previews/grayscale refinement | PR #156 | Open draft; source changes implemented, acceptance checks remain |
| Priority 1 security/data-integrity verification | PR #157 | Open draft; code/test work in progress |
| Phase 10 integration/release acceptance | `docs/PHASE_10_INTEGRATION_RELEASE.md` on PR #157 branch | Checklist drafted; execution outstanding |

The merged feature count is Phases 2–8 (seven of nine). Phase 1 audit closure is a separate documentation milestone; PR #139 is already merged. Phase 10 is a release verification gate, not a new user-facing feature phase.

## 7. Priority remediation

Complete these before calling the programme production-ready:

1. Finish PR #156 review and accessibility/device acceptance.
2. Finish PR #157: Worker-runtime PIN CPU measurements, full account/profile authorization review, isolated D1 concurrency/foreign-key/cascade tests, and staging verification of migration 0018.
3. Test Movie and TV playback/progress, unified My List, guest-to-account transitions, profile switching and Anime isolation together.
4. Reconcile the duplicate 0012 migration prefix with each environment's actual D1 journal.
5. Recheck migration 0017 staging state and complete production backup/restore plus migration preflight/postflight evidence.
6. Complete Phase 10 release acceptance and obtain explicit production approval.

The PIN KDF iteration count must not be changed solely on local Node timing. Measure on the actual deployed Worker runtime/compatibility date and plan, then only revise verifier parameters with a versioned format and migration/re-hash plan.

## 8. Verification limits

Verified from repository and CI records for this update:
- Current Kairo `main` SHA and merged PR state #139, #149–#155.
- Current open draft PR state and reviewed changes in #156 and #157.
- Root main typecheck, tests and build passed for the reviewed main commit.
- PR #156 typecheck, tests and build passed for its reviewed commit.
- PR #157 typecheck, tests and build passed for commit `b87aabe74699488d0aa8a46350d354c0f26202b7`; deployment job was skipped.
- PR #157 adds a route-level test covering all 11 Movies/TV library and progress read/write/delete routes, checking server-derived account/profile binding. This is not a substitute for real D1 concurrency tests.

Not performed:
- No live browser, mobile, keyboard-only or screen-reader test.
- No live CineSrc playback session or independent iframe privacy inspection.
- No actual deployed Worker PIN CPU measurement.
- No remote staging/production D1 schema or migration journal inspection during this update.
- No production backup restore, remote migration, secret change or deployment.

## 9. Phase 1 exit decision

The documentation baseline and dependency map have been refreshed against current Kairo `main`. Review this audit and the Netflix Web parity scope before considering Phase 1 formally closed. PR #139 remains the merged Movies stability record; this PR records the migration/product baseline.

The active work should proceed through PRs #156 and #157 and the Phase 10 checklist. Do not merge unrelated platform-shell changes from older candidate branches, do not alter the Anime boundary, and do not perform a production migration or deployment without explicit approval.
