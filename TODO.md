# TODO

Next steps to reach the **initial** scope in the README: simple metrics, the listed projections, land borders, and a ranked list with outlines. "Later" README items are at the bottom.

## 0. Housekeeping

- [ ] CI (GitHub Actions): `npm ci`, lint, type-check, test, build.
- [ ] Hosting (undecided): Cloudflare Workers deployed from a GitHub Action, or GitHub Pages. Set Vite `base` to match once chosen.

## 1–4. Done

Boundary data, geometry primitives, the first pass of metrics, and the UI are done. Choices are recorded in DECISIONS.md; the full checklists are in git history.

## 5. Metric decisions (once rankings can be visualized)

- [x] Scoring for each border metric: |difference|, signed, or a circle-based comparison (circles are more efficient). Scoring and ranking may differ per metric.
- [x] Box types in 3D, chosen with a 3D-only option ("Box shape", or "Box type" beside "Box proportions"), each aligned or rotated. A quadrilateral with great-circle sides can't have four right angles on a sphere (its angles add up to more than 360°), so "rectangle" splits into several shapes (`src/lib/geometry/greatCircleBoxes.ts`, `latLongBox.ts`):
  - [x] Latitude and longitude lines: right angles, curved sides. Rotated, the lines are drawn around whichever pole gives the smallest area.
  - [x] Decide whether to limit how close the moved pole can get: no, the pole stays free, with a note above the list.
  - [x] Spherical rectangle: four equal angles just over 90°, two lines of symmetry.
  - [x] Spherical parallelogram: opposite sides and angles equal.
  - [x] Isosceles trapezoid: one line of symmetry.
  - [x] Saccheri quadrilateral: right angles along its base, one line of symmetry.
  - [x] For aligned boxes in 3D, use globe values for area and perimeter
