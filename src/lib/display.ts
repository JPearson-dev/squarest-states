/**
 * Build SVG path data for a state's outline and its bounding box, in the same projection the
 * metric used, so the box lines up with the outline. Pure functions: no DOM or Vue.
 */
import { geoArea, geoInterpolate, type GeoProjection } from 'd3-geo'
import type { MultiPolygon } from 'geojson'
import {
  EARTH_RADIUS_M,
  makeProjection,
  projectionCenter,
  projectShape,
  sphericalBounds,
  type Point,
} from './geometry'
import {
  add,
  cross,
  distance,
  dot,
  eastNorth,
  midpoint,
  normalize,
  toLonLat,
  toVec,
  toward,
  type Vec,
} from './geometry/sphere'
import { projectionOptions } from './projections'
import type { MetricResult, ParamValues, ProjectionId, ResultBox } from './types'

/** Boxes with corners and sides to label (a widest box's band and the diagonal test's lines have neither). */
type CorneredBox = Exclude<ResultBox, { kind: 'band' | 'lines' }>
const cornered = (box: ResultBox | undefined): box is CorneredBox =>
  !!box && box.kind !== 'band' && box.kind !== 'lines'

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

/**
 * What a box side is on the globe. Geodesics (shortest paths): `meridian`, `geodesic` (any
 * other great-circle arc) and `pole-meridian` (a geodesic through a moved pole). Not geodesics:
 * `parallel` (constant latitude), `pole-circle` (constant distance from a moved pole), `rhumb`
 * (constant bearing: a straight line on a Mercator map) and `curve` (anything else: straight on
 * the map, but none of these on the globe).
 */
export type SideKind =
  'meridian' | 'geodesic' | 'pole-meridian' | 'parallel' | 'pole-circle' | 'rhumb' | 'curve'

export const isGeodesic = (kind: SideKind) =>
  kind === 'meridian' || kind === 'geodesic' || kind === 'pole-meridian'

export interface SideTypes {
  /**
   * Each side's kind and rough direction on the globe (closer to north–south or east–west), in
   * corner order. Sides of no length (a lat/long box reaching its pole) are left out.
   */
  sides: { kind: SideKind; direction: 'ns' | 'ew' }[]
  /** The geodesic between the ends of each side that isn't one (see `GapGeodesic`). */
  geodesics: GapGeodesic[]
}

/** A geodesic drawn beside a box side that isn't one, and the gap between the two. */
export interface GapGeodesic {
  /** Path data for the geodesic. */
  line: string
  /** Path data for the side itself (as drawn), for hovering near it too. */
  side: string
  /** Path data for the gap between the side and the geodesic, closed. */
  gap: string
  /** The gap's area on the globe, m². */
  area: number
  /** The gap's area on a flat map, m² (absent in 3D). */
  mapArea?: number
  /** Unit vector away from the box, in drawing coordinates, for placing a tip outside it. */
  outward: [number, number]
}

