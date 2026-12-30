# TODO

The **initial** scope has been reached in terms of ranking. Remaining **launch** features are mainly exposition/contextualization and SEO.

## Launch

### Housekeeping

- [x] CI (GitHub Actions): `npm ci`, lint, type-check, test, build.
- [x] Hosting: GitHub Pages. Set Vite `base` to match
- [x] Give credit to libraries and data used
  - [x] Ship the libraries' license notices (MIT/ISC require them; the bundle strips license comments), e.g. a third-party licenses file generated at build time.
- [x] Dependabot, for npm and GitHub Actions.
  - [ ] Remove the ignore rule for TypeScript major updates in `.github/dependabot.yml` once typescript-eslint and vue-tsc (`@volar/typescript`) support TypeScript 7. As of 2026-12-15 their peer ranges are `<6.1.0` and `<7`.
- [x] A `<noscript>` message: the page is blank without JavaScript.
- [ ] Check on real devices (phone, tablet; Safari, Firefox) and run an accessibility check (Lighthouse or axe).

### Content

- [ ] An About page on the site's motivation
- [ ] Home page
- [ ] Page for each state
  - [x] Navigate to a state with: map-based picker, state name list, link from ranking list or modal
  - [x] Path URLs: the build writes a copy of `index.html` for each page and a `404.html` (DECISIONS.md, "Pages and state pages").
  - [x] Key rankings table, and samples with maps and similarly ranked states
  - [x] A comprehensive table: rank and value for every ranking in one projection, a preview on hover, rows link to the ranking's details (DECISIONS.md, "Pages and state pages").
  - [x] Swap the key rankings' sphere for an ellipsoid once added.
  - [x] Draw small states (Rhode Island, Delaware) from the full-resolution outline in the samples, as the modal does.
  - Exclude: one-line-of-symmetry box type & any box whose pole can move (DECISIONS.md, "Box types kept but left out of summaries"); aspect ratio with a widest box turned to any angle, and the diagonal test scored by one crossing part (DECISIONS.md, "Sensitivity check").
- [ ] A methodology description per metric: the calculation, pros and cons, and why it may differ from other "squarest states" lists.
  - This is more detailed than the relevant entries in the Glossary
- [ ] Simplify footer, especially for map picker page and about page. Maybe do something to hide some of the details on other pages, while still keeping it accessible?

### Projections, Metrics, and Boundaries

