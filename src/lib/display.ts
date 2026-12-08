/**
 * Build SVG path data for a state's outline and its bounding box, in the same projection the
 * metric used, so the box lines up with the outline. Pure functions: no DOM or Vue.
 */
import type { GeoProjection } from 'd3-geo'
import type { MultiPolygon } from 'geojson'
import {
  makeProjection,
  projectionCenter,
  projectShape,
  sphericalBounds,
  type Point,
} from './geometry'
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
}

export interface Graticule {
  /** Degrees between lines. */
  step: number
  /** Path data for all lines (open paths); draw clipped to `clip`. */
  lines: string
  /** The area lines are drawn in: the view minus the label bands at the top and left. */
  clip: { x: number; y: number; width: number; height: number }
  /**
   * Labels outside `clip`, where each line leaves it: meridians at the top, set across the line;
   * parallels at the left, running along the line's extension. Both are rotated with their line
   * (`angle`, degrees, about x/y), so tilted grids (Alaska in Albers) stay readable. Text is
   * vertically centered on x/y. Labels that would overlap are left out.
   */
  labels: { x: number; y: number; text: string; anchor: 'middle' | 'end'; angle: number }[]
  /** Label size in viewBox units. */
  fontSize: number
}

export interface DrawOptions {
  /** Add latitude/longitude lines. */
  graticule?: boolean
  /**
   * Drop outline points closer than `1 / detail` of the drawing's size to the previous kept
   * point. Lets full-resolution boundaries be drawn without paths far denser than the screen.
   */
  detail?: number
}

/** Candidate spacings, in degrees; the smallest giving at most `MAX_LINES` across is used. */
const GRATICULE_STEPS = [0.1, 0.25, 0.5, 1, 2, 5, 10, 20]
const MAX_LINES = 8

function formatDegrees(value: number, kind: 'meridian' | 'parallel'): string {
  // Longitudes may be unwrapped past ±180° (Alaska); wrap them back for display.
  const v = kind === 'meridian' ? ((((value + 180) % 360) + 360) % 360) - 180 : value
  const abs = +Math.abs(v).toFixed(2)
  if (abs === 0 || abs === 180) return `${abs}°`
  const hemi = kind === 'meridian' ? (v < 0 ? 'W' : 'E') : v < 0 ? 'S' : 'N'
  return `${abs}°${hemi}`
}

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
  options: DrawOptions = {},
): StateDrawing {
  const center = result.center ?? projectionCenter(outline)
  const proj = displayProjection(projection, center, projectionParams)
  let parts = projectShape(proj, outline)
  let rings = parts.flat()

  let boxRing: Point[] | undefined
  if (result.box?.kind === 'planar') boxRing = result.box.corners
  else if (result.box?.kind === 'lonlat') boxRing = project(proj, result.box.ring)

  const { minX, minY, maxX, maxY } = boundsOf(boxRing ? [...rings, boxRing] : rings)
  const size = Math.max(maxX - minX, maxY - minY) || 1
  if (options.detail) {
    const tolerance = size / options.detail
    parts = parts.map((p) => p.map((ring) => thin(ring, tolerance)))
    rings = parts.flat()
  }
  const pad = size * 0.04
  // Coordinates are in Earth radii (a state is ~0.01–0.3 across), so round relative to its size.
  const digits = Math.max(0, Math.ceil(-Math.log10(size / 2000)))
  const n = (v: number) => +v.toFixed(digits)
  const path = (ring: readonly Point[]) =>
    ring.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join('') + 'Z'

  let view: Bounds = { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad }
  let grid: Graticule | undefined
  if (options.graticule)
    ({ view, graticule: grid } = graticule(outline, result.box, proj, view, size, n))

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
    viewBox: [view.minX, view.minY, view.maxX - view.minX, view.maxY - view.minY].map(n).join(' '),
    graticule: grid,
    outline: rings.map(path).join(''),
    box: boxRing && path(boxRing),
    smallParts: partsWhere((b) => ext(b) < size * SMALL_PART),
    tinyParts: partsWhere((b, i) => marked.has(i) && ext(b) < size * DOT_PART),
    markers: markers.map(({ cx, cy }) => ({ cx: n(cx), cy: n(cy) })),
    markerRadius: n(size * MARKER_RADIUS),
  }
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