export interface AngleLabels {
  /**
   * One label per corner, inside the box, centered on x/y. `text` is the angle on the globe, to
   * a tenth of a degree (or a hundredth, when that's all that separates it from 90°); `precise`
   * gives three decimals. `merged` marks a lat/long box's corner at its own pole, where two
   * right-angle corners are one point (see `boxCorners`).
   */
  labels: { x: number; y: number; text: string; precise: string; merged: boolean }[]
  /**
   * Path data marking each angle: an arc across it, with ticks shared by equal angles, or a
   * right-angle mark (two strokes along the sides, a square where the map keeps the angle).
   */
  marks: string
  /** Label size in viewBox units. */
  fontSize: number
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

/** The box's outline in drawing coordinates, if it has one. */
function boxOutline(box: ResultBox | undefined, proj: GeoProjection): Point[] | undefined {
  if (!box) return undefined
  if (box.kind === 'planar') return box.corners
  if (box.kind === 'lines') return undefined
  if (box.kind === 'band') return box.ring && (box.flat ? box.ring : project(proj, box.ring))
  return project(proj, box.ring)
}

/** The lines a widest box's width (and height) were measured along, in drawing coordinates. */
function boxLines(box: ResultBox | undefined, proj: GeoProjection): Point[][] {
  if (box?.kind !== 'band' && box?.kind !== 'lines') return []
  return box.lines.map((l) => (box.flat ? l : project(proj, l)))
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
function baseDrawing(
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
  // Coordinates are in Earth radii (a state is ~0.01–0.3 across), so round relative to its size.
  const digits = Math.max(0, Math.ceil(-Math.log10(size / 2000)))
  const n = (v: number) => +v.toFixed(digits)
  const path = (ring: readonly Point[]) =>
    ring.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join('') + 'Z'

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
          d: l.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join(''),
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

/**
 * "92.3°"; a hundredth of a degree within 0.1° of 90° (unless it rounds to 90.00°), so near-right
 * angles all show the same precision.
 */
export function formatAngle(deg: number): string {
  const off = Math.abs(deg - 90)
  return (off < 0.1 && off >= 0.005 ? deg.toFixed(2) : deg.toFixed(1)) + '°'
}

/**
 * A box's corners in drawing coordinates with each one's angle on the globe and two points its
 * sides head toward. A flat projection's box has right angles on the map; on the globe each is
 * the angle between the directions its two sides leave the corner in, mapped back through the
 * projection (90° only where the projection keeps angles there). 3D boxes carry their own angles
 * (lat/long boxes' are all right angles). A lat/long box reaching its own pole has no top side:
 * its two top corners are the pole, merged here into one corner whose angle is the box's
 * longitude span, so it's drawn as the wedge it is.
 */
function boxCorners(
  box: CorneredBox,
  proj: GeoProjection,
  size: number,
): { at: Point; angle: number; toward: [Point, Point]; merged?: boolean }[] {
  const same = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]) < size * 1e-6
  if (box.kind !== 'planar') {
    // Sides can curve (strongly, for a lat/long box around a nearby pole), so each corner's sides
    // leave it toward the nearest distinct points of the densified ring, not toward the next
    // corners.
    const ring = project(proj, box.ring.slice(0, -1))
    const all = project(proj, box.corners).map((at, i) => ({
      at,
      i,
      angle: box.kind === 'spherical' ? box.angles[i]! : 90,
    }))
    const corners = all.filter((c, k) => !same(c.at, all[(k + 1) % all.length]!.at))
    const globe = box.corners.map(toVec)
    return corners.map(({ at, i, angle }, k) => {
      let at0 = 0
      ring.forEach((p, j) => {
        if (
          Math.hypot(p[0] - at[0], p[1] - at[1]) <
          Math.hypot(ring[at0]![0] - at[0], ring[at0]![1] - at[1])
        )
          at0 = j
      })
      const step = (d: number) => {
        for (let j = 1; j < ring.length; j++) {
          const p = ring[(at0 + d * j + ring.length * j) % ring.length]!
          if (!same(p, at)) return p
        }
        return at
      }
      let merged = false
      if (corners.length < all.length && all.length - corners.length === 1) {
        // A merged corner: the angle between its sides on the globe. At a pole it's the box's
        // longitude span, under 180° (see `boxOf` in latLongBox.ts), so acos's range suffices.
        const prev = corners[(k + corners.length - 1) % corners.length]!.i
        const next = corners[(k + 1) % corners.length]!.i
        merged = all.some((c, m) => m !== i && same(c.at, at))
        if (merged) {
          const c = globe[i]!
          const d = dot(toward(c, globe[prev]!), toward(c, globe[next]!))
          angle = (Math.acos(Math.max(-1, Math.min(1, d))) * 180) / Math.PI
        }
      }
      return { at, angle, merged, toward: [step(-1), step(1)] as [Point, Point] }
    })
  }
  const step = size * 1e-4
  const onGlobe = (p: Point): Vec => {
    const lonLat = proj.invert?.([p[0], p[1]])
    if (!lonLat) throw new Error(`Point ${p} could not be inverted`)
    return toVec(lonLat as [number, number])
  }
  const cs = box.corners
  return cs.map((at, i) => {
    const c = onGlobe(at)
    const [d1, d2] = [cs[(i + cs.length - 1) % cs.length]!, cs[(i + 1) % cs.length]!].map((q) => {
      const len = Math.hypot(q[0] - at[0], q[1] - at[1])
      const p = onGlobe([
        at[0] + ((q[0] - at[0]) * step) / len,
        at[1] + ((q[1] - at[1]) * step) / len,
      ])
      return toward(c, p)
    }) as [Vec, Vec]
    const angle = (Math.acos(Math.max(-1, Math.min(1, dot(d1, d2)))) * 180) / Math.PI
    return {
      at,
      angle,
      toward: [cs[(i + cs.length - 1) % cs.length]!, cs[(i + 1) % cs.length]!] as [Point, Point],
    }
  })
}

/** Samples along each flat-map side when classifying it on the globe. */
const SIDE_SAMPLES = 32
/** Samples along a side and its geodesic when drawing and measuring the gap between them. */
const GAP_SAMPLES = 128

/**
 * Each box side's kind on the globe (see `SideKind`), and the geodesic between the ends of those
 * that aren't geodesics, drawn in the same projection. 3D boxes' kinds follow from how they're
 * built; a flat map's straight sides are mapped back onto the globe and compared with the great
 * circle through their ends, then with a parallel.
 */
function sideTypes(
  box: CorneredBox,
  proj: GeoProjection,
  projection: ProjectionId,
  n: (v: number) => number,
): SideTypes {
  const invert = (p: readonly [number, number]): [number, number] => {
    const lonLat = proj.invert?.([p[0], p[1]])
    if (!lonLat) throw new Error(`Point ${p} could not be inverted`)
    return lonLat as [number, number]
  }
  const corners = box.kind === 'planar' ? box.corners.map(invert) : box.corners
  const flatKind = (a: readonly [number, number], b: readonly [number, number]): SideKind => {
    const pts: [number, number][] = []
    for (let k = 0; k <= SIDE_SAMPLES; k++) {
      const t = k / SIDE_SAMPLES
      pts.push(invert([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]))
    }
    const va = toVec(pts[0]!)
    const vb = toVec(pts[SIDE_SAMPLES]!)
    const plane = normalize(cross(va, vb))
    const off = Math.max(...pts.map((p) => Math.abs(dot(toVec(p), plane))))
    // Longitudes relative to the first point's: invert() wraps them to ±180°, so a side on the
    // antimeridian would otherwise jump between −180° and 180°.
    const rel = (p: [number, number], i: 0 | 1) =>
      i ? p[1] : ((((p[0] - pts[0]![0] + 180) % 360) + 360) % 360) - 180
    const spread = (i: 0 | 1) =>
      Math.max(...pts.map((p) => rel(p, i))) - Math.min(...pts.map((p) => rel(p, i)))
    // Within a millionth of the side's length of the great circle: a geodesic.
    if (off < distance(va, vb) * 1e-6) return spread(0) < 1e-6 ? 'meridian' : 'geodesic'
    if (spread(1) < 1e-6) return 'parallel'
    return projection === 'mercator' ? 'rhumb' : 'curve'
  }

  /** Points along a side on the globe, from a to b, as [lon, lat]. */
  const alongSide = (i: number, a: [number, number], b: [number, number]): [number, number][] => {
    const pts: [number, number][] = []
    if (box.kind === 'planar') {
      const [p, q] = [box.corners[i]!, box.corners[(i + 1) % box.corners.length]!]
      for (let k = 0; k <= GAP_SAMPLES; k++) {
        const t = k / GAP_SAMPLES
        pts.push(invert([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]))
      }
      return pts
    }
    // A circle around the box's pole: turn a about the pole until it reaches b, the short way
    // round, as lat/long boxes span under 180° of longitude (see `boxOf` in latLongBox.ts).
    const P = box.kind === 'lonlat' && box.pole ? toVec(box.pole.at) : ([0, 0, 1] as Vec)
    const [va, vb] = [toVec(a), toVec(b)]
    const [pa, pb] = [add(va, P, -dot(va, P)), add(vb, P, -dot(vb, P))]
    const turn = Math.atan2(dot(cross(pa, pb), P), dot(pa, pb))
    const w = cross(P, va)
    for (let k = 0; k <= GAP_SAMPLES; k++) {
      const t = (turn * k) / GAP_SAMPLES
      const v = add(
        add(add(va, va, Math.cos(t) - 1), w, Math.sin(t)),
        P,
        dot(P, va) * (1 - Math.cos(t)),
      )
      pts.push(toLonLat(v, a[0]))
    }
    return pts
  }
  const projected = project(proj, corners)
  const centroid: Point = [
    projected.reduce((sum, p) => sum + p[0], 0) / projected.length,
    projected.reduce((sum, p) => sum + p[1], 0) / projected.length,
  ]
  const pathOf = (pts: readonly Point[], close = false) =>
    pts.map(([x, y], k) => `${k ? 'L' : 'M'}${n(x)} ${n(y)}`).join('') + (close ? 'Z' : '')

  const sides: SideTypes['sides'] = []
  const geodesics: GapGeodesic[] = []
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length]!
    const [va, vb] = [toVec(a), toVec(b)]
    if (distance(va, vb) < 1e-9) return
    let kind: SideKind
    if (box.kind === 'spherical') kind = 'geodesic'
    else if (box.kind === 'lonlat') {
      // Corners run along the parallel nearest the pole first, then down a meridian.
      const moved = !!box.pole
      kind =
        i % 2 === 0 ? (moved ? 'pole-circle' : 'parallel') : moved ? 'pole-meridian' : 'meridian'
    } else kind = flatKind(box.corners[i]!, box.corners[(i + 1) % corners.length]!)
    const mid = midpoint(va, vb)
    const direction =
      Math.abs(dot(toward(mid, vb), eastNorth(mid)[1])) >= Math.SQRT1_2 ? 'ns' : 'ew'
    sides.push({ kind, direction })
    if (!isGeodesic(kind)) {
      const along = geoInterpolate(a, b)
      const geo: [number, number][] = []
      for (let k = 0; k <= GAP_SAMPLES; k++) geo.push(along(k / GAP_SAMPLES) as [number, number])
      const side = alongSide(i, a, b)
      // A side can cross its geodesic (straight lines on an Albers map can), leaving a lobe on
      // each side of it; the gap is their total, not the difference a single ring would give.
      const lobes = gapLobes(side)
      const sphere = lobes.reduce((sum, lobe) => {
        const a = geoArea({ type: 'Polygon', coordinates: [[...lobe, lobe[0]!]] })
        return sum + Math.min(a, 4 * Math.PI - a)
      }, 0)
      const geoXY = project(proj, geo)
      const sideXY =
        box.kind === 'planar'
          ? [box.corners[i]!, box.corners[(i + 1) % corners.length]!]
          : project(proj, side)
      const flat = [...sideXY, ...geoXY.slice(0, -1).reverse()]
      const mapArea = lobes.reduce(
        (sum, lobe) => sum + Math.abs(shoelace(project(proj, lobe))) / 2,
        0,
      )
      // Away from the box: the side of the chord facing away from the corners' center.
      const [pa, pb] = [projected[i]!, projected[(i + 1) % corners.length]!]
      const len = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) || 1
      let normal: [number, number] = [-(pb[1] - pa[1]) / len, (pb[0] - pa[0]) / len]
      const mid: Point = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2]
      if (normal[0] * (mid[0] - centroid[0]) + normal[1] * (mid[1] - centroid[1]) < 0)
        normal = [-normal[0], -normal[1]]
      geodesics.push({
        line: pathOf(geoXY),
        side: pathOf(sideXY),
        gap: pathOf(flat, true),
        area: sphere * EARTH_RADIUS_M ** 2,
        mapArea: box.kind === 'planar' ? mapArea * EARTH_RADIUS_M ** 2 : undefined,
        outward: normal,
      })
    }
  })
  return { sides, geodesics }
}

