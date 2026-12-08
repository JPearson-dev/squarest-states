/** Metadata about the committed boundary files. Keep in sync with scripts/build-boundaries.mjs. */
export const BOUNDARY_SOURCE = {
  name: 'US Census Bureau cartographic boundary files',
  year: 2024,
  url: 'https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html',
  license: 'Public domain (US federal government work)',
  /** Used for calculations. */
  calculation: { scale: '1:500,000', detailMeters: 250, path: 'data/states-500k.topo.json' },
  /**
   * Used only for drawing the list's small outlines: the calculation data simplified, keeping every
   * island. The detail view draws the calculation data itself.
   */
  display: {
    description: 'simplified from the same data (every island kept)',
    path: 'data/states-display.topo.json',
  },
} as const
