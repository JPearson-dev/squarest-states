/**
 * "Widest at one latitude" boxes: width is the widest distance between a state's outermost land
 * at a single row (a parallel in 3D, a horizontal line of the map on flat maps), height is its
 * full extent at right angles. The box is a band that wide whose sides sit, at every row, half the
 * width either side of the middle of that row's land, so it holds the whole state.
 *
 * Works on rings of [u, v] points, u along rows and v across them: projected x and y on flat maps,
 * longitude and latitude in degrees in 3D (edges are straight in lat/long there, the Census
 * convention, so rows cut them by linear interpolation either way).
 */
import { golden } from './optimize'
import { simplifyIndices, type Point } from './planar'

type Ring = readonly Point[]

/** A row's outermost land, `lo` to `hi` along it. */
export interface RowSpan {
  v: number
  lo: number
  hi: number
}

/**
 * Edges bucketed by v, so each row only checks the few edges near it. Rows are cut at every edge
 * crossing them, ends included, so a row through a vertex sees it.
 */
class RowIndex {
  private readonly edges: Float64Array
  private readonly bins: number[][]
  private readonly v0: number
  private readonly binSize: number
  readonly vMin: number
  readonly vMax: number
  readonly vertexRows: number[]

  constructor(rings: readonly Ring[]) {
    const edges: number[] = []
    let vMin = Infinity
    let vMax = -Infinity
    const rows = new Set<number>()
    for (const ring of rings) {
      for (let i = 0; i + 1 < ring.length; i++) {
        const [u0, v0] = ring[i]!
        const [u1, v1] = ring[i + 1]!
        edges.push(u0, v0, u1, v1)
        rows.add(v0)
        vMin = Math.min(vMin, v0, v1)
        vMax = Math.max(vMax, v0, v1)
      }
    }
    this.edges = Float64Array.from(edges)
    this.vMin = vMin
    this.vMax = vMax
    this.vertexRows = [...rows]
    const count = edges.length / 4
    const nBins = Math.max(1, Math.ceil(count / 8))
    this.v0 = vMin
    this.binSize = (vMax - vMin) / nBins || 1
    this.bins = Array.from({ length: nBins }, () => [])
    for (let e = 0; e < count; e++) {
      const a = this.edges[e * 4 + 1]!
      const b = this.edges[e * 4 + 3]!
      const first = this.bin(Math.min(a, b))
      const last = this.bin(Math.max(a, b))
      for (let k = first; k <= last; k++) this.bins[k]!.push(e)
    }
  }

  private bin(v: number) {
    return Math.min(this.bins.length - 1, Math.max(0, Math.floor((v - this.v0) / this.binSize)))
  }

  /** The outermost land along row `v`, or undefined where the row crosses no land. */
  span(v: number): RowSpan | undefined {
    let lo = Infinity
    let hi = -Infinity
    const E = this.edges
    for (const e of this.bins[this.bin(v)]!) {
      const u0 = E[e * 4]!
      const v0 = E[e * 4 + 1]!
      const u1 = E[e * 4 + 2]!
      const v1 = E[e * 4 + 3]!
      if (v < Math.min(v0, v1) || v > Math.max(v0, v1)) continue
      if (v0 === v1) {
        lo = Math.min(lo, u0, u1)
        hi = Math.max(hi, u0, u1)
        continue
      }
      const u = u0 + ((v - v0) / (v1 - v0)) * (u1 - u0)
      if (u < lo) lo = u
      if (u > hi) hi = u
    }
    return lo <= hi ? { v, lo, hi } : undefined
  }
}

/**
 * The row where the land is widest, with `scale(v)` converting a span along row v into a
 * distance (cos latitude in 3D, 1 on flat maps). Between vertices a row's span changes linearly,
 * so the widest row is at a vertex (in 3D up to the tiny change of cos latitude between them).
 */
function widestRow(index: RowIndex, scale: (v: number) => number): RowSpan & { width: number } {
  let best: (RowSpan & { width: number }) | undefined
  for (const v of index.vertexRows) {
    const s = index.span(v)
    if (!s) continue
    const width = (s.hi - s.lo) * scale(v)
    if (!best || width > best.width) best = { ...s, width }
  }
  if (!best) throw new Error('No land to measure')
  return best
}

export interface WidestBox {
  /** Widest distance at one row, in the rings' units after `scale` (radians in 3D). */
  width: number
  /** Full extent across rows, or for `both` the longest at one column. */
  height: number
  /** The band, a closed ring of [u, v] points; absent for `both`. */
  ring?: Point[]
  /** The widest row, as its two ends; for `both`, also the longest column's two ends. */
  lines: [Point, Point][]
}

export interface WidestOptions {
  /** Converts a span along row v into a distance (default 1). */
  scale?: (v: number) => number
  /**
   * Converts a band width at row v back into a span along it, the inverse of `scale` (default
   * the width itself).
   */
  unscale?: (width: number, v: number) => number
  /** Height as the longest single column too, rather than the full extent (no band then). */
  both?: boolean
  /** Rows sampled to draw the band's wobbling sides. */
  samples?: number
}