/** Twice the signed area of a closed polygon (the last point joins the first). */
function shoelace(ring: readonly Point[]): number {
  let sum = 0
  ring.forEach((p, k) => {
    const q = ring[(k + 1) % ring.length]!
    sum += p[0] * q[1] - q[0] * p[1]
  })
  return sum
}

/**
 * The gap between a side (sampled from end to end, [lon, lat]) and the geodesic joining its ends,
 * as one ring per lobe: split where the side crosses the geodesic's great circle, each piece
 * closed back along the geodesic.
 */
export function gapLobes(side: readonly [number, number][]): [number, number][][] {
  const vs = side.map(toVec)
  const plane = normalize(cross(vs[0]!, vs[vs.length - 1]!))
  const off = vs.map((v) => dot(v, plane))
  const max = Math.max(...off.map(Math.abs))
  // Ignore wobble at rounding level (the ends sit on the plane).
  const sign = (k: number) => (Math.abs(off[k]!) <= max * 1e-6 ? 0 : Math.sign(off[k]!))
  const cuts: { k: number; at: [number, number] }[] = [{ k: 0, at: side[0]! }]
  let last = 0
  for (let k = 1; k < side.length - 1; k++) {
    const s = sign(k)
    if (!s) continue
    if (last && s !== last) {
      // Between the previous signed sample and this one: where the offset is zero.
      let j = k - 1
      while (!sign(j)) j--
      const t = off[j]! / (off[j]! - off[k]!)
      const v = normalize(add(add([0, 0, 0], vs[j]!, 1 - t), vs[k]!, t))
      cuts.push({ k, at: toLonLat(v, side[j]![0]) })
    }
    last = s
  }
  cuts.push({ k: side.length - 1, at: side[side.length - 1]! })
  const lobes: [number, number][][] = []
  for (let c = 1; c < cuts.length; c++) {
    const [from, to] = [cuts[c - 1]!, cuts[c]!]
    const along: [number, number][] = [from.at, ...side.slice(from.k + 1, to.k), to.at]
    const back = geoInterpolate(to.at, from.at)
    const geo: [number, number][] = []
    for (let k = 1; k < GAP_SAMPLES; k++) geo.push(back(k / GAP_SAMPLES) as [number, number])
    lobes.push([...along, ...geo])
  }
  return lobes
}

