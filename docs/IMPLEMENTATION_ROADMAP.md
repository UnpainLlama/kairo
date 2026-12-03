# Kairo implementation roadmap

The repository contains two separately owned application areas. Keep their source and release responsibilities separate.

## Main Kairo platform

- [ ] Continue Movies quality, accessibility and mobile checks.
- [ ] Expand Movies API and account integration tests.
- [ ] Verify Google sign-in and account linking in staging.
- [ ] Keep deployment readiness checks aligned with the root Kairo schema.
- [ ] Review privacy, attribution and security requirements before production enablement.

## Dedicated Anime application

Anime feature work belongs exclusively in `apps/anime`.

- [ ] Keep catalogue, details, schedule, episode metadata and playback changes within the Anime Worker and its UI.
- [ ] Keep the Anime Service Binding integration and root deployment smoke checks current.
- [ ] Maintain independent Anime adapter tests and deployment health checks.
- [ ] Remove or replace the vendored Miruro compatibility dependency only after confirming no required Anime route depends on it.

## Release acceptance

- Main Kairo builds, typechecks and passes its tests.
- The dedicated Anime app builds, typechecks and passes its tests.
- The root Worker forwards Anime paths to the dedicated Worker.
- Staging health and integrated smoke tests pass for both applications.
- No credentials or tokens are committed.
- No primary UI control is inert and no demo content is presented as live data.
- Production deployment remains separately gated until explicitly approved.
