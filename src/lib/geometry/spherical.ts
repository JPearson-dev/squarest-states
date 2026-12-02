/** Measurements on the sphere (the `geodesic` projection). */
import { geoArea, geoLength } from 'd3-geo'
import type { MultiLineString, MultiPolygon } from 'geojson'
import { EARTH_RADIUS_M } from './projection'

/** Area in m². Expects rings oriented for d3 (see `rewindForD3`). */
export function sphericalArea(geometry: MultiPolygon): number {
  return geoArea(geometry) * EARTH_RADIUS_M ** 2
}

/**
 * Total boundary length in meters, holes included, edges as great-circle arcs.
 *
 * Measured as closed line strings: d3's `geoLength` on a Polygon skips each ring's closing edge,
 * which matters for small islands with few vertices.
 */
export function sphericalPerimeter(geometry: MultiPolygon): number {
  const lines: MultiLineString = {
    type: 'MultiLineString',
    coordinates: geometry.coordinates.flat(),
  }
  return geoLength(lines) * EARTH_RADIUS_M
}

/**
 * Working definition of width and height on the sphere (DECISIONS.md, "Projections"):
 * - height: the state's latitude span, measured along a meridian;
 * - width: its longitude span, measured along the parallel halfway between its north and south
 *   extremes.
 * Longitudes must be contiguous (see `unwrapLongitudes`). To be revisited along with rotated boxes
 * in 3D.
 */
export function sphericalExtent(geometry: MultiPolygon): { width: number; height: number } {
  let minLon = Infinity
  let maxLon = -Infinity
  let minLat = Infinity
  let maxLat = -Infinity
  for (const poly of geometry.coordinates)
    for (const [lon, lat] of poly[0] ?? []) {
      if (lon! < minLon) minLon = lon!
      if (lon! > maxLon) maxLon = lon!
      if (lat! < minLat) minLat = lat!
      if (lat! > maxLat) maxLat = lat!
    }
  const rad = Math.PI / 180
  const midLat = ((minLat + maxLat) / 2) * rad
  return {
    width: (maxLon - minLon) * rad * Math.cos(midLat) * EARTH_RADIUS_M,
    height: (maxLat - minLat) * rad * EARTH_RADIUS_M,
  }
}
