/**
 * Build SVG path data for a state's outline and its bounding box, in the same projection the
 * metric used, so the box lines up with the outline. Pure functions: no DOM or Vue.
 */
import type { GeoProjection } from 'd3-geo'
import type { MultiPolygon } from 'geojson'
import { makeProjection, projectionCenter, projectShape, type Point } from './geometry'
import { projectionOptions } from './projections'
import type { MetricResult, ParamValues, ProjectionId } from './types'

export interface StateDrawing {
  /** SVG viewBox covering the outline and box, with a small margin. */
  viewBox: string
  /** Path data for the outline (all parts). */
  outline: string
  /** Path data for the bounding box, if the result has one. */
  box?: string
}

/**
 * The flat projection to draw a state in: the metric's own projection, or for 3D (which has no
 * flat map) the local equal-area projection, the closest flat view of the globe.
 */
export function displayProjection(
  projection: ProjectionId,
  center: [number, number],
  projectionParams: ParamValues,
): GeoProjection {
  if (projection === 'geodesic') return makeProjection('local', center)
  return makeProjection(projection, center, projectionOptions(projection, projectionParams))
}

function project(proj: GeoProjection, ring: readonly [number, number][]): Point[] {
  return ring.map((p) => {
    const xy = proj(p)
    if (!xy) throw new Error(`Point ${p} could not be projected`)
    return xy as Point
  })
}

/**
 * Draw `outline` (a display-resolution boundary) with the result's box. Uses the result's
 * projection center so the outline and box share coordinates; falls back to the outline's own
 * centroid for results without one (e.g. unavailable results).
 */
export function drawState(
  outline: MultiPolygon,
  result: Pick<MetricResult, 'center' | 'box'>,
  projection: ProjectionId,
  projectionParams: ParamValues,
): StateDrawing {
  const center = result.center ?? projectionCenter(outline)
  const proj = displayProjection(projection, center, projectionParams)
  const rings = projectShape(proj, outline).flat()

  let boxRing: Point[] | undefined
  if (result.box?.kind === 'planar') boxRing = result.box.corners
  else if (result.box?.kind === 'lonlat') boxRing = project(proj, result.box.ring)

  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const ring of boxRing ? [...rings, boxRing] : rings)
    for (const [x, y] of ring) {
      if (x < minX) minX = x
      if (x > maxX) maxX = x
      if (y < minY) minY = y
      if (y > maxY) maxY = y
    }
  const size = Math.max(maxX - minX, maxY - minY) || 1
  const pad = size * 0.04
  // Coordinates are in Earth radii (a state is ~0.01–0.3 across), so round relative to its size.
  const digits = Math.max(0, Math.ceil(-Math.log10(size / 2000)))
  const n = (v: number) => +v.toFixed(digits)
  const path = (ring: readonly Point[]) =>
    ring.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join('') + 'Z'

  return {
    viewBox: [minX - pad, minY - pad, maxX - minX + 2 * pad, maxY - minY + 2 * pad]
      .map(n)
      .join(' '),
    outline: rings.map(path).join(''),
    box: boxRing && path(boxRing),
  }
}