/**
 * First point where a polyline crosses `value` along axis `k` (0 = x, 1 = y), with the unit
 * direction of the line there, oriented towards smaller `k` (out of the drawing for the top and
 * left edges).
 */
function crossing(
  pts: readonly Point[],
  k: 0 | 1,
  value: number,
): { at: Point; out: Point } | undefined {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!
    const b = pts[i]!
    if ((a[k] - value) * (b[k] - value) > 0 || a[k] === b[k]) continue
    const t = (value - a[k]) / (b[k] - a[k])
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    let out: Point = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
    if (out[k] > 0) out = [-out[0], -out[1]]
    return { at: [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], out }
  }
  return undefined
}

/** Axis-aligned bounds of a w × h rectangle centered at c, with its width along unit vector u. */
function rotatedBounds(c: Point, u: Point, w: number, h: number): Bounds {
  const hx = (Math.abs(u[0]) * w + Math.abs(u[1]) * h) / 2
  const hy = (Math.abs(u[1]) * w + Math.abs(u[0]) * h) / 2
  return { minX: c[0] - hx, maxX: c[0] + hx, minY: c[1] - hy, maxY: c[1] + hy }
}

/**
 * Meridians and parallels for `view`, which is grown by label bands at the top and left. Lines
 * are generated over the state's lat/long range plus a wide margin and clipped to the area
 * inside the bands, so they reach its edges in any projection.
 */
