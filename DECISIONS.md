# Decisions

A running log of project choices and why they were made. Newest at the bottom.

## 2026-11-27 — Project setup

- **Vue 3 + Vite + TypeScript**, scaffolded with `create-vue` (Vitest, ESLint + Oxlint, Prettier). No router or Pinia yet; add them when there is more than one page or shared state outgrows `App.vue`.
- **Layering:** `src/lib/` holds all calculation and ranking code as plain TypeScript with no Vue or DOM dependencies, so it can be unit-tested in isolation and reused (e.g. a CLI or precompute script). UI lives in `src/App.vue` and `src/components/`. ESLint (`app/lib-boundary` in `eslint.config.ts`) fails if `src/lib` imports Vue or UI code. UI imports lib through `@/lib` (the `index.ts` barrel).
- **Metrics are data-driven:** each metric declares its id, description, direction (`higherIsBetter`) and extra params in `src/lib/metrics.ts`. The UI renders pickers and param controls from this registry, so adding a metric shouldn't need UI changes.
- **Ranking:** competition ranking ("1, 2, 2, 4"); ties sorted by state name. Each metric is ranked on its own — no cross-metric averaging (per README).
- **Stubbed algorithms:** superseded on 2026-12-01; see "Metrics, first pass".
- **Scope:** the 50 states only (no DC or territories) for now.
- **Editor settings:** `.vscode/settings.json` stays gitignored (personal). The shared baseline is committed as `.vscode/settings.example.json` for people to copy.
- **License:** MIT, copyright "Square States contributors".
- **Markdown formatting:** no hard line wraps; one line per paragraph or list item. Editing a wrapped paragraph usually rewraps most of it anyway, so wrapping doesn't shrink diffs. Prettier enforces this (`proseWrap: never` for `*.md`, run by `npm run format`), and markdownlint's line-length rule (MD013) is off. Table column style (MD060) is also off because Prettier formats tables, and its output for empty cells conflicts with MD060; column count (MD056) stays on since it catches broken tables.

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
- **Resolution:** 1:500k (~250 m detail, ~280k points) for calculations; outlines for drawing were first the Census 1:20m file (~10 km), later replaced by a simplified copy of the 1:500k data (see "UI, first pass"). Border length depends heavily on resolution (Maine and Maryland roughly double between 1:20m and 1:500k), so the scale is shown in the page footer.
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

## 2026-12-01 — Metrics, first pass

- **Measurement cache** (`src/lib/measure.ts`): each state is projected once per projection and option set; hull and boxes are computed on first use. The worker keeps one cache for the session, so after the first request in a projection, switching metric or option is near-instant (well under 100 ms for all 50 states).
- **Units:** lengths and areas are reported in meters and m² as measured in the chosen projection. For projections that aren't equal-area (Mercator, equirectangular) those aren't true ground values; the metrics only use ratios.
- **Unavailable results:** a metric returns `score: null` with a reason when it isn't defined for a state under the current options. Unavailable states aren't ranked; the UI lists them grouped by reason. The only current case is rotated boxes in 3D (every state), until that definition is settled (TODO section 5).
- **Open choices exposed as options rather than decided:** rotation (aspect ratio, box fill, box perimeter), rectangle vs. square box (box fill), and scoring for border length: distance |P − 4√A| / 4√A, or ratio P / 4√A, which also rewards round shapes (a circle scores ≈ 0.886). Box perimeter needs no scoring option: a box's perimeter is never below 4√A, so distance and ratio rank identically.
- **Projection options:** projections can declare options, like metrics; the first is equirectangular's standard parallel. Note that it can't affect box fill, since stretching x scales the state and its box equally; it changes aspect ratio and the border metrics.
- **3D border length:** d3's `geoLength` skips each polygon ring's closing edge, so rings are measured as closed lines instead. Found by a synthetic-square test.

## 2026-12-01 — Wikipedia's state dimensions (investigated, not adopted)

Question: can we reproduce the infobox "Length" and "Width" on Wikipedia (e.g. Ohio: 220 mi × 220 mi, 355 km × 355 km) as a metric definition?

Details, edit history and the research script are in [docs/wikipedia.md](docs/wikipedia.md). In short, Ohio's value traces back to one unsourced edit in February 2003 that added overview tables to all 50 states, whose figures match the (now offline) NETSTATE site word for word; NETSTATE's dimensions are mostly rounded to 10 miles and its method is described, on a few pages, only as "at its most distant points". The 355 km is NETSTATE's 220 mi converted; the 220 mi in today's infobox was added in 2006, also from NETSTATE.