- [ ] Sensitivity check: compute every metric at 1:500k, 1:5m and 1:20m (Census files, downloaded separately) and see whether the rankings change. Only border length is expected to move much.
- [x] Record the choices in DECISIONS.md, keeping rejected options available as parameters where they're still interesting.
- [ ] Additional box types
  - [ ] **Widest at one latitude**, a new box type ("Box type" in every projection; 2D's current behavior becomes "Bounding box"). URL keys can be renamed before launch.
    - Width: the widest distance at a single latitude between the state's outermost land points (across water or other states, e.g. Michigan, the Chesapeake). Measured along the parallel, not the geodesic between the same points: it keeps "at one latitude" literal and matches the lat/long box's middle-parallel width, and the two barely differ (rough spans: Wyoming 0.03%, Texas 0.06%, Montana 0.11%, Alaska about 1%). A score-as-like option could be added if that ever matters.
    - Height: the full north–south extent, along a meridian. Meridians measure north–south distance well wherever they're taken, so clamping only makes sense east–west unless the pole can move.
    - Box (for fill and drawing): a band of constant width W whose sides, at each latitude, sit W/2 either side of the middle of that latitude's land. Every latitude is at most W wide, so the band contains the whole state. On the globe its area is exactly W × height (widths along parallels, heights along meridians), so fill is state area / (W × height), never above 1. The sides wobble with the state's shape.
    - No square or rectangle choice ("Box proportions" hidden).
    - Orientation: aligned only in 3D. In 2D it can rotate with the map's axes.
    - Projections: no flat projection gives 3D's values for this type (equirectangular widths are only true at one latitude, Mercator distorts both directions, and parallels curve in local and Albers). So 3D gets a note at the top of the list that its values are measured, and every flat projection a warning that it's a visual comparison of map height and widest width (qualitative, even though numbers are shown). Reports, tables and summary pages use 3D only. Rejected: picking points on the map and measuring between them on the globe, which gives neither a true map value nor a true globe one (globe lengths could go in tips, as for other map boxes).
    - Excluded Variant: longest single meridian for height as well as the widest parallel for width. W × height can then be less than the state's area (California, which runs diagonally), so fill isn't meaningful and there's no clear box to draw. Aspect ratio would be non-sense as well.
    - Later, rotated in 3D: any family of parallels on a sphere is a moved pole, and the lines across them (meridians) always converge, so both directions can't stay parallel. The least distortion is with the pole 90° from the centroid, putting the state on that pole's equator, with the compass direction as the one free parameter: a smooth one-dimensional search, unlike the bumpy pole search. Catch: aligned uses the real pole, which isn't one of those, so rotated could do worse than aligned for some states.
    - Check: one latitude sets the width, so a single peninsula or island can move a score a lot (as with bounding boxes). Compare rankings with the bounding box to see which states move most.
  - [ ] Longest diagonal plus perpendicular length from middle? Probably show the two lines on the map, even though they're implied by the bounding box. Maybe use a "smart" version where this is only used when the resulting value is better than a square? This might not give much value.

## 6. Content

- [ ] A short intro on the site's motivation (README "Old notes").
- [ ] A methodology description per metric: the calculation, pros and cons, and why it may differ from other "squarest states" lists.

## Later (from README, plus new ones)

- [ ] Show in-line math using a math display library
  - [ ] Also fix anything like "1 = fills it exactly." to be less short-hand like in the way it mixes english and math.
- [ ] Consider option to show a view based on one state, maybe with a map-based picker and state name list as the two ways to navigate to the right state.
  - Leave out the one-line-of-symmetry box type and any box whose pole can move (DECISIONS.md, "Box types kept but left out of summaries").
- [ ] Option to view a state's extent on an interactive 3d globe (see README)
- [ ] Build-time precomputation of metric results (the site keeps capability for computing live as well), for a faster first load or for expensive metrics.
- [ ] "Mainland only" option for multi-part states (largest part, or parts above an area threshold), e.g. for Michigan (?), Hawaii and island-heavy coastal states.
- [ ] Option to reproject a flat projection's bounding box back onto the globe (inverse-project its corners, densifying the edges) to show and measure how much the "rectangle" bends or distorts in 3D. Possibly mostly noise, but useful for seeing projection effects. Partly done: the detail view's tips give the box's middle lines, sides and perimeter on the globe (`src/lib/globeLengths.ts`); drawing the reprojected box on a globe view is still open.
- [ ] State Plane Coordinate System projection. This is the official flat representation of each state, but they can have multiple zones and be fiddly.
- [ ] "Include water territory" boundary option.
  - [ ] Potentially multiple definitions available: ocean territory, ocean eez, great lakes, internal lakes and waterways
  - [ ] We currently have metrics and projections. This might be a "border definitions" or similar kind of thing. Alternate map definition files could potentially be here, but probably not. With three categories of settings, it may make sense to put them in sidebar groups and allow them to be collapsed by group.
- [ ] Side-by-side ranking comparison, with up/down arrows against a secondary metric.
- [ ] A table with many rankings.
- [ ] A curated home page of analyses.
  - Same exclusions as the per-state view.
- [ ] Metrics that need more theory: number of corners, linear sides, square corners.
- [ ] Ideas: matching in/out area boxes, roundness/triangle-ness.
- [ ] UI cleanup
  - [ ] Improve appearance of the controls overall
  - [ ] Improve modal overall
    - [ ] Show projection and other settings, so they aren't solely implied by the page under the modal
    - [ ] Potentially reword the paragraph into topic-based bullet points for easier reference and digestion.
    - [ ] Maybe: Settings for the detail view's national map (a dropdown or gear menu), e.g. a different projection with the same bounding box.
- [ ] SEO: canonical pages per configuration
  - [ ] Also using pre-calculated values to improve loading speed and ensure the results aren't skipped by indexers
- [ ] Use an elipsoid instead of a sphere. This can impact the third significant digit. Should be simple enough for flat operations, but it could be a bit harder for 3d definitions that rotate. Mostly code complexity not compute difficulty, other than a likely small increase in descent optimization. Optionally, we could orient things on a sphere and then just calculate the metrics on the spheroid. This should be very close to accurate and would be fairly simple to implement.
