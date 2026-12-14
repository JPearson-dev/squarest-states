/** Latitude and longitude lines, with labels where they leave the drawing. */
import type { GeoProjection } from 'd3-geo'
import type { MultiPolygon } from 'geojson'
import { sphericalBounds, type Point } from '../geometry'
import type { MetricResult } from '../types'
import { overlaps, pathData, project, type Bounds, type Round } from './shared'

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
export function graticule(
  outline: MultiPolygon,
  box: MetricResult['box'],
  proj: GeoProjection,
  base: Bounds,
  size: number,
  n: Round,
): { view: Bounds; graticule: Graticule } {
  let { minLon, maxLon, minLat, maxLat } = sphericalBounds(outline)
  const globePoints =
    !box || box.kind === 'planar' || ((box.kind === 'band' || box.kind === 'lines') && box.flat)
      ? []
      : box.kind === 'band'
        ? [...(box.ring ?? []), ...box.lines.flat()]
        : box.kind === 'lines'
          ? box.lines.flat()
          : box.ring
  for (const [lon, lat] of globePoints) {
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
  const taken = (b: Bounds) => placed.some((p) => overlaps(p, b))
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
    if (taken(b)) continue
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
    if (taken(b)) continue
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

  return {
    view,
    graticule: {
      step,
      lines: [...meridians, ...parallels].map((l) => pathData(l.pts, n)).join(''),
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
