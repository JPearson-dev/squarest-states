# Idea Scratchpad

## Map UI

- With three categories of settings, it may make sense to put them in sidebar groups and allow them to be collapsed by group.

### Visualizer for gaps between border and box

For normal bounding boxes, show gap between line and the border? Might only be on hover and mutually exclusive with line type. Hovertip shows area. Might also show an exaggerated version of the gaps, reflected across the line. This would be multiplied by whatever gives a fixed amount of width. Corners would need to be handled specially. Maybe go in diagonally from the corner until it hits the border? That seems like it would stop arbitrarily early, but we otherwise risk the area below the main part of the state swamping the interesting part. Maybe we zoom one section at a time? And it's then a separate bar next to the chart, that states the current zoom and the zoom adjusts continuously as you move the cursor up and down the side. This is mainly of interest for states like Colorado that look smooth on a side but aren't.

### Curvature Visualizer

- For 3D, consider putting the state at the top of a globe and letting the user spin it, with a reference next to it for how the state is oriented. The zoom on the globe shows the curvature of the earth covered by the state along the current viewing angle relative to the state's center of mass or similar.
  - In theory this could be a single arc, or an arc through the full viewing area with a section of it in a different color.
  - But showing some 3d details could be useful. Perhaps you can see how far "down" the state goes in the middle of that arc. We could consider other poles that intersect (or don't!) the state and views that aren't directly from the side, but I think that would be easiest to make sense of. It can be explored.
  - There's also a question of how much neighboring states should be shown or labelled.
  - How and when to show other map views isn't yet decided anyways.

### Show map transformations (low priority)

- Animate the map moving between projections (directly between them)
- Specifically animate the projection happening from the globe, showing where the plane is, where the rays are, etc.
- Option to reproject a flat projection's bounding box back onto the globe (inverse-project its corners, densifying the edges) to show and measure how much the "rectangle" bends or distorts in 3D. Possibly mostly noise, but useful for seeing projection effects.
  - Many measurements from the globe are already reported in the state modals

## Projections

- Ellipsoids: Offer common ellipsoids in addition to a sphere. This can impact the third significant digit. Should be simple enough for flat operations, but it could be a bit harder for 3d definitions that rotate. Mostly code complexity not compute difficulty, other than a likely small increase in descent optimization. Optionally, we could orient things on a sphere and then just calculate the metrics on the spheroid. This should be very close to accurate and would be fairly simple to implement.
- State Plane Coordinate System projection. This is the official flat representation of each state, but they can have multiple zones and be fiddly.
- Discarded: Anything that peels like an orange will cause issues due to gaps and the choice of center.

## Metrics

### Widest and tallest metric using only geodesic

Define two axes as geodesics that meet with a right angle at the centroid. Width is measured with geodesics that cross one of those two axes and height with geodesics that cross the other. Both directions are measured with geodesics that relate via right angles, but the longest width and longest height might not cross with a right angle themselves. This works for widest,tallest. But it won't work for just widest, because we lose the parallels needed to measure a constant height across the width. The choice of the right angles being at the centroid might be a little arbitrary, but probably not too arbitrary. Alternatively, both axes are defined to cut the state in half by area and meet at a right angle. This will generally produce extremely similar values to the existing widest and tallest metric, so it probably won't significantly reorder the results, but it avoids using non-shortest lines. An aligned variant needs to figure out what it chooses to be aligned with, because it can't align to both real meridians and real parallels if everything is a geodesic.

### Misc Metrics (Unlikely to Implement)

These metrics that need more theory on what they actually measure, how they do it, and why they matter.

- Number of corners
  - maybe allow variables for how the corners are defined. E.g. requiring each line to have a minimum length or combining edges when they are "close enough". But this might still leave a question of how the edges are optimized if an edge can be dropped at minimal "cost", do we allow a slightly less accurate drawing? Maybe the input parameters just indicate how relaxed we let it be. Then we allow any choice of vertices that satisfies those parameters. The vertices form a finite cycle, so maybe we just sort of slide the starting vertex around the outside with some degree of granularity for search and pick the best? There might be optimizations to avoid trying too many different places. An input rule may be needed to control what is allowed; we don't want to allow lines to pass straight through the middle. The controls should maybe be allowed to be defined in terms of % of min or max of width and height, or maybe border length, instead of only being in terms of miles.
- Linear sides
- Square corners
- Matching in/out area boxes
  - May need an additional constraint such as requiring the territory outside to be distributed around the outside of the box? Actually: Just maximize the territory inside the box.
  - The box would have the same area as the state. So this might not say much, especially if constrained to a square. But it might mean something for rectangular states.
    - Maybe we compare the two rectangular boxes?
- Roundness
- Triangle-ness
- The diagonals test, but based on four corners, which might not be easy to define for all states
- Avoid: Averaging squareness across metrics, unless there is a good reason

## Boundaries

- Alternate map definition files could potentially be supported, but probably not.

## Misc Notes

Note: The convention for measuring areas is already to use flat sea-level area. The area gain for high-elevation states is very small, with Colorado's distance from the earth's center being 2km added to 6,371km, for around 70 sq mi difference when the calculated area is 104k mi. Slope faces also could create additional surface area and are ignored by convention. This project keeps these conventions.

- [USGS cheatsheet for projections](https://pubs.usgs.gov/gip/70047422/report.pdf)
