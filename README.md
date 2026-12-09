# Squarest States

Explore how square each US state is!

## Metrics

**Simple metrics:**

- Closeness to: height = width
  - Maybe min(height, width)/max(height,width) (or vice versa). This avoids tall and squat states from being rated differently.
  - Assume north/south axis? If allowing a bounding box to be rotated, there is probably guaranteed to be a square box at certain rotations. So should pick the smallest rectangular bounding box, not the squarest.
- Portion of bounding box filled
  - area / (height * width)
  - Can fix the box to north/south axis or allow it to be rotated to get the best fit.
  - Can force it to be square or just rectangular.
  - For a square bounding box and north/south axis, this will be roughly the same as height = width, but will penalize unfilled areas more.
- Actual border length closeness to ideal square border length
  - ((ideal sq border length, ~ 4 \* sqrt area) - (actual border length)) / (ideal)
  - May need adjustment for 3d
  - May need to consider that an circle is more efficient, and that a square is not the only way to approach this border length given the area.
- Bounding box closeness to ideal border length
  - ((ideal sq border length, ~ 4 \* sqrt area) - (2 \* height + 2 \* width)) / (ideal)
  - May need adjustment for 3d
  - How are height and width measured? on a north/south aligned grid? Or allowed to rotate?
  - Need to consider possibility of circleness interfering

**Metrics that need a better theory of what they mean and how they work:**

- Number of corners/vertices?
  - maybe allow variables for how the corners are defined. E.g. requiring each line to have a minimum length or combining edges when they are "close enough". But this might still leave a question of how the edges are optimized if an edge can be dropped at minimal "cost", do we allow a slightly less accurate drawing? Maybe the input parameters just indicate how relaxed we let it be. Then we allow any choice of vertices that satisfies those parameters. The vertices form a finite cycle, so maybe we just sort of slide the starting vertex around the outside with some degree of granularity for search and pick the best? There might be optimizations to avoid trying too many different places. An input rule may be needed to control what is allowed; we don't want to allow lines to pass straight through the middle. The controls should maybe be allowed to be defined in terms of % of min or max of width and height, or maybe border length, instead of only being in terms of miles.
- Linear sides
  - How would this be measured?
- Square corners
  - How would this be measured?
- Search for other metrics to define "squareness"

Note: The convention for measuring areas is already to use flat sea-level area. The area gain for high-elevation states is very small, with Colorado's distance from the earth's center being 2km added to 6,371km, for around 70 sq mi difference when the calculated area is 104k mi. Slope faces also could create additional surface area and are ignored by convention. This project keeps these conventions.

## Common Variables

**Projection:**

- 3d geometry
- Local per-state projection (Lambert azimuthal equal-area centered on each state)
- Albers equal-area conic (standard US map)
- Mercator
- Equirectangular (raw lat/long)
- Later: State Plane Coordinate System (each state's official projection; Lambert conformal conic or transverse Mercator depending on the state). More authentic than the generic local projection, but fiddlier: some states have several zones and the zone definitions need to be sourced.
- More?
  - Anything that peels like an orange will cause issues due to gaps and the choice of center.
  - Some projections might need to allow changing where the projection places the "north" pole or where it is centered.

**Boundary:**

- Use land border
- Include water territory along the border (lake or ocean)

**Ideas (DELAY):**

- Instead of bounding boxes (all territory in the box), require the gaps inside and territory outside of the box to match.
  - May need an additional constraint such as requiring the territory outside to be distributed around the outside of the box? Actually: Just maximize the territory inside the box.
  - The box would have the same area as the state. So this might not say much, especially if constrained to a square. But it might mean something for rectangular states.
    - Maybe we compare the two rectangular boxes?
- Check for circle-ness/roundness or triangle-ness instead of squareness
- For 3D, consider putting the state at the top of a globe and letting the user spin it, with a reference next to it for how the state is oriented. The zoom on the globe shows the curvature of the earth covered by the state along the current viewing angle relative to the state's center of mass or similar.
  - In theory this could be a single arc, or an arc through the full viewing area with a section of it in a different color.
  - But showing some 3d details could be useful. Perhaps you can see how far "down" the state goes in the middle of that arc. We could consider other poles that intersect (or don't!) the state and views that aren't directly from the side, but I think that would be easiest to make sense of. It can be explored.
  - There's also a question of how much neighboring states should be shown or labelled.
  - Modes related to this could be controlled by settings, some of which would be a visible mutliple-choice-toggle, or in settings for a particular view.
  - How and when to show other map views isn't yet decided anyways.

## UI

- Modular design

**Initially:**

- Support a picker for metric and a picker for projection, and then any remaining inputs needed.
- Assume land border
- Show a ranked list of outputs. Optionally truncated to top 5 or 10.
- Preferably, show relevant map quantities or outlines next to the result. Or else show it in a modal.

**Later:**

- Might show a curated set of analyses on a home page, with a link to the more interactive parts
- Support comparisons of two rankings side by side
  - For instance, one main one for order with green-up-arrows and red-down-arrows to show how ratings changed relative to a secondary metric's ordering
- Support a table with many rankings

**Avoid:**

- Averaging squareness across metrics, unless there is a good reason

**Old notes:**

- header to jump between tables, hide descriptions, and change #/table shown
- write a paragraph describing motivations for site, and description for each table including calculation and pros and cons. I've seen some lists of the squarest states, but they don't explain their methodology. Some of them seem to rank rectangular states higher than square ones.
  - Ohio's equal width and height is kind of crazy to see when looking at wikipedia

## Development

Requires Node `^22.18` or `>=24.12`.

```sh
npm install
npm run dev        # Vite dev server on http://localhost:5173
npm run test:unit  # Vitest
npm run lint       # Oxlint + ESLint
npm run format     # Prettier
npm run build      # type-check + production build
npm run data:boundaries  # re-download Census boundaries into public/data/
```

For the recommended editor settings (Prettier on save, file nesting), copy `.vscode/settings.example.json` to `.vscode/settings.json`. The real `settings.json` is gitignored so personal settings stay local.

Calculation and ranking code lives in `src/lib/` (plain TypeScript, no Vue); UI lives in `src/App.vue` and `src/components/`. See [DECISIONS.md](DECISIONS.md).

## License

[MIT](LICENSE)