- **No traceable method.** The infobox values (`length_mi`, `width_mi`, `length_km`, `width_km` in `Template:Infobox U.S. state`) are uncited in all but four states (Kansas cites NETSTATE; Texas, Michigan and North Carolina cite other sources), and the template documentation doesn't define them. The USGS booklet "Elevations and Distances in the United States", cited nearby for elevations, has no dimensions table. NETSTATE, the likely source for most states, never defines its method beyond "at its most distant points" on a few pages.
- **Values are inconsistent between states.** Compared with our 1:500k data for the 47 states with two plain numbers in miles (Hawaii has a length only, Iowa has none, Minnesota has a range), allowing length and width to be swapped: north–south × east–west extent (our 3D width/height) has a median difference of 9%, with 16 of 47 within 5%. Outliers suggest mixed definitions: California's length runs along its diagonal; Louisiana's and West Virginia's widths are about half the measured extent; Minnesota gives a range, 200–350 mi, against 369 mi across. Labels are swapped between states (Wyoming's "length" is east–west). An earlier pass compared the km fields of 46 states against other definitions too (smallest rotated box: median 12%; great-circle distance between extreme points: median 28%). Details in docs/wikipedia.md.
- **Ohio doesn't match under any definition tried:**
  - Census land boundary: 397 km north–south × 365 km east–west. Ohio's land does reach 41.98°N at the Pennsylvania line near Conneaut.
  - Including Lake Erie water to the Canadian border (Wikidata's extreme points, P1332–P1335, which are unreferenced; and the Commons map `Data:Ohio.map`, a 55-point Natural Earth outline): 434–436 km × 365 km.
  - 220 mi (355 km) is below all of these.
- **Decision:** don't add a Wikipedia-style definition. Our 3D width/height (north–south and east–west extent) is the closest consistent reading, and matches the method Brilliant Maps describes using the same 2024 Census files.

## 2026-12-02 — UI, first pass

- **Outlines** are a simplified copy of the 1:500k data (`states-display.topo.json`, 3% of removable vertices, 0.05 MB gzipped), loaded on the main thread and densified to 0.25° so long straight lat/long edges curve correctly in conic and azimuthal projections. A failed load only hides the outlines. The Census 1:20m file was used at first but drops small islands (e.g. the Northwestern Hawaiian Islands out to Kure Atoll at 178°W), so Hawaii's box, computed from 1:500k data, spanned empty ocean. Simplifying the same data keeps every part: each island is simplified as its own feature (mapshaper `keep-shapes` only protects whole features) and merged back, and quantization is 3e5 because coarser grids collapse the smallest islets. The simplified outline can still sit slightly inside or outside the box; the detail view says which data each comes from.
- **Island markers:** dotted gray circles (an annotation style that can't be mistaken for a round island) mark parts smaller than 1% of the drawing and at least 5% of its size from any visible part, but only when the visible parts span less than half of the drawing, i.e. when invisible islets explain most of its extent. In practice that's only Hawaii's northwestern chain; Florida's Dry Tortugas and the far Aleutians add little to their drawings' extent and aren't marked. The extent rule is a proxy that fits the current data, not the principle. The real reasons: Florida's and Alaska's islets sit among other small islands, so marking a few looked arbitrary, and they don't define the box edge; Hawaii's are spread out with no group nearby, and one sets the box corner. Intended rule, if the data or metrics change: circle very small islands, or island clusters, that are far from other land, including other islands. The size limit for a circle can grow slightly with distance from other land and near the box's border. Screen size or resolution could matter in some cases, but probably won't. Drawing order is outline, markers, box, then small parts (under 5% of the drawing) again, so an outlying island that defines a box edge, such as Kure Atoll at Hawaii's north-west corner, shows on top of the dashed line.
- **Same projection as the metric:** each result carries the [lon, lat] center its projection used, so the UI rebuilds the identical projection and the box (planar corners from the worker) lines up with the outline. Drawing uses the projection the current results were computed in, not the picker's value, which runs ahead while a new projection computes. Path building is a pure function in `src/lib/display.ts`.
- **3D:** there is no flat map, so states are drawn in the local equal-area projection, and the 3D box is drawn as what it is, a latitude/longitude box (parallels densified), so it appears curved. Its "width" is measured along the middle parallel, which the drawing makes visible (e.g. Alaska).
- **Quantities:** every box metric reports box width, height and area, so rows look the same across metrics; the border metric reports border length and area. Values use 3 significant figures, in km or miles (a picker option). The detail view explains how each projection's lengths and areas relate to the ground: Mercator enlarges areas by about 1/cos²(latitude); equirectangular with the equator by about 1/cos(latitude); equirectangular centered on the state's latitude keeps each state's total area within 0.2% of true (Alaska 1.2%), because its errors north and south of that latitude largely cancel (a test checks this).
- **Not ranked:** unranked states are listed by name and reason, without outlines. So far a metric is either available for every state or for none (rotated boxes in 3D), and the original concern, Alaska splitting across the antimeridian in flat projections, is handled by the boundary normalization.
- **Detail view:** a native `<dialog>` (Escape and backdrop click close it), showing a larger outline, all quantities and data notes.
- **URL state:** metric, projection, their options, row limit and units are kept in the query string with `history.replaceState` (no history entry per change). Defaults are left out; unknown or invalid values fall back to defaults. Option keys are shared between metric and projection options, which is fine while their names don't collide.
