/**
 * A flat projection's box (or a widest box's measured lines) mapped back onto the globe, to report what its map lengths correspond
 * to on the ground. A straight line on the map is generally a curve on the globe, so each length
 * comes as the length along that curve and the shortest (great-circle) distance between its ends.
 * Pure functions: no DOM or Vue.
 */
import { geoDistance } from 'd3-geo'
import { EARTH_RADIUS_M, makeProjection } from './geometry'
import { isGlobe, projectionOptions } from './projections'
import type { MetricResult, ParamValues, ProjectionId } from './types'

type Point = [x: number, y: number]

export interface GlobeLength {
  /** Along the map line mapped onto the globe, meters. */
  along: number
  /** Great-circle distance between the line's ends, meters. */
  straight: number
}

export interface GlobeLengths {
  /**
   * Which lines the lengths are along: a box's middle lines, or a widest box's widest row (and
   * for the variant without a box, its tallest column).
   */
  lines: 'middle' | 'measured' | 'diagonals'
  /**
   * The box's middle line parallel to its width sides (as 3D measures along the middle
   * parallel), or the widest row. Absent for the diagonal test.
   */
  boxWidth?: GlobeLength
  /**
   * The box's middle line parallel to its height sides, or the tallest column. Absent for a
   * widest box's band, whose height is its full extent rather than a line.
   */
  boxHeight?: GlobeLength
  /** The four sides along their curves on the globe; absent for widest boxes. */
  boxPerimeter?: number
  /** The diagonal test's long and short lines (flat maps only: in 3D they're geodesics). */
  longLine?: GlobeLength
  shortLine?: GlobeLength
}

/** Points sampled along each map segment; plenty for state-sized boxes (errors well under 0.1%). */
const STEPS = 64

/**
 * Globe lengths for a result's planar box or flat widest box, and for a 3D widest box the great
 * circle between its widest parallel's ends; undefined otherwise (other 3D boxes are already on
 * the globe).
 */
export function globeLengths(
  result: Pick<MetricResult, 'box' | 'center'>,
  projection: ProjectionId,
  projectionParams: ParamValues,
): GlobeLengths | undefined {
  const box = result.box
  if (box?.kind === 'band' && !box.flat) {
    // 3D: the widest row is a parallel (of the real pole or a moved one), already on the globe;
    // its ends are closer along a great circle (Alaska's by about 1% along the real parallels).
    // A tallest column is a meridian, a great circle itself. The row is densified (32 steps), so
    // summing its steps gives its length to well under 0.01%.
    const [row, column] = box.lines
    let along = 0
    for (let i = 1; i < row!.length; i++) along += geoDistance(row![i - 1]!, row![i]!)
    const [a, b] = [row![0]!, row![row!.length - 1]!]
    const meridian = column && geoDistance(column[0]!, column[column.length - 1]!) * EARTH_RADIUS_M
    return {
      lines: 'measured',
      boxWidth: { along: along * EARTH_RADIUS_M, straight: geoDistance(a, b) * EARTH_RADIUS_M },
      boxHeight: meridian === undefined ? undefined : { along: meridian, straight: meridian },
    }
  }
  if (isGlobe(projection) || !result.center) return
  if (box?.kind !== 'planar' && !((box?.kind === 'band' || box?.kind === 'lines') && box.flat))
    return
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
  if (box.kind === 'lines') {
    const [long, short] = box.lines as [Point[], Point[]]
    return {
      lines: 'diagonals',
      longLine: segment(long[0]!, long[long.length - 1]!),
      shortLine: segment(short[0]!, short[short.length - 1]!),
    }
  }
  if (box.kind === 'band') {
    const ends = (l: [number, number][]) => [l[0]!, l[l.length - 1]!] as const
    const [row, column] = box.lines
    return {
      lines: 'measured',
      boxWidth: segment(...ends(row!)),
      boxHeight: column && segment(...ends(column)),
    }
  }
  const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  // Corners run from the box's (min, min) corner along its width side first (see bbox.ts).
  const [c0, c1, c2, c3] = box.corners as unknown as [Point, Point, Point, Point]
  return {
    lines: 'middle',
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
