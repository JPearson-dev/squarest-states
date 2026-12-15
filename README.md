# Squarest States

Explore how square each US state is!

## Options

**Metrics:**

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

**Projection:**

- Sphere
- Local per-state projection (Lambert azimuthal equal-area centered on each state)
- Albers equal-area conic (standard US map)
- Mercator
- Equirectangular (raw lat/long)
- Later: Spheroid(s)
- Later: State Plane Coordinate System (each state's official projection; Lambert conformal conic or transverse Mercator depending on the state). More authentic than the generic local projection, but fiddlier: some states have several zones and the zone definitions need to be sourced.

**Boundaries:**

- Use land border
- Include water territory along the border (lake or ocean)

Note: The convention for measuring areas is already to use flat sea-level area. The area gain for high-elevation states is very small, with Colorado's distance from the earth's center being 2km added to 6,371km, for a gain of 70 sq mi on the calculated area of 104k mi. Slope faces also create additional surface area and are ignored by convention. This project keeps these conventions.

## UI

**Initially:** DONE

- Controls to choose a metric, projection, and other settings
- Only use land borders
- Show a ranked list of outputs
- Show relevant map quantities or outlines in the ranked list and state modals

**Later:**

- Might show a curated set of analyses on a home page, with a link to the more interactive parts
- Support comparisons of two rankings side by side
  - For instance, one main one for order with green-up-arrows and red-down-arrows to show how ratings changed relative to a secondary metric's ordering
- Support a table with many rankings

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

Open tasks are in [TODO.md](TODO.md).

## License

[MIT](LICENSE)
