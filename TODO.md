# TODO

Next steps to reach the **initial** scope in the README: simple metrics, the listed projections, land borders, and a ranked list with outlines. "Later" README items are at the bottom.

## 0. Housekeeping

- [ ] CI (GitHub Actions): `npm ci`, lint, type-check, test, build.
- [ ] Hosting (undecided): Cloudflare Workers deployed from a GitHub Action, or GitHub Pages. Set Vite `base` to match once chosen.

## 1. Boundary data

- [ ] Choose a source. Census _cartographic boundary_ files (`cb_*_us_state_*`) are already clipped to the shoreline, which fits "land border". The `us-atlas` npm package ships them as TopoJSON. TIGER/Line files include water area, which might suit the later "include water territory" option.
- [ ] Choose a resolution. Proposed: compute from 1:500k (about 250 m detail) and draw outlines from a simplified copy. **Border length depends heavily on resolution** (the coastline paradox), so record the choice in DECISIONS.md and show it in the UI.
- [ ] Edge interpretation: Census edges are straight in lat/long, but `d3-geo` treats edges as great-circle arcs. Densify long edges (e.g. the 49th parallel) before spherical measurement, or confirm the vertex spacing is already tight enough.
- [ ] Decide how data ships: bundled into the build, or a static file in `public/` loaded at runtime. Add a script to regenerate it, and note the source and license (public domain).
- [ ] Filter to the 50 states and match features to `STATES` by FIPS or USPS code.
- [ ] Handle the edge cases: MultiPolygons (MI, HI, islands), holes, and **Alaska crossing the antimeridian**. The Aleutians cross 180°, which breaks naive lat/long bounding boxes.

## 2. Geometry primitives (`src/lib/geometry/`)

- [ ] Add `d3-geo` (and `topojson-client` if using TopoJSON).
- [ ] A projection factory for each `ProjectionId`. `local` centers Lambert azimuthal equal-area on each state's centroid. Keep the factory in `src/lib`, away from the UI.
- [ ] Planar measures on projected coordinates: area, perimeter, and axis-aligned bounding box.
- [ ] Minimum-area rotated bounding box (convex hull + rotating calipers). Per the README, pick the smallest-area box, not the squarest.
- [ ] Square bounding box variant (side = max(width, height)), both axis-aligned and rotated.
- [ ] Geodesic measures: `geoArea` and `geoLength` for area and border length. Implement width/height as length along the central meridian and parallel (the working definition in DECISIONS.md), or revisit that definition.
- [ ] Unit tests with synthetic shapes (unit square, 2×1 rectangle, L-shape, a shape with a hole) and sanity checks on real states (e.g. Colorado's ground aspect ratio ≈ 1.36, ≈ 1.75 in equirectangular).

## 3. Metrics, first pass (replace the stub)

Implement simple versions first. Where a choice is still open, expose it as a metric option rather than deciding it now, so the options can be compared once rankings are visible (section 5).

- [ ] Aspect ratio: min/max of the bounding box sides, with the rotation option.
- [ ] Bounding box fill: area / box area, with rotation and rectangle/square options.
- [ ] Border vs. ideal square.
- [ ] Bounding box perimeter vs. ideal square.
- [ ] Allow a metric to return "not applicable" for a specific state, with a reason (e.g. Alaska under definitions that assume no antimeridian crossing). Rank only the valid results and list the rest separately in the UI.
- [ ] Fill `MetricResult.details` (width, height, area, perimeter, box corners) for display.
- [ ] Memoize projected geometry for each state and projection, since several metrics reuse it.
- [ ] Remove `src/lib/random.ts` and the stub tests, and update the "Stubbed algorithms" entry in DECISIONS.md.

## 4. UI

- [ ] Loading and error states while boundary data loads.
- [ ] Show the key quantities (width, height, area, units) for each result.
- [ ] Draw a small SVG outline of each state in its row, with the bounding box overlaid (rotated when relevant). Open a larger view in a modal on click.
- [ ] Remove the "placeholder scores" notice.
- [ ] Optional: keep picker state in the URL so rankings can be linked.

## 5. Metric decisions (once rankings can be visualized)

- [ ] Scoring for each border metric: |difference|, signed, or a circle-based comparison (circles are more efficient). Scoring and ranking may differ per metric.
- [ ] Rotated bounding box in 3D. A geodesic quadrilateral can't have four right angles on a sphere, so the options are geodesic sides with equal angles over 90°, or right angles with curved sides (a lat/long box around a rotated pole).
- [ ] Sensitivity check: compute every metric at 1:500k, 1:5m and 1:20m and see whether the rankings change. Only border length is expected to move much.
- [ ] Record the choices in DECISIONS.md, keeping rejected options available as parameters where they're still interesting.

## 6. Content

- [ ] A short intro on the site's motivation (README "Old notes").
- [ ] A methodology description per metric: the calculation, pros and cons, and why it may differ from other "squarest states" lists.

## Later (from README)

- [ ] State Plane Coordinate System projection.
- [ ] "Include water territory" boundary option.
- [ ] Side-by-side ranking comparison, with up/down arrows against a secondary metric.
- [ ] A table with many rankings.
- [ ] A curated home page of analyses.
- [ ] Metrics that need more theory: number of corners, linear sides, square corners.
- [ ] Ideas: matching in/out area boxes, roundness/triangle-ness.
