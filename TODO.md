# TODO

The **initial** scope has been reached in terms of ranking. Remaining **launch** features are mainly visualization, boundaries, exposition/contextualization, and SEO.

## 0. Housekeeping

- [ ] CI (GitHub Actions): `npm ci`, lint, type-check, test, build.
- [ ] Hosting (undecided): Cloudflare Workers deployed from a GitHub Action, or GitHub Pages. Set Vite `base` to match once chosen.

## 1–5. Done

Boundary data, geometry primitives, the first pass of metrics, initial list and modal UI, and second pass on metrics are done. Choices are recorded in DECISIONS.md; the full checklists are in git history.

## 6. Content

- [ ] A short intro on the site's motivation (README "Old notes").
- [ ] A methodology description per metric: the calculation, pros and cons, and why it may differ from other "squarest states" lists.

## Later

### Style and Polish

- [ ] Visualizer for gaps between border and box (see ideas.md)
- [ ] Curvature Visualizer (see ideas.md)
- [ ] Settings for the modal's national map (a dropdown or gear menu), e.g. a different projection with the same bounding box or the curvature visualizer.
- [ ] Modal: Show projection and other settings, so they aren't solely implied by the page under the modal
- [ ] Modal: Potentially reword the paragraph into topic-based bullet points for easier reference and digestion.
- [ ] Label the pole in views that allow moved poles. Maybe just in the modal's map of the country, not the modal's main view, and definitely not the ranking list's previews.
- [ ] Consider showing lines (for relevant metrics like the diagonal test, widest, and widest,tallest) in the modal's minimap.

### Pages and Views

- [ ] Page for each state
  - [ ] Navigate to a state with: map-based picker, state name list, link from ranking list or modal
  - Exclude: one-line-of-symmetry box type & any box whose pole can move. (DECISIONS.md, "Box types kept but left out of summaries").
- [ ] Side-by-side ranking comparison, with up/down arrows against a secondary metric.
- [ ] A table with many rankings.
- [ ] A curated home page of analyses.
  - Same exclusions as the per-state view.

### Performance and SEO

- [ ] Build-time precomputation of metric results (the site keeps capability for computing live as well), for a faster first load or for expensive metrics.
- [ ] SEO: canonical pages per configuration
  - [ ] Use pre-calculated values to improve loading speed and ensure the results aren't skipped by indexers

### Metrics and Options

- [ ] **Boundaries** options
  - [ ] Full extent (Ocean EEZ) (most expansive option)
  - [ ] Full extent (Ocean)
  - [ ] No Ocean
  - [x] Land borders (includes interior water. Excludes great lakes and oceans)
  - [ ] Mainland only (MI keeps UP. HI keeps main islands. Most other islands removed.)
  - SKIP: Remove interior lakes and waterways.
    - May need to consider where any lakes directly between states are, if any
- [ ] Add projections: common elipsoids
- [ ] Sensitivity check: compute every metric at 1:500k, 1:5m and 1:20m (Census files, downloaded separately) and see whether the rankings change. Only border length is expected to move much.
- [ ] Group boundaries, metrics, and projections into separate option groups
- [ ] Widest and tallest metric using only geodesics
- [ ] Add projection: State Plane Coordinate System