function graticule(
  outline: MultiPolygon,
  box: MetricResult['box'],
  proj: GeoProjection,
  base: Bounds,
  size: number,
  n: (v: number) => number,
): { view: Bounds; graticule: Graticule } {
  let { minLon, maxLon, minLat, maxLat } = sphericalBounds(outline)
  if (box?.kind === 'lonlat')
    for (const [lon, lat] of box.ring) {
      minLon = Math.min(minLon, lon)
      maxLon = Math.max(maxLon, lon)
      minLat = Math.min(minLat, lat)
      maxLat = Math.max(maxLat, lat)
    }
  const cos = Math.cos((((minLat + maxLat) / 2) * Math.PI) / 180)
  const span = Math.max((maxLon - minLon) * cos, maxLat - minLat)
  const step = GRATICULE_STEPS.find((s) => span / s <= MAX_LINES) ?? 30
  // Margins cover the box and padding, which can reach well beyond the outline (rotated boxes).
  const lonMargin = (maxLon - minLon) * 0.5 + step
  const latMargin = (maxLat - minLat) * 0.5 + step
  const lon0 = Math.floor((minLon - lonMargin) / step) * step
  const lon1 = Math.ceil((maxLon + lonMargin) / step) * step
  const lat0 = Math.max(-85, Math.floor((minLat - latMargin) / step) * step)
  const lat1 = Math.min(85, Math.ceil((maxLat + latMargin) / step) * step)
  const d = Math.min(step / 8, 0.25)

  const meridians: { value: number; pts: Point[] }[] = []
  for (let lon = lon0; lon <= lon1 + 1e-9; lon += step) {
    const pts: [number, number][] = []
    for (let lat = lat0; lat <= lat1 + 1e-9; lat += d) pts.push([lon, Math.min(lat, lat1)])
    meridians.push({ value: lon, pts: project(proj, pts) })
  }
  const parallels: { value: number; pts: Point[] }[] = []
  for (let lat = Math.ceil(lat0 / step) * step; lat <= lat1 + 1e-9; lat += step) {
    const pts: [number, number][] = []
    for (let lon = lon0; lon <= lon1 + 1e-9; lon += d) pts.push([Math.min(lon, lon1), lat])
    parallels.push({ value: lat, pts: project(proj, pts) })
  }

  const fontSize = size * 0.03
  const charWidth = fontSize * 0.6
  const gap = fontSize * 0.4
  const inner = { ...base }
  const labels: Graticule['labels'] = []
  const placed: Bounds[] = []
  const overlaps = (b: Bounds) =>
    placed.some((p) => p.minX < b.maxX && b.minX < p.maxX && p.minY < b.maxY && b.minY < p.maxY)
  const deg = (v: Point) => (Math.atan2(v[1], v[0]) * 180) / Math.PI

  // Meridians, at the top edge: text across the line, just beyond where it leaves the drawing.
  for (const m of meridians) {
    const c = crossing(m.pts, 1, inner.minY)
    if (!c || c.at[0] < inner.minX || c.at[0] > inner.maxX) continue
    const text = formatDegrees(m.value, 'meridian')
    const w = text.length * charWidth
    // Reading direction: perpendicular to the line, left to right.
    let dir: Point = [-c.out[1], c.out[0]]
    if (dir[0] < 0) dir = [-dir[0], -dir[1]]
    // Push the label's center out along the line far enough to clear the edge.
    const depth = (Math.abs(dir[1]) * w + Math.abs(dir[0]) * fontSize) / 2
    const along = (gap + depth) / Math.max(0.2, -c.out[1])
    const center: Point = [c.at[0] + c.out[0] * along, c.at[1] + c.out[1] * along]
    const b = rotatedBounds(center, dir, w + gap, fontSize)
    if (overlaps(b)) continue
    placed.push(b)
    labels.push({ x: n(center[0]), y: n(center[1]), text, anchor: 'middle', angle: n(deg(dir)) })
  }

  // Parallels, at the left edge: text along the line's extension, ending just outside.
  for (const p of parallels) {
    const c = crossing(p.pts, 0, inner.minX)
    if (!c || c.at[1] < inner.minY || c.at[1] > inner.maxY) continue
    const text = formatDegrees(p.value, 'parallel')
    const w = text.length * charWidth
    const dir: Point = [-c.out[0], -c.out[1]] // reading direction, towards the drawing
    const end: Point = [c.at[0] + c.out[0] * gap, c.at[1] + c.out[1] * gap]
    const center: Point = [end[0] - (dir[0] * w) / 2, end[1] - (dir[1] * w) / 2]
    const b = rotatedBounds(center, dir, w + gap, fontSize)
    if (overlaps(b)) continue
    placed.push(b)
    labels.push({ x: n(end[0]), y: n(end[1]), text, anchor: 'end', angle: n(deg(dir)) })
  }

  // Grow the view to fit the labels.
  const view = { ...base }
  for (const b of placed) {
    view.minX = Math.min(view.minX, b.minX - gap)
    view.minY = Math.min(view.minY, b.minY - gap)
    view.maxX = Math.max(view.maxX, b.maxX + gap)
    view.maxY = Math.max(view.maxY, b.maxY + gap)
  }

  const line = (pts: readonly Point[]) =>
    pts.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join('')
  return {
    view,
    graticule: {
      step,
      lines: [...meridians, ...parallels].map((l) => line(l.pts)).join(''),
      clip: {
        x: n(inner.minX),
        y: n(inner.minY),
        width: n(inner.maxX - inner.minX),
        height: n(inner.maxY - inner.minY),
      },
      labels,
      fontSize: n(fontSize),
    },
  }
}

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

  let boxRing: Point[] | undefined
  if (result.box?.kind === 'planar') boxRing = result.box.corners
  else if (result.box?.kind === 'lonlat') boxRing = project(proj, result.box.ring)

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
  const digits = Math.max(0, Math.ceil(-Math.log10(size / 2000)))
  const n = (v: number) => +v.toFixed(digits)
  const tolerance = size / CONTEXT_DETAIL
  const path = (ring: readonly Point[]) =>
    ring.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join('') + 'Z'
  const draw = (rings: Point[][]) =>
    rings
      .map((r) => thin(r, tolerance))
      .map(path)
      .join('')

  return {
    viewBox: [view.minX - pad, view.minY - pad, w + 2 * pad, h + 2 * pad].map(n).join(' '),
    others: draw(shapes.filter((s) => s.c !== code).flatMap((s) => s.rings)),
    active: draw(shapes.find((s) => s.c === code)!.rings),
    box: boxRing && path(boxRing),
  }
}