- [x] Sensitivity check (DECISIONS.md, "Sensitivity check").
- [x] **Boundaries** options (DECISIONS.md, "Boundary options")
  - [x] Full state territory (was "Full extent (Ocean)"): Census TIGER/Line state boundaries, which run to the territorial-water limit (3 nmi; 9 nmi for TX and FL's Gulf coast) and across the Great Lakes to the Canadian border.
  - [x] No oceans (includes Great Lakes): derived from the same two files: land territory plus the TIGER/Line water pieces in the Great Lakes, ocean pieces dropped.
  - [x] Land territory (includes interior water. Excludes Great Lakes and oceans)
  - [x] Mainland only: each state's largest part, with exceptions: MI keeps both peninsulas, HI its 8 main islands, NY keeps Long Island (large and populous). Other islands removed, including Kodiak and Alaska's other islands.
  - Where: the rankings page, as a path segment (`/rankings/<metric>/<projection>/<boundary>/` or similar, with public names), not a query parameter; and the state pages' full table, with a boundary picker beside its projection picker. Key rankings stay on land territory. Drawn outlines match the chosen boundary.
  - Ocean EEZ moved to Post Launch: no official per-state split, and not state territory.
  - SKIP: Remove interior lakes and waterways. We always (probably) include portions of non-great lakes on the edge of a state. And follow our data sources on where water becomes "land" interior to the state.
- [x] Add projections: common ellipsoids (WGS 84 only: the others wouldn't change a shown digit; DECISIONS.md, "Ellipsoid")

### Performance and SEO

- [ ] Build-time precomputation of metric results (the site keeps capability for computing live as well), for a faster first load or for expensive metrics.
  - [ ] Use pre-calculated values to improve loading speed and ensure the results aren't skipped by indexers
  - [ ] Effort level: a quick mode for live computation (today's approach) and a thorough mode for committed values, which refines great-circle boxes and the diagonal test on the ellipsoid instead of keeping the sphere's (DECISIONS.md, "Ellipsoid"). Precalculate every ellipsoid ranking, so the page never mixes quick and thorough results. Roughly 15 s per box type for all states, too slow live.
    - Proposed definitions on the ellipsoid, where the sphere's equivalent properties come apart: rectangle = four equal angles; parallelogram = opposite sides equal; trapezoid and Saccheri = their base-and-legs construction (geodesic base, equal geodesic legs at the base's prescribed angles); diagonal test = farthest pair and the line at right angles to it, both found on the ellipsoid.
    - Expected effect: each box meets its definition exactly (today off by up to 0.57° and 0.5% when turned); scores barely change (estimated around 0.001%, not yet measured). Update the labels, hints and detail note, which now say the shapes were found on the sphere.
- [ ] SEO: meta description and social preview tags (`og:title`, `og:description`, an image), so shared links look good.
- [ ] SEO: canonical pages per configuration

## Post Launch

- [ ] Visualizer for gaps between border and box (see ideas.md)
- [ ] Curvature Visualizer (see ideas.md)
- [ ] Settings for the modal's national map (a dropdown or gear menu), e.g. a different projection with the same bounding box or the curvature visualizer.
- [ ] Boundaries option: Ocean EEZ, the most expansive. There's no official per-state split of the federal 200 nmi zone, so it would be non-standard; could move to Ideas. As federal waters it isn't state territory, so it needs a name apart from "Full state territory". Likely source to research: BOEM's OCS administrative boundaries, which extend state lines seaward for revenue sharing (check coverage and licensing).
- [ ] Glossary: an entry per term with an anchor that hints, tips, descriptions and table headings link to; related terms linked to each other; small diagrams where words struggle; reachable from the header or an icon on tables. Terms and expectations in [draft-content.md](docs/draft-content.md), "Glossary".

## Ideas

### Style and Polish

- [ ] Modal: Show projection and other settings, so they aren't solely implied by the page under the modal
- [ ] Modal: Potentially reword the paragraph into topic-based bullet points for easier reference and digestion.
- [ ] Label the pole in views that allow moved poles. Maybe just in the modal's map of the country, not the modal's main view, and definitely not the ranking list's previews.
- [ ] Consider showing lines (for relevant metrics like the diagonal test, widest, and widest,tallest) in the modal's minimap.
- [ ] Make a dedicated Data sources page
- [ ] Move Data sources and Third-party licenses into a proper footer

### Pages and Views

- [ ] Side-by-side ranking comparison: a handful of metrics, each shown relative to one reference metric (up/down arrows for how far each state moves from its reference rank). Rather than a full metric × state table, which would be very large and of unclear value.
- [ ] List states by how many metrics they are ranked "well" by. Sort of like a medal table. But with columns like "1st", "Top 5", "Top 10", "Top 25", and "Bottom 10" containing counts. This would effectively be a "sensitivity to definition" summary, but some definitions themselves have sensitivity to small adjustments including search quality.
- [ ] Additional curated analyses.
  - Same exclusions as the per-state view.

### Metrics and Options

- [ ] Group boundaries, metrics, and projections into separate option groups
- [x] Move the ranking page's metric and projection from the query string into the path (`/rankings/aspect-ratio/sphere/`), with public names (DECISIONS.md, "Pages and state pages").
- [ ] Add metric: Widest and tallest using only geodesics
- [ ] Add projection: State Plane Coordinate System
- [ ] Add metric: inner bounding box
  - Expect sensitivity issues. This search may be harder than the outer box.
- [ ] Add metric: clamp bounding box (boxes in & out)
  - Aligned to each other: rotation and edge type, not necessarily center.
  - HI and MI might not play nice with this. But that's fine.
- [ ] Improve sensitivity handling
  - [ ] Better expose sensitivity information, such as rank variation range
  - [ ] Consider offering TIGER maps (higher res, but needs clipping layers and files are big)
  - [ ] Script that fuzzes inputs to check sensitivity
  - Options requiring a search:
    - [ ] Use higher resolution search for pre-saved results
    - [ ] Offer higher resolution search in the browser
    - [ ] Untested: is variation on fragile options from search or map detail?
      - Affects the hint warnings
