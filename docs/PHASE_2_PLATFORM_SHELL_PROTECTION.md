# Phase 2 — Kairo platform shell protection contract

**Date:** 2026-12-15  
**Destination:** `UnpainLlama/kairo`  
**Branch:** `phase-1/netflx-web-audit`  
**Depends on:** [Phase 1 migration audit](MIGRATION_NETFLX_WEB_PHASE_1_AUDIT.md)

## Purpose

Protect Kairo's existing platform shell while Movies/TV feature work proceeds. The section switcher and the ability to move between the existing Kairo spaces must remain intact. Streaming feature work belongs inside the Movies domain and must not take ownership of the root application shell or Anime service.

This phase establishes preservation rules and regression checks. It does not redesign the switcher, move routes, change deployment configuration, or alter runtime code.

## 1. Protected shell components

| Component / behavior | Current owner | Protection rule |
|---|---|---|
| Root React entry and providers | `src/main.tsx` | Preserve `AccountProvider`, `BrowserRouter`, and global stylesheet loading |
| Root app shell and route ownership | `src/App.tsx` | Do not replace the root app or nest a second router/application shell inside Movies |
| Section switcher trigger and panel | `src/App.tsx` | Preserve the existing `kc-menu-wrap`, `kc-menu-trigger`, `kc-orb-panel` and its route links |
| Switcher visuals and responsive behavior | `src/styles-menu.css` | Treat as protected; do not restyle or replace during the Netflix Web port |
| Global tokens, fixed rail, topbar and mobile shell | `src/styles.css`, `src/platform.css` | Do not allow Movies styles to rewrite global shell behavior |
| Section availability detection | `src/App.tsx` and `GET /api/v1/platform/sections` | Keep section availability separate from Movies catalogue availability |
| Anime UI/API routing | `worker/index.ts` and `ANIME_SERVICE` | Keep forwarding to the dedicated Anime Worker |
| Anime application and legacy service | `apps/anime/`, `apps/miruro-api/` | Do not copy, merge or rewrite these as part of a Movies migration |

## 2. Section-switcher contract

The current switcher is a platform-level control in the root topbar. Preserve its existing appearance, labels, interaction and destination behavior.

| Entry | Destination | Required behavior |
|---|---|---|
| Kairo Center | `/` | Return to the Kairo Center |
| Movies | `/movies` | Open the Kairo Movies/TV workspace |
| Anime | `/anime` | Open the separately deployed Anime application when available; otherwise retain the current unavailable state |
| YouTube | `/youtube` | Open YouTube when enabled; otherwise retain the current unavailable state |

The Anime entry is rendered as a normal same-origin anchor to `/anime`, because it is served by the independent Anime Worker. Movies and Kairo Center use the existing React Router links.

The current switcher also includes:
- An accessible trigger label and `aria-expanded` state.
- A labelled navigation panel with an `aria-controls` relationship.
- An inactive panel that is hidden and inert while closed.
- Outside-click dismissal.
- Escape-key dismissal and focus return to the trigger.
- Keyboard focus movement among available entries.
- A footer for Account/Login, Settings and Sign out.
- Availability-aware disabled states for Anime and YouTube.

Do not remove these behaviors when touching adjacent code. Do not reduce the menu to a Movies-only navigation control. Do not move it into a page-specific Movies component.

## 3. Route ownership contract

These paths remain stable. New source-app features must fit into this map rather than replacing it.

### Platform and account routes

- `/` — Kairo Center.
- `/profile` and `/settings` — global Kairo account/settings surfaces.
- `/login`, `/register`, `/verify-email` — Kairo authentication.
- Existing catch-all and legacy redirects remain registered in `src/App.tsx`.

### Movies routes

- `/movies` — Movies/TV home.
- `/movies/search` — Movies/TV search.
- `/movies/library` — combined Movies and TV library.
- `/movies/browse/:category` — category/genre browse.
- `/movies/:externalId` — movie details.
- `/movies/:externalId/watch` — movie playback.
- `/movies/tv/:externalId` — TV show details.
- `/movies/tv/:externalId/season/:seasonNumber` — season and episode list.
- `/movies/tv/:externalId/season/:seasonNumber/episode/:episodeNumber` — episode details.
- `/movies/tv/:externalId/season/:seasonNumber/episode/:episodeNumber/watch` — episode playback.

Do not move Movies to `/`, because `/` is Kairo Center and is one of the switcher's stable destinations. Do not add source-app routes that collide with Anime's legacy redirects.

### Anime routes and service boundary

- `/anime` and `/anime/*` are forwarded to `ANIME_SERVICE`.
- `/api/anime` and `/api/anime/*` are forwarded to `ANIME_SERVICE`.
- Anime catalogue, detail, episode, history and playback implementation stays under `apps/anime/`.
- The root Worker does not become an Anime API implementation.

## 4. Worker and deployment boundary

The following configuration is part of the protected application contract:

