/**
 * Per-state projection setup. Projected coordinates are in Earth radii (scale 1, no translation);
 * multiply by EARTH_RADIUS_M for meters where the projection preserves the quantity in question.
 */
import {
  geoAlbers,
  geoAzimuthalEqualArea,
  geoCentroid,
  geoEquirectangular,
  geoMercator,
  geoProjection,
  type GeoProjection,
} from 'd3-geo'
import type { MultiPolygon } from 'geojson'
import type { ProjectionId } from '../types'
import type { PlanarShape, Point } from './planar'

/** Mean Earth radius (IUGG), meters, for the sphere and flat maps (the ellipsoid has its own). */
export const EARTH_RADIUS_M = 6_371_008.8

export type FlatProjectionId = Exclude<ProjectionId, 'geodesic' | 'ellipsoid'>

export interface ProjectionOptions {
  /**
   * Equirectangular only. `equator` (default) is raw lat/long; `centroid` uses the state's centroid
   * latitude, scaling east–west distances by its cosine so proportions are roughly true while
   * lat/long borders stay straight.
   */
  standardParallel?: 'equator' | 'centroid'
}

const centers = new WeakMap<MultiPolygon, [lon: number, lat: number]>()
/** The point each state's projection is centered on: its spherical centroid, [lon, lat]. */
export function projectionCenter(geometry: MultiPolygon): [lon: number, lat: number] {
  // Once per state, not once per projection: it's a pass over every point of the outline.
  let c = centers.get(geometry)
  if (!c) centers.set(geometry, (c = geoCentroid(geometry)))
  return c
}

const RAD = Math.PI / 180
/** d3's `geoAlbers`: standard parallels 29.5°N and 45.5°N, central meridian 96°W. */
const ALBERS_N = (Math.sin(29.5 * RAD) + Math.sin(45.5 * RAD)) / 2
const ALBERS_C = Math.cos(29.5 * RAD) ** 2 + 2 * ALBERS_N * Math.sin(29.5 * RAD)
const ALBERS_MERIDIAN = -96

/**
 * Distortion of the `albers` map at a point: `scale` along the parallel (along the meridian it's
 * the inverse, as the map is equal-area), and `tilt`, how far its axes are turned from north
 * there, in degrees.
 */
export function albersDistortion([lon, lat]: [number, number]): { scale: number; tilt: number } {
  return {
    scale: Math.sqrt(ALBERS_C - 2 * ALBERS_N * Math.sin(lat * RAD)) / Math.cos(lat * RAD),
    tilt: Math.abs(ALBERS_N * (lon - ALBERS_MERIDIAN)),
  }
}

/**
 * Build the d3 projection for one state, given its `projectionCenter`.
 *
 * - `local`: Lambert azimuthal equal-area centered on the state's spherical centroid.
 * - `albers`: the standard US Albers (parallels 29.5°/45.5°, central meridian −96°), same for all
 *   states so results match the familiar US map.
 * - `mercator` / `equirectangular`: centered on the state's longitude. For cylindrical projections
 *   that's a pure horizontal shift, so shapes are unchanged, but it keeps d3's antimeridian cut away
 *   from Alaska.
 */
export function makeProjection(
  id: FlatProjectionId,
  center: [lon: number, lat: number],
  options: ProjectionOptions = {},
): GeoProjection {
  const [lon, lat] = center
  switch (id) {
    case 'local':
      return geoAzimuthalEqualArea().rotate([-lon, -lat]).scale(1).translate([0, 0])
    case 'albers':
      return geoAlbers().scale(1).translate([0, 0])
    case 'mercator':
      return geoMercator().rotate([-lon, 0]).scale(1).translate([0, 0])
    case 'equirectangular': {
      if (options.standardParallel !== 'centroid')
        return geoEquirectangular().rotate([-lon, 0]).scale(1).translate([0, 0])
      // Equidistant cylindrical with standard parallel φ₀: x = λ·cos φ₀, y = φ.
      const k = Math.cos((lat * Math.PI) / 180)
      const raw = Object.assign((λ: number, φ: number): [number, number] => [λ * k, φ], {
        // Needed to map lengths back onto the globe (see `globeLengths`).
        invert: (x: number, y: number): [number, number] => [x / k, y],
      })
      return geoProjection(raw).rotate([-lon, 0]).scale(1).translate([0, 0])
    }
  }
}

/**
 * Project every vertex. Boundaries are already densified (see `src/lib/boundaries`), so vertices
 * are projected individually, with no extra resampling or clipping.
 *
 * d3's y axis points down (screen convention); measures here don't depend on orientation.
 */
export function projectShape(projection: GeoProjection, geometry: MultiPolygon): PlanarShape {
  return geometry.coordinates.map((poly) =>
    poly.map((ring) =>
      ring.map((p) => {
        const xy = projection(p as [number, number])
        if (!xy) throw new Error(`Point ${p} could not be projected`)
        return xy as Point
      }),
    ),
  )
}