/** Angles this close to 90° (labeled 90.0°) get a right-angle mark instead of an arc. */
const RIGHT_ANGLE = 0.005
/** Angles this close to each other count as equal and share tick marks. */
const EQUAL_ANGLES = 0.05

/**
 * Corner angle labels and marks. Each corner gets an arc across its angle (a small square for a
 * right angle); arcs of equal angles get the same number of ticks, one per group of equal
 * angles, as in geometry diagrams. Each label sits inside its corner beyond the mark, along the
 * line splitting the angle, far enough to clear both sides. Where two would overlap (a short
 * side, as on a narrow trapezoid), the later one moves just outside its corner instead. `extent`
 * covers every label, so the view can grow to fit those outside.
 */
function angleLabels(
  box: CorneredBox,
  proj: GeoProjection,
  size: number,
  n: (v: number) => number,
): AngleLabels & { extent: Bounds } {
  const fontSize = size * 0.03
  const radius = fontSize * 1.1
  const gap = fontSize * 0.35
  const corners = boxCorners(box, proj, size)
  const unit = (x: number, y: number): Point => {
    const l = Math.hypot(x, y) || 1
    return [x / l, y / l]
  }

  // Groups of equal angles that aren't right angles, numbered in corner order.
  const ticks = corners.map(() => 0)
  let groups = 0
  corners.forEach((c, i) => {
    if (ticks[i] || Math.abs(c.angle - 90) < RIGHT_ANGLE) return
    const equal = corners
      .map((d, j) => j)
      .filter((j) => j >= i && !ticks[j] && Math.abs(corners[j]!.angle - c.angle) < EQUAL_ANGLES)
    if (equal.length < 2) return
    groups++
    for (const j of equal) ticks[j] = groups
  })

  const marks: string[] = []
  const pt = (p: Point) => `${n(p[0])} ${n(p[1])}`
  const placed = corners.map(({ at, angle, merged, toward: ends }, i) => {
    const text = formatAngle(angle)
    const [w, h] = [text.length * fontSize * 0.6, fontSize]
    const sides = ends.map((q) => unit(q[0] - at[0], q[1] - at[1]))
    const [u, v] = sides as [Point, Point]
    const bisector = unit(u[0] + v[0], u[1] + v[1])
    const along = (d: Point, r: number): Point => [at[0] + d[0] * r, at[1] + d[1] * r]

    if (Math.abs(angle - 90) < RIGHT_ANGLE) {
      // Two short strokes along the sides' directions; a square where the map keeps the angle.
      const r = radius * 0.7
      marks.push(
        `M${pt(along(u, r))}L${pt([at[0] + (u[0] + v[0]) * r, at[1] + (u[1] + v[1]) * r])}L${pt(along(v, r))}`,
      )
    } else {
      // Boxes are convex, so every corner is under 180° and the arc is the small one.
      const sweep = u[0] * v[1] - u[1] * v[0] > 0 ? 1 : 0
      marks.push(
        `M${pt(along(u, radius))}A${n(radius)} ${n(radius)} 0 0 ${sweep} ${pt(along(v, radius))}`,
      )
      const k = ticks[i]!
      const mid = Math.atan2(bisector[1], bisector[0])
      for (let t = 0; t < k; t++) {
        const a = mid + ((t - (k - 1) / 2) * fontSize * 0.3) / radius
        const d: Point = [Math.cos(a), Math.sin(a)]
        marks.push(
          `M${pt(along(d, radius - fontSize * 0.3))}L${pt(along(d, radius + fontSize * 0.3))}`,
        )
      }
    }

    // Distance along the bisector at which the label's box is a small gap from each side, and
    // beyond the mark.
    const halfDepth = (w / 2) * Math.abs(bisector[0]) + (h / 2) * Math.abs(bisector[1])
    const reach = Math.max(
      radius + fontSize * 0.3 + halfDepth,
      ...sides.map(([ex, ey]) => {
        const [nx, ny] = [-ey, ex]
        const need = (w / 2) * Math.abs(nx) + (h / 2) * Math.abs(ny) + gap
        return need / Math.max(0.2, Math.abs(bisector[0] * nx + bisector[1] * ny))
      }),
    )
    // Outside, the sides run away from the label, so it only has to clear the corner itself.
    const out = halfDepth + gap
    return {
      text,
      angle,
      merged,
      w,
      h,
      center: along(bisector, reach),
      outside: along(bisector, -out),
    }
  })
  const rect = (l: (typeof placed)[number]): Bounds => ({
    minX: l.center[0] - l.w / 2,
    maxX: l.center[0] + l.w / 2,
    minY: l.center[1] - l.h / 2,
    maxY: l.center[1] + l.h / 2,
  })
  const overlaps = (a: Bounds, b: Bounds) =>
    a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY
  placed.forEach((l, i) => {
    if (placed.slice(0, i).some((o) => overlaps(rect(o), rect(l)))) l.center = l.outside
  })
  const rects = placed.map(rect)
  return {
    labels: placed.map((l) => ({
      x: n(l.center[0]),
      y: n(l.center[1]),
      text: l.text,
      precise: `${l.angle.toFixed(3)}°`,
      merged: !!l.merged,
    })),
    marks: marks.join(''),
    fontSize: n(fontSize),
    extent: {
      minX: Math.min(...rects.map((r) => r.minX)),
      minY: Math.min(...rects.map((r) => r.minY)),
      maxX: Math.max(...rects.map((r) => r.maxX)),
      maxY: Math.max(...rects.map((r) => r.maxY)),
    },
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
