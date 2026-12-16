# Kairo implementation roadmap

The repository contains two separately owned application areas. Keep their source and release responsibilities separate. Prioritize closing verification and release risks before adding another feature phase.

## Main Kairo platform

- [x] Refresh the Phase 1 migration/baseline audit in PR #148 against current `main`; [ ] review and formally close it after approval. Retain PR #139 as the merged Movies stability record.
- [ ] Complete Priority 1 profile security work in PR #157: Worker-runtime PIN CPU measurement, D1 concurrency checks, full account/profile authorization matrix and migration 0018 staging verification.
- [ ] Complete Phase 9 trailer acceptance in PR #156: desktop/mobile interaction, keyboard and screen-reader checks, iframe privacy verification and isolated integration checks.
- [ ] Expand Movies/TV API integration and data-preservation coverage, including guest-to-account transitions and profile switching during active playback.
- [ ] Verify Google sign-in and account linking in staging.
- [ ] Reconcile the D1 migration journal, including the duplicate `0012` numeric prefix, before any renumbering or migration cleanup.
- [ ] Complete Phase 10 integration, staging, backup/restore and release acceptance before production enablement.

## Dedicated Anime application

Anime feature work belongs exclusively in `apps/anime`.

- [ ] Keep catalogue, details, schedule, episode metadata and playback changes within the Anime Worker and its UI.
- [ ] Keep the Anime Service Binding integration and root deployment smoke checks current.
- [ ] Maintain independent Anime adapter tests and deployment health checks.
- [ ] Remove or replace the vendored Miruro compatibility dependency only after confirming no required Anime route depends on it.

## Release acceptance

The authoritative checklist is `docs/PHASE_10_INTEGRATION_RELEASE.md`. Production release remains blocked until its required checks have evidence and explicit approval.
