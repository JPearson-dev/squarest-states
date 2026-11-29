# Decisions

A running log of project choices and why they were made. Newest at the bottom.

## 2026-11-27 — Project setup

- **Vue 3 + Vite + TypeScript**, scaffolded with `create-vue` (Vitest, ESLint + Oxlint, Prettier). No router or Pinia yet; add them when there is more than one page or shared state outgrows `App.vue`.
- **Layering:** `src/lib/` holds all calculation and ranking code as plain TypeScript with no Vue or DOM dependencies, so it can be unit-tested in isolation and reused (e.g. a CLI or precompute script). UI lives in `src/App.vue` and `src/components/`. ESLint (`app/lib-boundary` in `eslint.config.ts`) fails if `src/lib` imports Vue or UI code. UI imports lib through `@/lib` (the `index.ts` barrel).
- **Metrics are data-driven:** each metric declares its id, description, direction (`higherIsBetter`) and extra params in `src/lib/metrics.ts`. The UI renders pickers and param controls from this registry, so adding a metric shouldn't need UI changes.
- **Ranking:** competition ranking ("1, 2, 2, 4"); ties sorted by state name. Each metric is ranked on its own — no cross-metric averaging (per README).
- **Stubbed algorithms:** `computeMetric` currently returns seeded random scores. The seed is derived from metric + projection + params so the list is stable while you click around but changes when inputs change. Replace with real geometry later; `src/lib/random.ts` can then go.
- **Scope:** the 50 states only (no DC or territories) for now.
- **Editor settings:** `.vscode/settings.json` stays gitignored (personal). The shared baseline is committed as `.vscode/settings.example.json` for people to copy.
- **License:** MIT, copyright "Square States contributors".
- **Markdown formatting:** no hard line wraps; one line per paragraph or list item. Editing a wrapped paragraph usually rewraps most of it anyway, so wrapping doesn't shrink diffs. Prettier enforces this (`proseWrap: never` for `*.md`, run by `npm run format`), and markdownlint's line-length rule (MD013) is off.

## 2026-11-27 — Projections

What a projection preserves matters for each metric, so each option answers a different question:

- **Geodesic (3D):** ground truth for area and border length. Width/height/bounding box are not well-defined on a sphere; working definition is length along the state's central meridian and central parallel (to be revisited when implemented).
- **Local (per state):** Lambert azimuthal equal-area centered on each state's centroid. Distortion is negligible at state scale, it answers the README's "where to center" question, and Alaska isn't wrecked. Chose equal-area over azimuthal equidistant so area-based metrics stay exact.
- **Albers equal-area conic:** the familiar USGS/Census US map; equal-area keeps "bounding box fill" fair.
- **Mercator:** what web maps show. Locally correct aspect ratio, but inflates the northern part of each state relative to the southern part.
- **Equirectangular:** naive lat/long baseline. Keeps CO/WY as exact rectangles but with wrong proportions (CO ≈ 1.75 vs ≈ 1.36 on the ground); useful for showing why naive rankings differ.
- **Skipped:** Lambert conformal conic (too close to Albers here), world compromise projections (Robinson, Winkel tripel), Albers USA (just Albers with AK/HI moved). State Plane is deferred (see README).
- **Planned library:** `d3-geo` for projections and spherical measurement, used only in `src/lib`.
