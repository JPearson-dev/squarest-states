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
  /**
   * Path data for small parts (islands), repeated from `outline` so they can be drawn over the
   * box: a box edge often runs right along an outlying island and would otherwise hide it.
   */
  smallParts: string
  /**
   * Circles around parts too small to see at this scale, so they can be found. Only used when
   * such parts make up most of the drawing's extent (the Northwestern Hawaiian Islands), and only
   * for parts far from any visible one. Same units as `viewBox`.
   */
  markers: { cx: number; cy: number }[]
  markerRadius: number
}

/** A part is "too small to see" below this fraction of the drawing's size. */
const TINY_PART = 0.01
/** Parts below this fraction of the drawing's size are drawn again over the box. */
const SMALL_PART = 0.05
/** ...and "isolated" if no visible part is within this fraction of the drawing's size. */
const ISOLATED = 0.05
/**
 * Markers are only drawn when the visible parts span less than this fraction of the drawing,
 * i.e. when invisible parts explain most of its extent. Otherwise outlying islets (Florida's Dry
 * Tortugas, the far Aleutians) add clutter without explaining anything.
 */
const MARKERS_WHEN_VISIBLE_BELOW = 0.5
const MARKER_RADIUS = 0.015

interface Bounds {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

function boundsOf(rings: readonly (readonly Point[])[]): Bounds {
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

/** Distance between two boxes (0 if they overlap). */
function gap(a: Bounds, b: Bounds): number {
  const dx = Math.max(0, a.minX - b.maxX, b.minX - a.maxX)
  const dy = Math.max(0, a.minY - b.maxY, b.minY - a.maxY)
  return Math.hypot(dx, dy)
}

/** Markers for small isolated parts; nearby ones share a marker. */
function findMarkers(parts: Bounds[], size: number): { cx: number; cy: number }[] {
  const ext = (b: Bounds) => Math.max(b.maxX - b.minX, b.maxY - b.minY)
  const visible = parts.filter((b) => ext(b) >= size * TINY_PART)
  const span = boundsOf(
    visible.map(
      (b) =>
        [
          [b.minX, b.minY],
          [b.maxX, b.maxY],
        ] as Point[],
    ),
  )
  if (ext(span) >= size * MARKERS_WHEN_VISIBLE_BELOW) return []
  const markers: { cx: number; cy: number }[] = []
  for (const b of parts) {
    if (ext(b) >= size * TINY_PART) continue
    if (visible.some((v) => gap(b, v) < size * ISOLATED)) continue
    const cx = (b.minX + b.maxX) / 2
    const cy = (b.minY + b.maxY) / 2
    if (markers.some((m) => Math.hypot(m.cx - cx, m.cy - cy) < size * MARKER_RADIUS * 2)) continue
    markers.push({ cx, cy })
  }
  return markers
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
  const parts = projectShape(proj, outline)
  const rings = parts.flat()

  let boxRing: Point[] | undefined
  if (result.box?.kind === 'planar') boxRing = result.box.corners
  else if (result.box?.kind === 'lonlat') boxRing = project(proj, result.box.ring)

  const { minX, minY, maxX, maxY } = boundsOf(boxRing ? [...rings, boxRing] : rings)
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
    smallParts: parts
      .filter((p) => {
        const b = boundsOf(p.slice(0, 1))
        return Math.max(b.maxX - b.minX, b.maxY - b.minY) < size * SMALL_PART
      })
      .flat()
      .map(path)
      .join(''),
    markers: findMarkers(
      parts.map((p) => boundsOf(p.slice(0, 1))),
      size,
    ).map(({ cx, cy }) => ({ cx: n(cx), cy: n(cy) })),
    markerRadius: n(size * MARKER_RADIUS),
  }
}
