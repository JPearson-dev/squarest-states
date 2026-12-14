/** A national map for context, with the selected state's box. */
import type { MultiPolygon } from 'geojson'
import { projectionCenter, projectShape, type Point } from '../geometry'
import type { MetricResult, ParamValues, ProjectionId } from '../types'
import { boundsOf, boxOutline, displayProjection, pathData, rounder, thin } from './shared'

/** A national map for context: every state's outline, with the selected state's box. */
export interface ContextDrawing {
  viewBox: string
  /** Outlines of the other states shown. */
  others: string
  /** Outline of the selected state. */
  active: string
  box?: string
}

/** Shown only when they're the selected state: they'd otherwise stretch the map across an ocean. */
const CONTEXT_EXCLUDED = new Set(['AK', 'HI'])
/**
 * The view is the country, unless the box is small (Rhode Island, Delaware): then a region around
 * it, at least this many times the box's size and this fraction of the country's.
 */
const CONTEXT_ZOOM_BOX = 8
const CONTEXT_ZOOM_MIN = 0.2
/** Outline detail, as a fraction of the view (see `thin`): the map is small. */
const CONTEXT_DETAIL = 800

/**
 * Draw `outlines` (display-resolution boundaries by state code) in the same projection as
 * `drawState` for the selected result, so its box lines up, zoomed in for small boxes.
 */
export function drawContext(
  outlines: ReadonlyMap<string, MultiPolygon>,
  code: string,
  result: Pick<MetricResult, 'center' | 'box'>,
  projection: ProjectionId,
  projectionParams: ParamValues,
): ContextDrawing | undefined {
  const own = outlines.get(code)
  if (!own) return undefined
  const center = result.center ?? projectionCenter(own)
  const proj = displayProjection(projection, center, projectionParams)
  const shapes = [...outlines]
    .filter(([c]) => c === code || !CONTEXT_EXCLUDED.has(c))
    .map(([c, geometry]) => ({ c, rings: projectShape(proj, geometry).flat() }))

  const boxRing = boxOutline(result.box, proj)

  const all = boundsOf(shapes.flatMap((s) => s.rings).concat(boxRing ? [boxRing] : []))
  const allSize = Math.max(all.maxX - all.minX, all.maxY - all.minY)
  const focus = boundsOf(boxRing ? [boxRing] : shapes.find((s) => s.c === code)!.rings)
  const focusSize = Math.max(focus.maxX - focus.minX, focus.maxY - focus.minY)
  let view = all
  const zoomed = Math.max(focusSize * CONTEXT_ZOOM_BOX, allSize * CONTEXT_ZOOM_MIN)
  if (zoomed < allSize) {
    // Centered on the box, but kept inside the country where possible.
    const half = zoomed / 2
    const clamp = (v: number, lo: number, hi: number) =>
      lo + half > hi - half ? (lo + hi) / 2 : Math.min(Math.max(v, lo + half), hi - half)
    const cx = clamp((focus.minX + focus.maxX) / 2, all.minX, all.maxX)
    const cy = clamp((focus.minY + focus.maxY) / 2, all.minY, all.maxY)
    view = { minX: cx - half, minY: cy - half, maxX: cx + half, maxY: cy + half }
  }
  const [w, h] = [view.maxX - view.minX, view.maxY - view.minY]
  const size = Math.max(w, h)
  const pad = size * 0.03
  const n = rounder(size)
  const tolerance = size / CONTEXT_DETAIL
  const draw = (rings: Point[][]) =>
    rings.map((r) => pathData(thin(r, tolerance), n, true)).join('')

  return {
    viewBox: [view.minX - pad, view.minY - pad, w + 2 * pad, h + 2 * pad].map(n).join(' '),
    others: draw(shapes.filter((s) => s.c !== code).flatMap((s) => s.rings)),
    active: draw(shapes.find((s) => s.c === code)!.rings),
    box: boxRing && pathData(boxRing, n, true),
  }
}
