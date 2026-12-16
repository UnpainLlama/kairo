# Implementation status

Last reviewed: 2026-12-16.

## Programme status

- **Phases 2–8:** merged to `main` through PRs #149–#155.
- **Phase 1:** PR #139 (Movies catalogue and library stability) merged on 2026-12-14. The separate Netflx Web migration/baseline audit, PR #148, remains open and draft. Its audit document was refreshed against current `main` at `b850c651` in commit `cb924f2`; the documentation-only CI run passed. Review and formal closure remain pending.
- **Phase 9:** trailer previews and grayscale refinement are in draft PR #156. The shared Movie/TV trailer mapper and dialog keyboard/focus handling are present in that branch. Short-viewport scrolling and pointer-based backdrop dismissal are also implemented. CI passed for commit `0f12266`; the subsequent shared frontend trailer-type consolidation is being checked. Desktop/mobile accessibility, screen-reader, iframe privacy and real-device playback checks remain open.
- **Priority 1 security remediation:** draft PR #157 contains profile PIN counter hardening, IPv6-normalized IP rate limiting, seven-day rate-limit retention migration 0018 and regression tests. Typecheck, unit tests and build passed for code commit `35d858c`; later documentation-only updates require their own check. Migration 0018 has not been applied to staging or production.
- **Phase 10:** integration and release-readiness acceptance is defined in `docs/PHASE_10_INTEGRATION_RELEASE.md`. It is verification work, not another feature phase.

The merged phase count is therefore 7 of 9 feature phases (Phases 2–8). Phase 1 audit closure and Phase 9 acceptance remain outstanding.

## Application boundaries

- The root Kairo app owns Movies, account/authentication and YouTube platform services.
- The dedicated Anime app lives in `apps/anime` and owns the complete Anime UI and backend.
- The root Worker exposes Anime at the Kairo origin by forwarding `/anime/*` and `/api/anime/*` through `ANIME_SERVICE`.
- The standalone Anime application and its independent deployment workflow remain separate from the root Kairo application.
- Existing Anime-related D1 migrations are retained for compatibility and data preservation. They do not justify reintroducing retired root Anime APIs.

## Main Kairo

- Movies and TV catalogue metadata use TMDB through the root Worker.
- CineSrc remains the exclusive Movie and TV playback provider.
- Trailer previews are promotional content only and use the privacy-enhanced YouTube embed host; they do not replace CineSrc playback.
- Account identity, Google OAuth and session handling remain in the root Worker.
- Viewing-profile selection is separate from account authentication. Movies/TV library and playback data are scoped to the active server-derived profile.
- YouTube backend modules and their feature flags remain in the root Worker.
- Root readiness checks the Kairo account and Movies schema; Anime health and API smoke checks run through the dedicated Anime Worker Service Binding.

## Anime

- Source of truth: `apps/anime/src` and `apps/anime/worker`.
- Public route: `/anime` on the Kairo origin.
- Dedicated Worker and legacy compatibility Worker are deployed by `.github/workflows/deploy-anime.yml`.
- The root deploy workflow checks the Anime Service Binding and its API after deploying Kairo.
- Provider architecture, setup, health response and playback details are documented in `apps/anime/README.md`.

## Database and migration notes

- Migration 0017 adds viewing-profile ownership and was reported as applied and verified in staging during Phase 8. Recheck the staging migration journal and schema in Phase 10 rather than relying only on the historical CI result.
- Migration 0018 adds seven-day retention cleanup for `auth_rate_limits`; it exists on PR #157 and has not yet been applied remotely.
- `0012_movies_catalogue.sql` and `0012_youtube_recommendations.sql` share the numeric prefix `0012`. Do not rename or reorder them until the exact `d1_migrations` journal has been inspected in each environment and the applied migration names are reconciled.
- The production D1 resource ID in `wrangler.jsonc` is still a placeholder. Production schema, backup restoration and migration recovery have not been independently verified.

## Verification snapshot

- `main` at `b850c651` passed the root typecheck, unit tests and build workflow on 2026-12-16.
- PR #156 passed typecheck, unit tests and build for commit `0f12266`; its deployment job was skipped. The latest shared-type consolidation commit is still being checked.
- PR #157 passed typecheck, unit tests and build for commit `35d858c`; its deployment job was skipped. Documentation changes made afterward require their own check.
- These CI results do not replace real browser/device checks, Worker CPU measurements, isolated D1 concurrency tests, or production backup/restore evidence.

See `docs/PHASE_10_INTEGRATION_RELEASE.md` for the release acceptance gate. Production deployment and production D1 migrations remain separately gated pending explicit approval.