- `worker/index.ts` retains `proxyAnimeRequest` and the four Anime forwarding route registrations.
- The root Worker retains the `ANIME_SERVICE` service-binding contract.
- `wrangler.jsonc` retains the staging Anime service binding.
- Production Anime remains disabled until its separate production Worker and service binding are provisioned.
- `GET /api/v1/platform/sections` continues to report Movies, Anime and YouTube status separately and must not expose provider credentials.
- The Movies section guard and TMDB provider enablement remain separate from Anime availability.

Do not point production at the staging Anime Worker. Do not remove Anime routes or its Worker binding to simplify Movies integration.

## 5. CSS and visual isolation contract

Kairo's existing design direction remains the reference. This migration must reuse the current Movies Noir/grayscale UI; it must not introduce a replacement design system.

| Stylesheet | Ownership | Rule |
|---|---|---|
| `src/styles.css` | Global Kairo shell and shared components | Protected global layout/tokens; edit only for a demonstrated platform-wide need |
| `src/styles-menu.css` | Section switcher | Protected; no changes during feature port |
| `src/platform.css` | Shared platform presentation | Keep section-neutral |
| `src/styles-netflix.css` | Movies/TV Noir surfaces | Keep Movies selectors scoped under `.nf` |

Current Movies pages import `styles-netflix.css` at the page/component boundary. Its selectors are scoped to the `.nf` class so it does not restyle Anime, YouTube or the global Kairo shell. Preserve that boundary.

Do not:
- Import the source repo's Tailwind config or global CSS reset.
- Add unscoped `body`, `html`, `:root`, generic element or global navigation styles to `styles-netflix.css`.
- Rename or restyle the Kairo switcher to match the source repo.
- change the global rail, topbar, account footer or mobile shell to make the Netflix page fit.
- replace Kairo's existing grayscale/Noir treatment with a new theme.

A future strict-grayscale pass may neutralize the existing red progress fills inside the Movies scope. That is a Movies visual detail, not permission to change the global shell or switcher.

## 6. Integration rules for later phases

1. Add or change Movies features under the existing `/movies/*` routes and Movies-owned components.
2. Reuse the existing `.nf` page wrapper and Kairo Noir styles.
3. Keep global account/session responsibilities in the root providers and Worker.
4. Do not add a second `BrowserRouter`, root nav, logo, topbar or section switcher inside Movies.
5. Do not import source-app navigation, authentication, profile persistence or global styling.
6. When a Movies feature needs a new root route, register it in `src/App.tsx` without changing the switcher block or existing Anime redirects.
7. Keep route links and deep links working when opening detail, season, episode and playback pages directly.
8. Avoid changes to `apps/anime/`, `apps/miruro-api/` and Anime-specific deployment configuration during Movies work.

## 7. Phase 2 regression checklist

Run these checks after any later phase that touches app shell, root routes, navigation or styles. These are acceptance checks; they were not browser-executed during this static protection phase.

### Section switcher
- [ ] The switcher remains visible in the topbar on Movies pages and on non-Center sections.
- [ ] Kairo Center entry navigates to `/`.
- [ ] Movies entry navigates to `/movies`.
- [ ] Anime entry opens `/anime` when its service is available.
- [ ] Anime remains visibly unavailable when the section is disabled or its service is unhealthy.
- [ ] YouTube availability behavior remains unchanged.
- [ ] The menu still opens/closes by pointer and keyboard, dismisses on outside click/Escape, and restores focus correctly.
- [ ] Account, Settings and Sign out actions remain available in the menu footer as currently configured.

### Route preservation
- [ ] Direct loading of `/` still renders Kairo Center.
- [ ] Direct loading of `/movies` and every listed `/movies/*` route still resolves to its existing page.
- [ ] Direct loading of `/anime` and an Anime API route is forwarded to the Anime Worker.
- [ ] Existing legacy Anime redirects continue to target the Anime app.
- [ ] Global `/profile` and `/settings` routes remain available.

### Isolation
- [ ] Movies styles remain scoped to `.nf`.
- [ ] Movies UI changes do not alter Anime page layout or typography.
- [ ] Movies UI changes do not alter the switcher or global topbar.
- [ ] The root Worker still forwards Anime and does not serve a duplicate Anime implementation.

### Build/test
- [ ] `npm run typecheck`
- [ ] `npm test`
- [ ] `npm run build`
- [ ] Browser smoke checks on desktop and narrow mobile widths.

## 8. Phase 2 completion record

Phase 2 is a shell protection/documentation phase. The code inspection verified that the current switcher, root route ownership, Anime service forwarding and Movies CSS isolation already exist.

**No runtime code was changed in this phase.** No route, menu item, style, Worker binding, secret, environment flag, D1 schema or Anime application was modified.

The contract above is the acceptance baseline for later implementation phases. The regression checklist has not yet been executed in a browser or build environment; it must be run when later changes are made and before release.
