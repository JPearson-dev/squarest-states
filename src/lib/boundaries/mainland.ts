import { geoArea } from 'd3-geo'
import type { MultiPolygon } from 'geojson'
import type { StateBoundary } from '../types'

/**
 * How many of a state's largest pieces of land its mainland is: one unless listed. Michigan's two
 * peninsulas are separated by the Straits of Mackinac; Hawaii's eight main islands are its
 * mainland. Long Island needs no exception: the land file joins it to the rest of New York.
 */
const MAINLAND_PARTS: Readonly<Record<string, number>> = { MI: 2, HI: 8 }

/**
 * A state's mainland: its largest polygons by area (see `MAINLAND_PARTS`), in their original
 * order. Expects d3-oriented rings, as `parseBoundaries` returns.
 */
export function mainlandOf(code: string, geometry: MultiPolygon): MultiPolygon {
  const keep = MAINLAND_PARTS[code] ?? 1
  const kept = new Set(
    geometry.coordinates
      .map((polygon, i) => ({ i, area: geoArea({ type: 'Polygon', coordinates: polygon }) }))
      .sort((a, b) => b.area - a.area)
      .slice(0, keep)
      .map((p) => p.i),
  )
  return { ...geometry, coordinates: geometry.coordinates.filter((_, i) => kept.has(i)) }
}

/** Every state's mainland (see `mainlandOf`). */
export const mainlandOnly = (boundaries: StateBoundary[]): StateBoundary[] =>
  boundaries.map((b) => ({ ...b, geometry: mainlandOf(b.state.code, b.geometry) }))
