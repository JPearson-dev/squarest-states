/**
 * A flat projection's box mapped back onto the globe, to report what its map lengths correspond
 * to on the ground. A straight line on the map is generally a curve on the globe, so each length
 * comes as the length along that curve and the shortest (great-circle) distance between its ends.
 * Pure functions: no DOM or Vue.
 */
import { geoDistance } from 'd3-geo'
import { EARTH_RADIUS_M, makeProjection } from './geometry'
import { projectionOptions } from './projections'
import type { MetricResult, ParamValues, ProjectionId } from './types'

type Point = [x: number, y: number]

export interface GlobeLength {
  /** Along the map line mapped onto the globe, meters. */
  along: number
  /** Great-circle distance between the line's ends, meters. */
  straight: number
}

export interface GlobeLengths {
  /** The box's middle line parallel to its width sides (as 3D measures along the middle parallel). */
  boxWidth: GlobeLength
  /** The box's middle line parallel to its height sides. */
  boxHeight: GlobeLength
  /** The four sides along their curves on the globe. */
  boxPerimeter: number
}

/** Points sampled along each map segment; plenty for state-sized boxes (errors well under 0.1%). */
const STEPS = 64

/**
 * Globe lengths for a result's planar box, or undefined for results without one (3D boxes are
 * already on the globe).
 */
export function globeLengths(
  result: Pick<MetricResult, 'box' | 'center'>,
  projection: ProjectionId,
  projectionParams: ParamValues,
): GlobeLengths | undefined {
  if (projection === 'geodesic' || result.box?.kind !== 'planar' || !result.center) return
  const proj = makeProjection(
    projection,
    result.center,
    projectionOptions(projection, projectionParams),
  )
  const invert = (p: Point) => {
    const lonLat = proj.invert?.(p)
    if (!lonLat) throw new Error(`Point ${p} could not be inverted`)
    return lonLat
  }
  /** Length on the globe of the straight map segment a→b, and of the great circle between its ends. */
  const segment = (a: Point, b: Point): GlobeLength => {
    let along = 0
    let prev = invert(a)
    for (let i = 1; i <= STEPS; i++) {
      const t = i / STEPS
      const next = invert([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t])
      along += geoDistance(prev, next)
      prev = next
    }
    return {
      along: along * EARTH_RADIUS_M,
      straight: geoDistance(invert(a), invert(b)) * EARTH_RADIUS_M,
    }
  }
  const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  // Corners run from the box's (min, min) corner along its width side first (see bbox.ts).
  const [c0, c1, c2, c3] = result.box.corners as unknown as [Point, Point, Point, Point]
  return {
    boxWidth: segment(mid(c0, c3), mid(c1, c2)),
    boxHeight: segment(mid(c0, c1), mid(c3, c2)),
    boxPerimeter: [
      [c0, c1],
      [c1, c2],
      [c2, c3],
      [c3, c0],
    ].reduce((sum, [a, b]) => sum + segment(a as Point, b as Point).along, 0),
  }
}