/** The box for exterior rings already in row coordinates (see the module comment). */
export function widestBox(rings: readonly Ring[], options: WidestOptions = {}): WidestBox {
  const scale = options.scale ?? (() => 1)
  const unscale = options.unscale ?? ((w: number) => w)
  const index = new RowIndex(rings)
  const row = widestRow(index, scale)
  const widthLine: [Point, Point] = [
    [row.lo, row.v],
    [row.hi, row.v],
  ]
  if (options.both) {
    // Columns: swap u and v. Distances along a column (a meridian in 3D) need no scaling.
    const columns = new RowIndex(rings.map((r) => r.map(([u, v]) => [v, u] as Point)))
    const col = widestRow(columns, () => 1)
    return {
      width: row.width,
      height: col.width,
      lines: [
        widthLine,
        [
          [col.v, col.lo],
          [col.v, col.hi],
        ],
      ],
    }
  }
  return {
    width: row.width,
    height: index.vMax - index.vMin,
    ring: bandRing(index, row.width, unscale, options.samples ?? 240),
    lines: [widthLine],
  }
}

/**
 * The band's outline: up one side and down the other, each side half the width from the middle
 * of the land at that row. Rows are sampled at the middle of each step, and the top and bottom
 * edges take the nearest sampled row's middle: at the very top or bottom the land is a single
 * point (a corner), which would pull the band into a spike. Rows that cross no land (between
 * islands) keep the last middle.
 */
function bandRing(
  index: RowIndex,
  width: number,
  unscale: (width: number, v: number) => number,
  samples: number,
): Point[] {
  const { vMin, vMax } = index
  const rows = Array.from(
    { length: samples },
    (_, k) => vMin + ((vMax - vMin) * (k + 0.5)) / samples,
  )
  const spans = rows.map((v) => index.span(v))
  let mid = spans.find((s) => s) ?? { lo: 0, hi: 0 }
  const middles = spans.map((s) => {
    if (s) mid = s
    return (mid.lo + mid.hi) / 2
  })
  const vs = [vMin, ...rows, vMax]
  const cs = [middles[0]!, ...middles, middles[middles.length - 1]!]
  const left: Point[] = []
  const right: Point[] = []
  vs.forEach((v, k) => {
    const half = unscale(width, v) / 2
    left.push([cs[k]! - half, v])
    right.push([cs[k]! + half, v])
  })
  const ring = [...left, ...right.reverse()]
  ring.push(ring[0]!)
  return ring
}

const rotate = ([x, y]: Point, c: number, s: number): Point => [x * c - y * s, x * s + y * c]

/**
 * A flat map's box with rows at any angle: the angle giving the band (or, for `both`, the width ×
 * height rectangle) the smallest area. Searched on simplified outlines (within 1/200 of the
 * state's size for a grid of 3° steps, 1/1,000 to refine), then measured on the full one. Returns the box in map coordinates and the angle of its rows (radians).
 */
export function rotatedWidestBox(
  rings: readonly Ring[],
  both: boolean,
): WidestBox & { angle: number } {
  // A loop, not Math.max(...points): spreading a whole outline overflows the browser's stack.
  let [x0, x1, y0, y1] = [Infinity, -Infinity, Infinity, -Infinity]
  for (const ring of rings)
    for (const [x, y] of ring) {
      x0 = Math.min(x0, x)
      x1 = Math.max(x1, x)
      y0 = Math.min(y0, y)
      y1 = Math.max(y1, y)
    }
  const size = Math.max(x1 - x0, y1 - y0)
  const simplified = (tolerance: number) =>
    rings
      .map((r) => simplifyIndices(r, size * tolerance).map((i) => r[i]!))
      .filter((r) => r.length > 1)
  const coarse = simplified(5e-3)
  const medium = simplified(1e-3)
  const at = (shape: readonly Ring[], angle: number) => {
    const [c, s] = [Math.cos(-angle), Math.sin(-angle)]
    return widestBox(
      shape.map((r) => r.map((p) => rotate(p, c, s))),
      { both, samples: 2 },
    )
  }
  const area = (shape: readonly Ring[]) => (angle: number) => {
    const b = at(shape, angle)
    return b.width * b.height
  }
  // Rows at θ and θ + 180° are the same rows.
  const steps = 60
  const step = Math.PI / steps
  let best = { x: 0, value: Infinity }
  for (let i = 0; i < steps; i++) {
    const value = area(coarse)(i * step)
    if (value < best.value) best = { x: i * step, value }
  }
  const refined = golden(area(medium), best.x - step, best.x + step, 12)
  const angle = refined.value < area(medium)(best.x) ? refined.x : best.x
  const [c, s] = [Math.cos(-angle), Math.sin(-angle)]
  const box = widestBox(
    rings.map((r) => r.map((p) => rotate(p, c, s))),
    { both },
  )
  const [cb, sb] = [Math.cos(angle), Math.sin(angle)]
  const back = (p: Point) => rotate(p, cb, sb)
  return {
    ...box,
    ring: box.ring?.map(back),
    lines: box.lines.map(([a, b]) => [back(a), back(b)] as [Point, Point]),
    angle,
  }
}
