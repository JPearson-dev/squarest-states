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
- [x] New metric: **Diagonal test** ("Kite" for short). Its own metric, in the same family as aspect ratio but distinct from it: it compares ratios of two lines, but has three parts and its own "Score as", which wouldn't fit as a box type under aspect ratio. A quadrilateral is a square exactly when its diagonals are at right angles, equal, and each crosses the other at its midpoint; this measures how close a state's two "diagonals" come to that. See DECISIONS.md, "Diagonal test".
  - [x] Show more info on measurements in the modal. For instance, giving (x mi / y mi) or specifying that is the arithmetic mean in tooltips.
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

## Later

### Style and Polish

- [x] Show in-line math using a math display library
- [ ] Option to view a state's extent on an interactive 3d globe (see README)
- [ ] Option to reproject a flat projection's bounding box back onto the globe (inverse-project its corners, densifying the edges) to show and measure how much the "rectangle" bends or distorts in 3D. Possibly mostly noise, but useful for seeing projection effects. Partly done: the detail view's tips give the box's middle lines, sides and perimeter on the globe (`src/lib/globeLengths.ts`); drawing the reprojected box on a globe view is still open.
- [ ] UI cleanup
  - [ ] Improve appearance of the controls overall
  - [ ] Improve modal overall
    - [ ] Show projection and other settings, so they aren't solely implied by the page under the modal
    - [ ] Potentially reword the paragraph into topic-based bullet points for easier reference and digestion.
    - [ ] Maybe: Settings for the detail view's national map (a dropdown or gear menu), e.g. a different projection with the same bounding box.
- Any code quality cleanup passes
- Label the pole in views that allow moved poles. Maybe just in the modal's map of the country, not the modal's main view, and definitely not the ranking list's previews.
- Consider showing lines (for relevant metrics like the diagonal test, widest, and widest,tallest) in the modal's minimap.
- [ ] For normal bounding boxes, show gap between line and the border? Might only be on hover and mutually exclusive with line type. Hovertip shows area. Might also show an exaggerated version of the gaps, reflected across the line. This would be multiplied by whatever gives a fixed amount of width. Corners would need to be handled specially. Maybe go in diagonally from the corner until it hits the border? That seems like it would stop arbitrarily early, but we otherwise risk the area below the main part of the state swamping the interesting part. Maybe we zoom one section at a time? And it's then a separate bar next to the chart, that states the current zoom and the zoom adjusts continuously as you move the cursor up and down the side. This is mainly of interest for states like Colorado that look smooth on a side but aren't.

### Pages and Views

- [ ] Consider option to show a view based on one state, maybe with a map-based picker and state name list as the two ways to navigate to the right state.
  - Leave out the one-line-of-symmetry box type and any box whose pole can move (DECISIONS.md, "Box types kept but left out of summaries").
- [ ] Side-by-side ranking comparison, with up/down arrows against a secondary metric.
- [ ] A table with many rankings.
- [ ] A curated home page of analyses.
  - Same exclusions as the per-state view.

### Performance and SEO

- [ ] Build-time precomputation of metric results (the site keeps capability for computing live as well), for a faster first load or for expensive metrics.
- [ ] SEO: canonical pages per configuration
  - [ ] Also using pre-calculated values to improve loading speed and ensure the results aren't skipped by indexers

### Metrics and Options

- [ ] "Mainland only" option for multi-part states (largest part, or parts above an area threshold), e.g. for Michigan (?), Hawaii and island-heavy coastal states. For all metrics at once; see DECISIONS.md, "Islands affect both", for how much it moves widest and bounding box widths.
- [ ] "Include water territory" boundary option.
  - [ ] Potentially multiple definitions available: ocean territory, ocean eez, great lakes, internal lakes and waterways
  - [ ] We currently have metrics and projections. This might be a "border definitions" or similar kind of thing. Alternate map definition files could potentially be here, but probably not. With three categories of settings, it may make sense to put them in sidebar groups and allow them to be collapsed by group.
- [ ] Offer common elipsoids in addition to a sphere. This can impact the third significant digit. Should be simple enough for flat operations, but it could be a bit harder for 3d definitions that rotate. Mostly code complexity not compute difficulty, other than a likely small increase in descent optimization. Optionally, we could orient things on a sphere and then just calculate the metrics on the spheroid. This should be very close to accurate and would be fairly simple to implement.
- [ ] **Widest and tallest metric using only geodesics**: Define two axes as geodesics that meet with a right angle at the centroid. Width is measured with geodesics that cross one of those two axes and height with geodesics that cross the other. Both directions are measured with geodesics that relate via right angles, but the longest width and longest height might not cross with a right angle themselves. This works for widest,tallest. But it won't work for just widest, because we lose the parallels needed to measure a constant height across the width. The choice of the right angles being at the centroid might be a little arbitrary, but probably not too arbitrary. Alternatively, both axes are defined to cut the state in half by area and meet at a right angle. This will generally produce extremely similar values to the existing widest and tallest metric, so it probably won't significantly reorder the results, but it avoids using non-shortest lines. An aligned variant needs to figure out what it chooses to be aligned with, because it can't align to both real meridians and real parallels if everything is a geodesic.
- [ ] State Plane Coordinate System projection. This is the official flat representation of each state, but they can have multiple zones and be fiddly.
- [ ] Metrics that need more theory: number of corners, linear sides, square corners. Not sure these exist in a meaningful way. Mainly keeping around as something to maybe think about sometimes.
- [ ] Ideas: matching in/out area boxes, roundness/triangle-ness. Probably not.
