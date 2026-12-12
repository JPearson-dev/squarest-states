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
- [ ] New metric: **Diagonal test** ("Kite" for short). Its own metric, in the same family as aspect ratio but distinct from it: it compares ratios of two lines, but has three parts and its own "Score as", which wouldn't fit as a box type under aspect ratio. A quadrilateral is a square exactly when its diagonals are at right angles, equal, and each crosses the other at its midpoint; this measures how close a state's two "diagonals" come to that.
  - Lines: the long line is the longest straight line across the state (its two farthest points). The short line is the longest line at right angles to it, anywhere along it, not only through its midpoint, so all four ends are extreme points ("corners"). Only the right angle is forced; the first version (short line through the long line's midpoint) forced 1.5 of the 3 parts of the test. On the globe both are great circles, so it needs no north, projection or grid.
  - Three parts, each clamped to 0–1, so a square scores 1 on all three: lengths, short ÷ long; crossing on the long line, 1 − 2 × (distance of the crossing from the long line's midpoint ÷ its length); crossing on the short line, the same for the short line. The long line always crosses the short one within its length (nothing lies beyond its ends), but the short line can stop before reaching the long line (curved states, crescents): that part is then 0, and the modal says it doesn't cross.
  - Score: the average of the three by default (multiplying is too harsh; the minimum jumps between parts). "Score as" picks the average or any one part, reusing the dropped border "Score as" pattern (`BORDER_SCORING_PARAM`). The modal shows all three parts and the average, marking the one ranked by. An average can hide one bad part (1, 1 and 0.4 average 0.8), which showing the parts covers. Kept in reserve: the geometric mean (cube root of the product), gentler than multiplying but still 0 when any part is 0, if the average's rankings look off.
  - Draw the two lines (no box: the state can stick out past the kite they make, so there's no fill).
  - Argument for: it doesn't rely on a concept of north and naturally uses great circles in both directions. It's fairly easy to implement.
  - Argument against: it's the least intuitive definition. People expect "long" and "wide" to run between sides facing up, down, left and right, not between points.
  - Argument against: small, distant points (like islands) can skew the results. But that's more an argument for allowing the exclusion of outlying islands.
  - NETSTATE: its pages say "at its most distant points", and the long line is that phrase taken literally. But the longest line overshoots NETSTATE's longer figure (median 0.88, 17 of 49 within 10%; docs/wikipedia.md), so it's at most a note in the Wikipedia write-up, not a reproduction of NETSTATE's method.
- [x] Additional box types
  - [x] **Widest at one latitude**, a box type in every projection, with a variant that also takes the longest single meridian as height (aspect ratio only). See DECISIONS.md, "Widest at one latitude".
    - [x] Rotated in 3D: pole 90° from the centroid, keeping the real pole where it does better. See DECISIONS.md.
    - [x] Compare rankings with the bounding box: differences come mainly from shape (diagonal or split states); islands move both, the bounding box usually more. See DECISIONS.md.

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
- [ ] **Widest straight line across**: a box type like "Widest at one latitude", but with rows that are geodesics. Pick an axis geodesic through the centroid (aligned: the central meridian; rotated: any direction); each row is the geodesic crossing it at right angles, so rows are the meridians of the axis's pole, 90° away, and width is a true straight-line distance. Height runs along the axis. Trade-offs: on a sphere two geodesic families can't cross at right angles everywhere, so the rows fan apart slightly and the band's area is a little under width × height (about 0.3% at the edges of a state 1,000 km across) instead of exactly equal; a tallest-column variant would measure along that pole's parallels, curved. Rotated, it barely differs from the current rotated widest (rows within about 0.001% of great circles). Aligned, it differs from real parallels by about 1% for Alaska, and rows heading east curve south of the parallels at both ends, so they're no longer latitudes. Closer to flat-map rows and the Diagonal test than to latitudes.
  - [ ] The above description might be slightly off. Define two axes as geodesics that meet with a right angle at the centroid. Width is measured with geodesics that cross one of those two axes and height with geodesics that cross the other. Both directions are measured with geodesics that relate via right angles, but the longest width and longest height might not cross with a right angle themselves. This works for longest,tallest. But it won't work for just widest, because we lose the parallels needed to measure a constant height across the width. The choice of the right angles being at the centroid might be a little arbitrary, but probably not too arbitrary: each axis uses a line where half of the state is on either side (at least if it were 2D, not sure about 3D in all cases).
- [ ] "Mainland only" option for multi-part states (largest part, or parts above an area threshold), e.g. for Michigan (?), Hawaii and island-heavy coastal states. For all metrics at once; see DECISIONS.md, "Islands affect both", for how much it moves widest and bounding box widths.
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
