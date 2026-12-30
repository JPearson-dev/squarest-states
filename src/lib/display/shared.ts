/** Helpers shared by the drawing modules: bounds, rounding, path data and projecting. */
import type { GeoProjection } from 'd3-geo'
import { makeProjection, type Point } from '../geometry'
import { isGlobe, projectionOptions } from '../projections'
import type { ParamValues, ProjectionId, ResultBox } from '../types'

/** Boxes with corners and sides to label (a widest box's band and the diagonal test's lines have neither). */
export type CorneredBox = Exclude<ResultBox, { kind: 'band' | 'lines' }>
export const cornered = (box: ResultBox | undefined): box is CorneredBox =>
  !!box && box.kind !== 'band' && box.kind !== 'lines'

export interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export function boundsOf(rings: readonly (readonly Point[])[]): Bounds {
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  for (const ring of rings)
    for (const [x, y] of ring) {
      if (x < b.minX) b.minX = x
      if (x > b.maxX) b.maxX = x
      if (y < b.minY) b.minY = y
      if (y > b.maxY) b.maxY = y
    }
  return b
}

export const overlaps = (a: Bounds, b: Bounds) =>
  a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY

/** Rounds a coordinate for path data. */
export type Round = (v: number) => number
/**
 * Coordinates are in Earth radii (a state is ~0.01–0.3 across), so they're rounded relative to
 * the drawing's size: about 1/2000 of it.
 */
export function rounder(size: number): Round {
  const digits = Math.max(0, Math.ceil(-Math.log10(size / 2000)))
  return (v) => +v.toFixed(digits)
}

/** SVG path data through `pts`, closed with `close`. */
export const pathData = (pts: readonly Point[], n: Round, close = false) =>
  pts.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join('') + (close ? 'Z' : '')

/**
 * The flat projection to draw a state in: the metric's own projection, or for 3D (which has no
 * flat map) the local equal-area projection, the closest flat view of the globe.
 */
export function displayProjection(
  projection: ProjectionId,
  center: [number, number],
  projectionParams: ParamValues,
): GeoProjection {
  if (isGlobe(projection)) return makeProjection('local', center)
  return makeProjection(projection, center, projectionOptions(projection, projectionParams))
}

export function project(proj: GeoProjection, ring: readonly [number, number][]): Point[] {
  return ring.map((p) => {
    const xy = proj(p)
    if (!xy) throw new Error(`Point ${p} could not be projected`)
    return xy as Point
  })
}

/** The box's outline in drawing coordinates, if it has one. */
export function boxOutline(box: ResultBox | undefined, proj: GeoProjection): Point[] | undefined {
  if (!box) return undefined
  if (box.kind === 'planar') return box.corners
  if (box.kind === 'lines') return undefined
  if (box.kind === 'band') return box.ring && (box.flat ? box.ring : project(proj, box.ring))
  return project(proj, box.ring)
}

/** The lines a widest box's width (and height) were measured along, in drawing coordinates. */
export function boxLines(box: ResultBox | undefined, proj: GeoProjection): Point[][] {
  if (box?.kind !== 'band' && box?.kind !== 'lines') return []
  return box.lines.map((l) => (box.flat ? l : project(proj, l)))
}

/** A drawing point back on the globe, as [lon, lat]. */
export function invert(proj: GeoProjection, p: readonly [number, number]): [number, number] {
  const lonLat = proj.invert?.([p[0], p[1]])
  if (!lonLat) throw new Error(`Point ${p} could not be inverted`)
  return lonLat as [number, number]
}

/**
 * Drop points within `tolerance` of the last kept point, always keeping the ring's last point.
 * Rings that would fall below a triangle are kept whole, so tiny islands don't vanish.
 */
export function thin(ring: readonly Point[], tolerance: number): Point[] {
  if (ring.length <= 4) return [...ring]
  const kept: Point[] = [ring[0]!]
  for (let i = 1; i < ring.length - 1; i++) {
    const p = ring[i]!
    const q = kept[kept.length - 1]!
    if (Math.abs(p[0] - q[0]) >= tolerance || Math.abs(p[1] - q[1]) >= tolerance) kept.push(p)
  }
  kept.push(ring[ring.length - 1]!)
  return kept.length >= 4 ? kept : [...ring]
}
