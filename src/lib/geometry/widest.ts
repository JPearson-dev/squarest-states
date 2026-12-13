/**
 * "Widest at one latitude" boxes: width is the widest distance between a state's outermost land
 * at a single row (a parallel in 3D, a horizontal line of the map on flat maps), height is its
 * full extent at right angles. The box is a band that wide, as straight as it can be while holding
 * the whole state (see `bandRing`).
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
  /** Whether to build the band's outline (default true); searches only need the numbers. */
  outline?: boolean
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
    ring:
      options.outline === false
        ? undefined
        : bandRing(rings, index, row.width, unscale, options.samples ?? 240),
    lines: [widthLine],
  }
}

/**
 * The band's outline: up one side and down the other, the full width apart at every row. At each
 * sampled row the band may sit anywhere that still holds that row's land (its middle between
 * hi − width/2 and lo + width/2; anywhere in rows with no land, between islands). Its middle is
 * the shortest line through those ranges, like a string pulled taut between them: the band runs
 * straight and moves sideways only where the land makes it, at the most gently it can.
 *
 * So it holds the whole state, its area is still width × height, and it has no spikes from a
 * corner or a sliver at the top or bottom (a single row's land off to one side) or from islands
 * that make each row's ends jump (Alaska's Panhandle), which centering it on each row's land gave.
 * Rows are sampled at the middle of each step, plus the top and bottom; islands too small to be
 * sure of meeting a sampled row count as their bounding rectangles, with rows at their top and
 * bottom (Hawaii's smaller islands).
 */
function bandRing(
  rings: readonly Ring[],
  index: RowIndex,
  width: number,
  unscale: (width: number, v: number) => number,
  samples: number,
): Point[] {
  const { vMin, vMax } = index
  const step = (vMax - vMin) / samples
  // Islands under a few steps tall could fall between sampled rows and be left outside the band,
  // so each counts as its whole bounding rectangle, with rows at its top and bottom.
  const islands: { v0: number; v1: number; u0: number; u1: number }[] = []
  for (const ring of rings) {
    let [u0, u1, v0, v1] = [Infinity, -Infinity, Infinity, -Infinity]
    for (const [u, v] of ring) {
      u0 = Math.min(u0, u)
      u1 = Math.max(u1, u)
      v0 = Math.min(v0, v)
      v1 = Math.max(v1, v)
    }
    if (v1 - v0 < 3 * step) islands.push({ v0, v1, u0, u1 })
  }
  const vs = [
    ...new Set([
      vMin,
      ...Array.from({ length: samples }, (_, k) => vMin + step * (k + 0.5)),
      ...islands.flatMap((i) => [i.v0, i.v1]),
      vMax,
    ]),
  ].sort((a, b) => a - b)
  const spans = vs.map((v) => {
    const s = index.span(v)
    let [lo, hi] = s ? [s.lo, s.hi] : [Infinity, -Infinity]
    for (const i of islands)
      if (v >= i.v0 && v <= i.v1) {
        lo = Math.min(lo, i.u0)
        hi = Math.max(hi, i.u1)
      }
    return lo <= hi ? { lo, hi } : undefined
  })
  const halves = vs.map((v) => unscale(width, v) / 2)
  // Rows with no land are free; bound them well outside the state so the funnel stays finite.
  let [uMin, uMax] = [Infinity, -Infinity]
  for (const s of spans)
    if (s) {
      uMin = Math.min(uMin, s.lo)
      uMax = Math.max(uMax, s.hi)
    }
  const far = Math.max(...halves) * 4 + (uMax - uMin)
  const gates: [number, number][] = spans.map((s, k) => {
    if (!s) return [uMin - far, uMax + far]
    const a = s.hi - halves[k]!
    const b = s.lo + halves[k]!
    // A sampled row can be a hair wider than the width in 3D, where cos latitude changes.
    return a <= b ? [a, b] : [(a + b) / 2, (a + b) / 2]
  })
  const middles = tautString(vs, gates)
  const left: Point[] = vs.map((v, k) => [middles[k]! - halves[k]!, v])
  const right: Point[] = vs.map((v, k) => [middles[k]! + halves[k]!, v])
  const ring = [...left, ...right.reverse()]
  ring.push(ring[0]!)
  return ring
}

/**
 * The shortest line through gates `[a, b]` at increasing heights `vs`, as its position at each
 * height, with both ends free to slide along their gates. A funnel walk (the "simple stupid
 * funnel algorithm" of path finding) between fixed ends, repeated with each end moved below or
 * above the line's first or last bend until the ends settle.
 */
