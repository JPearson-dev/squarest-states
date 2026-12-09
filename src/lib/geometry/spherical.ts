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
 * Longitudes must be contiguous (see `unwrapLongitudes`). Rotated boxes in 3D are spherical
 * rectangles instead (see `minSphericalRect`).
 */
export function sphericalExtent(geometry: MultiPolygon): { width: number; height: number } {
  const { minLon, maxLon, minLat, maxLat } = sphericalBounds(geometry)
  const rad = Math.PI / 180
  const midLat = ((minLat + maxLat) / 2) * rad
  return {
    width: (maxLon - minLon) * rad * Math.cos(midLat) * EARTH_RADIUS_M,
    height: (maxLat - minLat) * rad * EARTH_RADIUS_M,
  }
}

export interface LonLatBounds {
  minLon: number
  maxLon: number
  minLat: number
  maxLat: number
}

/** Longitude and latitude range of the exterior rings. Longitudes must be contiguous. */
export function sphericalBounds(geometry: MultiPolygon): LonLatBounds {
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
  return { minLon, maxLon, minLat, maxLat }
}

/**
 * The lat/long box as a closed [lon, lat] ring for drawing: clockwise from the north-west corner,
 * with parallels densified (they aren't great circles) and meridians left as single edges (they are).
 * With `square`, the shorter side is widened about the center to match the longer one, using the
 * same width definition as `sphericalExtent` (east–west measured along the middle parallel).
 */
export function latLonBoxRing(
  bounds: LonLatBounds,
  square = false,
  steps = 32,
): [lon: number, lat: number][] {
  let { minLon, maxLon, minLat, maxLat } = bounds
  if (square) {
    const rad = Math.PI / 180
    const k = Math.cos(((minLat + maxLat) / 2) * rad)
    const width = (maxLon - minLon) * k
    const height = maxLat - minLat
    const side = Math.max(width, height)
    const midLon = (minLon + maxLon) / 2
    const midLat = (minLat + maxLat) / 2
    minLon = midLon - side / k / 2
    maxLon = midLon + side / k / 2
    minLat = midLat - side / 2
    maxLat = midLat + side / 2
  }
  const ring: [number, number][] = []
  for (let i = 0; i <= steps; i++) ring.push([minLon + ((maxLon - minLon) * i) / steps, maxLat])
  for (let i = 0; i <= steps; i++) ring.push([maxLon - ((maxLon - minLon) * i) / steps, minLat])
  ring.push([minLon, maxLat])
  return ring
}
