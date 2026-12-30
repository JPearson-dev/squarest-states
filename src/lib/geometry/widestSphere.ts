/**
 * "Widest at one latitude" boxes on the sphere (see `widest.ts` for the box itself). Rows are the
 * parallels of a pole, heights run along its meridians. Aligned, that's the real North Pole.
 * Rotated, the pole is placed 90° from the state's centroid, so the state sits on that pole's
 * equator and its rows are nearly great circles across it, in whichever direction gives the
 * smallest area; the real pole is kept where it does better (it isn't 90° away, so the search
 * can't reach it). A pole nearer the state would make its parallels curve and spread apart
 * across it, which is why it isn't searched.
 */
import { golden } from './optimize'
import { simplifyIndices, type Point } from './planar'
import { add, cross, dot, eastNorth, toLonLat, toVec, type Vec } from './sphere'
import { widestBox } from './widest'

const RAD = Math.PI / 180

export interface SphericalWidest {
  /** Widest distance along one of the pole's parallels, radians. */
  width: number
  /** Full span across the parallels, or for `both` the longest along one meridian, radians. */
  height: number
  /** The band, a closed [lon, lat] ring (degrees), densified; absent for `both`. */
  ring?: [number, number][]
  /** The widest row, then for `both` the longest column, as [lon, lat] polylines. */
  lines: [number, number][][]
  /** The pole moved for a rotated box; absent where the real pole was used. */
  pole?: {
    at: [number, number]
    /** How far the rows are turned from east–west at the centroid, radians (−90° to 90°). */
    turn: number
  }
}

/** A pole's frame: P, with longitude 0 through the centroid c0 (b1) and b2 = P × b1. */
export interface Frame {
  P: Vec
  b1: Vec
  b2: Vec
}

export const toFrame = ({ P, b1, b2 }: Frame, v: Vec): Point => [
  Math.atan2(dot(v, b2), dot(v, b1)) / RAD,
  Math.asin(Math.max(-1, Math.min(1, dot(v, P)))) / RAD,
]
export const fromFrame = ({ P, b1, b2 }: Frame, [λ, φ]: Point): Vec => {
  const [l, p] = [λ * RAD, φ * RAD]
  return add(
    add(add([0, 0, 0], b1, Math.cos(p) * Math.cos(l)), b2, Math.cos(p) * Math.sin(l)),
    P,
    Math.sin(p),
  )
}

const options = (both: boolean) => ({
  both,
  scale: (φ: number) => Math.cos(φ * RAD) * RAD,
  unscale: (w: number, φ: number) => w / RAD / Math.cos(φ * RAD),
})

/**
 * Points along a [u, v] polyline's straight runs in row coordinates, so they follow the pole's
 * parallels and meridians once mapped back: at most 0.25° apart along constant-v runs (the band's
 * top and bottom, which would otherwise be single chords cutting inside the state) and 32 to a
 * measured line.
 */
function alongParallels(ring: readonly Point[]): Point[] {
  const out: Point[] = []
  ring.forEach(([u, v], i) => {
    const prev = ring[i - 1]
    if (prev && prev[1] === v) {
      const n = Math.ceil(Math.abs(u - prev[0]) / 0.25)
      for (let k = 1; k < n; k++) out.push([prev[0] + ((u - prev[0]) * k) / n, v])
    }
    out.push([u, v])
  })
  return out
}
const densify = ([a, z]: readonly [Point, Point]): Point[] =>
  Array.from({ length: 33 }, (_, k) => {
    const t = k / 32
    return [a[0] + (z[0] - a[0]) * t, a[1] + (z[1] - a[1]) * t] as Point
  })

/**
 * The box for exterior rings of [lon, lat] degrees, around the real pole or, `rotated`, the
 * best pole 90° from `center` (the state's centroid) if that does better. `rows` replaces the
 * sphere's conversion between a row's longitude span and its length (and `width` is then in its
 * units), for measuring rows on the ellipsoid; it isn't used to turn the rows.
 */
