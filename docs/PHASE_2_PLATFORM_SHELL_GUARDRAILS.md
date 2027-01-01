# Historical platform shell guardrails

**Status (2027-01-01):** Superseded by `docs/IMPLEMENTATION_PHASES.md`. Keep the shell landmarks/accessibility contract and the Anime Worker API boundary; do not retain the former Movies/Anime section switcher as a product requirement.

**Historical baseline:** `main` at `51c58571b6294a842721859143fb4ea9173b2f04`  
**Branch:** `phase-2/platform-shell-guardrails`

## Objective

Protect the Kairo platform frame and the Movies/Anime boundary before the Movies product surface is redesigned for Netflix Web parity.

Phase 2 does not freeze the existing Movies navigation, page layout, or route taxonomy. Those are product-level concerns and remain changeable in the later catalogue and experience phases. The protected contract is the platform frame around the active section.

## Protected platform contract

- Keep the Kairo rail, brand/home affordance, top bar, main content landmark, skip link, and mobile navigation as the shared outer shell.
- Keep the existing Movies/Anime section switcher and its behavior. Movies continues to enter at `/`; Anime continues to enter through `/anime`.
- Keep Anime in its own application, Worker, and Wrangler configuration under `apps/anime/`. The root Worker may proxy Anime routes through the existing `ANIME_SERVICE` service binding; it must not absorb Anime application or provider implementation into the Movies domain.
- Keep Movies page styling scoped under the `.nf` namespace. Movies-specific visual work must not introduce global selectors that leak into the Kairo shell or Anime.

## Regression coverage added

`src/platformShell.test.ts` adds source-contract checks for:
1. Shared shell landmarks and the skip-to-content affordance.
2. The existing Movies/Anime switcher accessible name and destinations.
3. Required shell and switcher CSS hooks.
4. The `.nf` namespace for ordinary Movies stylesheet selectors, including selectors nested in media queries.
5. The separate Anime app/Worker files and the root `ANIME_SERVICE` proxy boundary.

These are static boundary tests. They guard against accidental source-level removal or cross-section CSS leakage; they do not replace browser-based responsive, keyboard, focus, or visual regression testing.

## Explicitly not frozen

- Movies-section primary destinations, labels, route paths, page composition, catalogue rows, and title-detail interactions.
- Future TV catalogue/detail/playback routes.
- Kairo account and viewing-profile screens, which will be designed in their appropriate feature phases.

## Scope of this phase

This change adds guardrails and documentation only. It does not change the shell markup, the section switcher, Anime code, Worker routing/bindings, Movies routes, or user-facing visuals. This keeps the baseline stable while subsequent phases replace the Movies product surface in a controlled way.

## Verification

Run:

```sh
npm test -- src/platformShell.test.ts
npm run typecheck
npm run build
```

A successful GitHub file write confirms the source commit, not that these commands have run. CI or a local checkout must execute the commands before this phase is considered fully validated.
