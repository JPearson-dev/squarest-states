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

## 2026-12-01 — Where calculations run

- **In the browser, for now.** The site computes metrics itself from the boundary data, so every option stays interactive. Precomputing at build time is planned as an addition later, not a replacement.
- **Budget:** about 10⁶ points of work per ranking is the comfortable target, and up to roughly 100× that is acceptable if it's occasionally slow. The 1:500k data is ~280k points (~0.6 MB gzipped TopoJSON), and full TIGER/Line is ~960k (~22 MB as GeoJSON), so both fit.

## 2026-12-01 — Boundary data

- **Source:** US Census Bureau cartographic boundary files (`cb_2024_us_state_*`), public domain. These are clipped at the coastline, which matches "land border". They still include most inland water and some bays, so coastal states measure 5–9% above Census land area, and inland states match it within ~1%. TIGER/Line is not used: its state lines run offshore to the territorial-water limit, so it's a different boundary rather than a more detailed one; keep it in mind for the later "include water territory" option.
- **Resolution:** 1:500k (~250 m detail, ~280k points) for calculations; 1:20m (~10 km) only for drawing outlines. Border length depends heavily on resolution (Maine and Maryland roughly double between 1:20m and 1:500k), so the scale is shown in the page footer.
- **Shipping:** `scripts/build-boundaries.mjs` (`npm run data:boundaries`) downloads the zips into `.cache/` (gitignored) and writes TopoJSON to `public/data/`, which is committed so builds don't depend on census.gov. Files are fetched at runtime rather than bundled into the JS. Quantization: 1e7 for the 1:500k file (~4 m grid, 0.85 MB gzipped), 1e5 for outlines (0.03 MB gzipped).
- **Normalization** (`src/lib/boundaries`), applied once at load:
  - Every state becomes a MultiPolygon, **keeping all parts** (islands, Michigan's peninsulas, Hawaii). Alternatives: largest part only, or dropping parts below an area threshold. Keeping everything is the neutral choice; a "mainland only" option is in the TODO "Later" list.
  - **Antimeridian:** Alaska's western Aleutians (+172° to +180°) are shifted by −360°, so Alaska spans −187.5° to −130° and lat/long boxes stay meaningful. This is applied to any state spanning more than 180° of longitude, which is only Alaska. Spherical math is unaffected by longitudes outside ±180°.
  - **Edges:** treated as straight in lat/long, which is the Census/GIS convention (e.g. the 49th parallel follows the parallel). d3-geo treats edges as great-circle arcs, so long edges are densified to ≤ 0.05° first; the longest raw edge (0.64°) would otherwise bow ~50 m off the parallel. This adds ~5k points. The alternative, treating edges as great circles, was rejected because it doesn't match how these borders are defined.
  - **Ring orientation:** exterior rings are made clockwise and holes counter-clockwise, as d3-geo requires (the reverse of GeoJSON RFC 7946). No state has holes in the current data, but they're handled.
  - Parsing fails loudly if any of the 50 states is missing or duplicated. DC and territories are filtered out in the build script.
- **Web Worker:** the worker loads and parses the 1:500k data once (~200 ms) and computes metrics on request. The UI talks to it through `src/worker/client.ts`; `src/composables/useRanking.ts` discards results from superseded requests. Values posted to the worker must be plain objects, not Vue reactive proxies.

## 2026-12-01 — Geometry primitives

- **Units:** projections use scale 1 with no translation, so projected coordinates are in Earth radii. Multiply by `EARTH_RADIUS_M` (6,371,008.8 m, the IUGG mean radius) for meters where the projection preserves the quantity. The Earth is treated as a sphere; ellipsoid effects are well under 1% and the same for every metric.
- **Projection setup** (`src/lib/geometry/projection.ts`): `local` is Lambert azimuthal equal-area centered on the state's spherical centroid. `albers` is the standard US Albers, the same for every state. `mercator` and `equirectangular` are centered on the state's longitude only, which shifts but doesn't reshape them and keeps d3's antimeridian cut away from Alaska. Vertices are projected one by one, without d3's resampling or clipping, because the data is already densified.
- **Holes:** subtracted from area but counted in perimeter, since a hole's edge is still border. Bounding boxes and hulls use exterior rings only.
- **Smallest rotated rectangle:** smallest area, per the README. It always has a side along a convex-hull edge, so only those angles are checked.
- **Smallest rotated square:** not always at a hull-edge angle. Between those angles, width and height vary smoothly, so the minimum is either at a hull-edge angle or where width = height, which is found by bisection. Example: a 4 × 0.1 bar fits a 2.9-side square turned 45°, not a 4-side square aligned with it.