export function sphericalWidest(
  rings: readonly (readonly [number, number])[][],
  center: [number, number],
  {
    both,
    rotated,
    rows,
  }: {
    both: boolean
    rotated: boolean
    rows?: { scale: (φ: number) => number; unscale: (w: number, φ: number) => number }
  },
): SphericalWidest {
  if (rows && rotated) throw new Error('Rows can only be rescaled along the real parallels')
  const opts = rows ? { both, ...rows } : options(both)
  // When turning, aligned is measured without the band's outline (240 rows and a taut string),
  // drawn only if it wins; the turned box (usually the winner) is drawn as it's measured.
  const aligned = widestBox(rings as Point[][], rotated ? { ...opts, outline: false } : opts)
  const area = (b: { width: number; height: number }) => b.width * b.height
  let best: { box?: typeof aligned; frame?: Frame; turn?: number } = {}

  if (rotated) {
    const c0 = toVec(center)
    const [east, north] = eastNorth(c0)
    const vecs = rings.map((r) => r.map(toVec))
    // Pole at bearing β from c0 (from east toward north), 90° away; β and β + 180° give the same
    // rows, so β runs over half a turn.
    const frameAt = (β: number): Frame => {
      const P = add(add([0, 0, 0], east, Math.cos(β)), north, Math.sin(β))
      return { P, b1: c0, b2: cross(P, c0) }
    }
    // Searched on simplified outlines, as for flat maps: within 1/200 of the state's size for a
    // grid of 3° steps, 1/1,000 to refine, then measured on the full outline.
    const xy = vecs.map((r) =>
      r.map((v): Point => {
        const d = dot(v, c0)
        return [dot(v, east) / d, dot(v, north) / d]
      }),
    )
    let size = 0
    for (const r of xy) for (const [x, y] of r) size = Math.max(size, Math.abs(x), Math.abs(y))
    const simplified = (tolerance: number) =>
      vecs
        .map((r, i) => simplifyIndices(xy[i]!, size * 2 * tolerance).map((k) => r[k]!))
        .filter((r) => r.length > 1)
    const coarse = simplified(5e-3)
    const medium = simplified(1e-3)
    const at = (shape: readonly Vec[][], β: number) => {
      const f = frameAt(β)
      return widestBox(
        shape.map((r) => r.map((v) => toFrame(f, v))),
        { ...opts, outline: false },
      )
    }
    const value = (shape: readonly Vec[][]) => (β: number) => area(at(shape, β))
    const steps = 60
    const step = Math.PI / steps
    let grid = { x: 0, value: Infinity }
    for (let i = 0; i < steps; i++) {
      const v = value(coarse)(i * step)
      if (v < grid.value) grid = { x: i * step, value: v }
    }
    const refined = golden(value(medium), grid.x - step, grid.x + step, 12)
    const β = refined.value < value(medium)(grid.x) ? refined.x : grid.x
    const frame = frameAt(β)
    const box = widestBox(
      vecs.map((r) => r.map((v) => toFrame(frame, v))),
      opts,
    )
    if (area(box) < area(aligned)) {
      // Rows run at right angles to the bearing of the pole; fold into −90°…90° from east–west.
      const turn = ((((β - Math.PI / 2) % Math.PI) + 1.5 * Math.PI) % Math.PI) - Math.PI / 2
      best = { box, frame, turn }
    }
  }

  const { frame } = best
  const box = best.box ?? (rotated ? widestBox(rings as Point[][], opts) : aligned)
  const back = (p: Point): [number, number] =>
    frame ? toLonLat(fromFrame(frame, p), center[0]) : [p[0], p[1]]
  return {
    width: box.width,
    height: box.height * RAD,
    ring: box.ring && alongParallels(box.ring).map(back),
    lines: box.lines.map((l) => densify(l).map(back)),
    ...(frame && {
      pole: { at: toLonLat(frame.P, center[0]), turn: best.turn! },
    }),
  }
}
