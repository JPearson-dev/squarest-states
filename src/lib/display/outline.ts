/**
 * The parts of a drawing that don't depend on the display settings: the projected outline,
 * thinned, its small parts and markers, and the box.
 */
import type { MultiPolygon } from 'geojson'
import { projectionCenter, projectShape, type Point } from '../geometry'
import type { MetricResult, ParamValues, ProjectionId } from '../types'
import {
  boundsOf,
  boxLines,
  boxOutline,
  displayProjection,
  pathData,
  rounder,
  thin,
  type Bounds,
} from './shared'

/** A part is "too small to see" below this fraction of the drawing's size. */
const TINY_PART = 0.01
/**
 * Parts below this fraction (about a pixel or two in the detail view) are listed in `tinyParts`,
 * to be drawn as dots. Smaller than TINY_PART so small but visible islands such as Kahoʻolawe
 * keep the normal border.
 */
const DOT_PART = 0.003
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

/** Distance between two boxes (0 if they overlap). */
function gap(a: Bounds, b: Bounds): number {
  const dx = Math.max(0, a.minX - b.maxX, b.minX - a.maxX)
  const dy = Math.max(0, a.minY - b.maxY, b.minY - a.maxY)
  return Math.hypot(dx, dy)
}

/** Markers for small isolated parts; nearby ones share a marker. */
function findMarkers(
  parts: Bounds[],
  size: number,
): { markers: { cx: number; cy: number }[]; marked: Set<number> } {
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
  const markers: { cx: number; cy: number }[] = []
  const marked = new Set<number>()
  if (ext(span) >= size * MARKERS_WHEN_VISIBLE_BELOW) return { markers, marked }
  parts.forEach((b, i) => {
    if (ext(b) >= size * TINY_PART) return
    if (visible.some((v) => gap(b, v) < size * ISOLATED)) return
    marked.add(i)
    const cx = (b.minX + b.maxX) / 2
    const cy = (b.minY + b.maxY) / 2
    // Parts close together share a marker.
    if (markers.some((m) => Math.hypot(m.cx - cx, m.cy - cy) < size * MARKER_RADIUS * 2)) return
    markers.push({ cx, cy })
  })
  return { markers, marked }
}

/** The unit normal to a line (end to end) on the side of `toward`. */
function lineNormal(line: readonly Point[], toward: [number, number]): [number, number] {
  const [x0, y0] = line[0]!
  const [x1, y1] = line[line.length - 1]!
  const len = Math.hypot(x1 - x0, y1 - y0) || 1
  const nx = -(y1 - y0) / len
  const ny = (x1 - x0) / len
  return nx * toward[0] + ny * toward[1] >= 0 ? [nx, ny] : [-nx, -ny]
}

/**
 * The parts of a drawing that don't depend on the display settings: the projected, thinned
 * outline and the box. Kept per result, outline and projection, so turning on lat/long lines,
 * angle labels or side types redraws only those (the outline can be 100,000+ points).
 */
export function baseDrawing(
  outline: MultiPolygon,
  result: Pick<MetricResult, 'center' | 'box'>,
  projection: ProjectionId,
  projectionParams: ParamValues,
  detail: number | undefined,
) {
  const center = result.center ?? projectionCenter(outline)
  const proj = displayProjection(projection, center, projectionParams)
  let parts = projectShape(proj, outline)
  let rings = parts.flat()

  const boxRing = boxOutline(result.box, proj)
  const lines = boxLines(result.box, proj)

  const { minX, minY, maxX, maxY } = boundsOf([...rings, ...(boxRing ? [boxRing] : []), ...lines])
  const size = Math.max(maxX - minX, maxY - minY) || 1
  if (detail) {
    const tolerance = size / detail
    parts = parts.map((p) => p.map((ring) => thin(ring, tolerance)))
    rings = parts.flat()
  }
  const pad = size * 0.04
  const n = rounder(size)
  const path = (ring: readonly Point[]) => pathData(ring, n, true)

  const partBounds = parts.map((p) => boundsOf(p.slice(0, 1)))
  const partsWhere = (keep: (b: Bounds, i: number) => boolean) =>
    parts
      .filter((_, i) => keep(partBounds[i]!, i))
      .flat()
      .map(path)
      .join('')
  const ext = (b: Bounds) => Math.max(b.maxX - b.minX, b.maxY - b.minY)
  const { markers, marked } = findMarkers(partBounds, size)

  return {
    proj,
    size,
    n,
    view: { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad } as Bounds,
    outline: rings.map(path).join(''),
    box: boxRing && path(boxRing),
    boxLines: lines.length
      ? lines.map((l, k) => ({
          d: pathData(l, n),
          kind: k === 0 ? ('width' as const) : ('height' as const),
          normal: lineNormal(l, k === 0 ? [0, -1] : [1, 0]),
        }))
      : undefined,
    smallParts: partsWhere((b) => ext(b) < size * SMALL_PART),
    tinyParts: partsWhere((b, i) => marked.has(i) && ext(b) < size * DOT_PART),
    markers: markers.map(({ cx, cy }) => ({ cx: n(cx), cy: n(cy) })),
    markerRadius: n(size * MARKER_RADIUS),
  }
}
