/**
 * Build SVG path data for a state's outline and its bounding box, in the same projection the
 * metric used, so the box lines up with the outline. Pure functions: no DOM or Vue.
 */
import type { MultiPolygon } from 'geojson'
import type { MetricResult, ParamValues, ProjectionId } from '../types'
import { angleLabels, type AngleLabels } from './angles'
import { graticule, type Graticule } from './graticule'
import { baseDrawing } from './outline'
import { cornered } from './shared'
import { sideTypes, type SideTypes } from './sides'

export interface StateDrawing {
  /** SVG viewBox covering the outline and box, with a small margin. */
  viewBox: string
  /** Path data for the outline (all parts). */
  outline: string
  /** Path data for the bounding box, if the result has one. */
  box?: string
  /**
   * The lines a widest box's width (and height) were measured along: the widest row, and for the
   * variant without a box, the longest column. `normal` is a unit vector at right angles to the
   * line in drawing coordinates (y down), pointing up for the row and right for the column, for
   * setting a hover tip off the line.
   */
  boxLines?: BoxLine[]
  /**
   * Path data for small parts (islands), repeated from `outline` so they can be drawn over the
   * box: a box edge often runs right along an outlying island and would otherwise hide it.
   */
  smallParts: string
  /**
   * Path data for marked parts (see `markers`) too small to see at this scale (under 0.3% of the
   * drawing), so they can be drawn as dots in their circles: an inset border alone would leave
   * them invisible. Other tiny parts (the Florida Keys) aren't included, so they don't add clutter.
   */
  tinyParts: string
  /**
   * Circles around parts too small to see at this scale, so they can be found. Only used when
   * such parts make up most of the drawing's extent (the Northwestern Hawaiian Islands), and only
   * for parts far from any visible one. Same units as `viewBox`.
   */
  markers: { cx: number; cy: number }[]
  markerRadius: number
  /** Latitude/longitude lines, when requested. */
  graticule?: Graticule
  /** Labels for the box's corner angles, when requested and the result has a box. */
  angles?: AngleLabels
  /** What kind of line each side of the box is on the globe, when requested. */
  sides?: SideTypes
}

/** See `StateDrawing.boxLines`. */
export interface BoxLine {
  d: string
  kind: 'width' | 'height'
  normal: [number, number]
}

export interface DrawOptions {
  /** Add latitude/longitude lines. */
  graticule?: boolean
  /** Label the box's corner angles (see `AngleLabels`). */
  angles?: boolean
  /** Classify the box's sides and draw geodesics beside those that aren't (see `SideTypes`). */
  sides?: boolean
  /**
   * Drop outline points closer than `1 / detail` of the drawing's size to the previous kept
   * point. Lets full-resolution boundaries be drawn without paths far denser than the screen.
   */
  detail?: number
}

/** `baseDrawing`s by result, then outline, then projection and detail (all held weakly). */
const bases = new WeakMap<
  object,
  WeakMap<MultiPolygon, Map<string, ReturnType<typeof baseDrawing>>>
>()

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
  options: DrawOptions = {},
): StateDrawing {
  let byOutline = bases.get(result)
  if (!byOutline) bases.set(result, (byOutline = new WeakMap()))
  let byKey = byOutline.get(outline)
  if (!byKey) byOutline.set(outline, (byKey = new Map()))
  const key = `${projection}|${JSON.stringify(projectionParams)}|${options.detail ?? ''}`
  let base = byKey.get(key)
  if (!base)
    byKey.set(
      key,
      (base = baseDrawing(outline, result, projection, projectionParams, options.detail)),
    )
  const { proj, size, n, ...drawn } = base

  let view = drawn.view
  let angles: AngleLabels | undefined
  if (options.angles && cornered(result.box)) {
    const { extent, ...labels } = angleLabels(result.box, proj, size, n)
    angles = labels
    // Room for labels moved outside the box.
    const m = labels.fontSize * 0.3
    view = {
      minX: Math.min(view.minX, extent.minX - m),
      minY: Math.min(view.minY, extent.minY - m),
      maxX: Math.max(view.maxX, extent.maxX + m),
      maxY: Math.max(view.maxY, extent.maxY + m),
    }
  }
  let grid: Graticule | undefined
  if (options.graticule)
    ({ view, graticule: grid } = graticule(outline, result.box, proj, view, size, n))

  return {
    viewBox: [view.minX, view.minY, view.maxX - view.minX, view.maxY - view.minY].map(n).join(' '),
    graticule: grid,
    angles,
    sides:
      options.sides && cornered(result.box)
        ? sideTypes(result.box, proj, projection, n)
        : undefined,
    outline: drawn.outline,
    box: drawn.box,
    boxLines: drawn.boxLines,
    smallParts: drawn.smallParts,
    tinyParts: drawn.tinyParts,
    markers: drawn.markers,
    markerRadius: drawn.markerRadius,
  }
}