export function tautString(vs: readonly number[], gates: readonly [number, number][]): number[] {
  const n = vs.length
  const clamp = (x: number, [a, b]: [number, number]) => Math.min(Math.max(x, a), b)
  let start = (gates[0]![0] + gates[0]![1]) / 2
  let end = (gates[n - 1]![0] + gates[n - 1]![1]) / 2
  let path: Point[] = []
  for (let round = 0; round < 8; round++) {
    path = funnel(vs, gates, start, end)
    const s = path.length > 2 ? clamp(path[1]![0], gates[0]!) : clamp(end, gates[0]!)
    const e =
      path.length > 2 ? clamp(path[path.length - 2]![0], gates[n - 1]!) : clamp(s, gates[n - 1]!)
    if (s === start && e === end) break
    ;[start, end] = [s, e]
  }
  // Position at each height, along the path's straight runs.
  const out: number[] = []
  let j = 0
  for (const v of vs) {
    while (j + 1 < path.length - 1 && path[j + 1]![1] < v) j++
    const [x0, y0] = path[j]!
    const [x1, y1] = path[j + 1] ?? path[j]!
    out.push(y1 === y0 ? x1 : x0 + ((v - y0) / (y1 - y0)) * (x1 - x0))
  }
  return out
}

/** The shortest path from `start` on the first gate to `end` on the last, through the others. */
function funnel(
  vs: readonly number[],
  gates: readonly [number, number][],
  start: number,
  end: number,
): Point[] {
  const n = vs.length
  // Portals as [low-u, high-u] ends; the first and last are the fixed ends.
  const lows: Point[] = gates.map(([a], k) => [a, vs[k]!])
  const highs: Point[] = gates.map(([, b], k) => [b, vs[k]!])
  lows[0] = highs[0] = [start, vs[0]!]
  lows[n - 1] = highs[n - 1] = [end, vs[n - 1]!]
  // > 0 when c is on the low-u side of the ray from a through b (heights increasing).
  const side = (a: Point, b: Point, c: Point) =>
    (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  const same = (p: Point, q: Point) => p[0] === q[0] && p[1] === q[1]
  const path: Point[] = [lows[0]]
  let apex = lows[0]
  let low = lows[0]
  let high = lows[0]
  let lowAt = 0
  let highAt = 0
  for (let i = 1; i < n; i++) {
    const L = lows[i]!
    const H = highs[i]!
    // Tighten the high-u side.
    if (side(apex, high, H) >= 0) {
      if (same(apex, high) || side(apex, low, H) < 0) {
        high = H
        highAt = i
      } else {
        // Crossed the low side: its end is a bend.
        path.push(low)
        apex = high = low
        i = highAt = lowAt
        continue
      }
    }
    // Tighten the low-u side.
    if (side(apex, low, L) <= 0) {
      if (same(apex, low) || side(apex, high, L) > 0) {
        low = L
        lowAt = i
      } else {
        path.push(high)
        apex = low = high
        i = lowAt = highAt
        continue
      }
    }
  }
  path.push(lows[n - 1]!)
  // A bend found at the end itself repeats it.
  return path.filter((p, k) => k === 0 || !same(p, path[k - 1]!))
}

const rotate = ([x, y]: Point, c: number, s: number): Point => [x * c - y * s, x * s + y * c]

/**
 * A flat map's box with rows at any angle: the angle giving the band (or, for `both`, the width ×
 * height rectangle) the smallest area. Searched on simplified outlines (within 1/200 of the
 * state's size for a grid of 3° steps, 1/1,000 to refine), then measured on the full one and
 * kept only if it beats the aligned box there, so turning never scores worse. Returns the box in
 * map coordinates and the angle of its rows (radians).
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
      { both, outline: false },
    )
  }
  const area = (shape: readonly Ring[]) => (angle: number) => {
    const b = at(shape, angle)
    return b.width * b.height
  }
  // Rows at θ and θ + 180° are the same rows; with columns measured too, θ + 90° swaps rows and
  // columns, so the product repeats every 90°.
  const step = Math.PI / 60
  const steps = both ? 30 : 60
  let best = { x: 0, value: Infinity }
  for (let i = 0; i < steps; i++) {
    const value = area(coarse)(i * step)
    if (value < best.value) best = { x: i * step, value }
  }
  const refined = golden(area(medium), best.x - step, best.x + step, 12)
  let angle = refined.value < area(medium)(best.x) ? refined.x : best.x
  const full = (angle: number, outline: boolean) => {
    const [c, s] = [Math.cos(-angle), Math.sin(-angle)]
    return widestBox(
      rings.map((r) => r.map((p) => rotate(p, c, s))),
      { both, outline },
    )
  }
  // The search ran on simplified outlines; on the full one, aligned may still do better. Aligned
  // is measured without the band's outline (240 rows and a taut string), drawn only if it wins.
  let box = full(angle, true)
  if (angle !== 0) {
    const aligned = full(0, false)
    if (!(box.width * box.height < aligned.width * aligned.height)) {
      angle = 0
      box = full(0, true)
    }
  }
  const [cb, sb] = [Math.cos(angle), Math.sin(angle)]
  const back = (p: Point) => rotate(p, cb, sb)
  return {
    ...box,
    ring: box.ring?.map(back),
    lines: box.lines.map(([a, b]) => [back(a), back(b)] as [Point, Point]),
    angle,
  }
}
