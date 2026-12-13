/**
 * The diagonal test's two lines. A quadrilateral is a square exactly when its diagonals are at
 * right angles, equal, and each crosses the other at its midpoint. The long line joins the
 * state's two farthest points; the short line is the longest line at right angles to it, anywhere
 * along it, between the state's outermost land (like a widest row: gaps such as bays count). So
 * all four ends are extreme points and only the right angle is forced; the test scores the other
 * three conditions (see `diagonalParts`).
 *
 * On flat maps the lines are straight on the map. On the sphere both are geodesics: lines at
 * right angles to the long line's great circle are the meridians of that circle's pole.
 */
import { convexHull } from './bbox'
import { type Point } from './planar'
import { cross, distance, normalize, add, toLonLat, toVec } from './sphere'
import { widestBox } from './widest'
import { fromFrame, toFrame, type Frame } from './widestSphere'

type Ring = readonly Point[]

export interface Diagonals {
  /** Lengths, in the rings' units (Earth radii on flat maps, radians on the sphere). */
  long: number
  short: number
  /**
   * Where each line crosses the other, as a share of its own length from its first end (0 to 1
   * for the long line; for the short line below 0 or above 1 where it stops before reaching the
   * long line).
   */
  crossOnLong: number
  crossOnShort: number
  /** The long line, then the short line, as polylines in the rings' coordinates. */
  lines: [Point[], Point[]]
}

/** The three parts of the test, each 0 to 1, with 1 for a square (see the module comment). */
export function diagonalParts(
  d: Pick<Diagonals, 'long' | 'short' | 'crossOnLong' | 'crossOnShort'>,
) {
  const centered = (t: number) => Math.max(0, Math.min(1, 1 - 2 * Math.abs(t - 0.5)))
  return {
    lengths: Math.max(0, Math.min(1, d.short / d.long)),
    longCrossing: centered(d.crossOnLong),
    shortCrossing: centered(d.crossOnShort),
  }
}

/** The farthest pair among `points`, by `dist` (all pairs: hulls are a few hundred points). */
function farthest<T>(points: readonly T[], dist: (a: T, b: T) => number): [T, T] {
  let best: [T, T] = [points[0]!, points[0]!]
  let max = -Infinity
  for (let i = 0; i < points.length; i++)
    for (let j = i + 1; j < points.length; j++) {
      const d = dist(points[i]!, points[j]!)
      if (d > max) [max, best] = [d, [points[i]!, points[j]!]]
    }
  return best
}

/**
 * The short line, in coordinates where the long line runs along v at u = 0, from v0 to v1: the
 * widest row (constant v), with where each line crosses the other.
 */
function across(rings: readonly Ring[], v0: number, v1: number) {
  const row = widestBox(rings, { outline: false }).lines[0]!
  const [[lo, v], [hi]] = row
  return {
    short: hi - lo,
    crossOnLong: (v - v0) / (v1 - v0),
    crossOnShort: (0 - lo) / (hi - lo),
    row: [
      [lo, v],
      [hi, v],
    ] as [Point, Point],
  }
}

/**
 * The lines on a flat map, for exterior rings in projected coordinates; `hull`, their convex hull,
 * if already known.
 */
export function planarDiagonals(
  rings: readonly Ring[],
  hull: readonly Point[] = convexHull(rings.flat()),
): Diagonals {
  const [a, b] = farthest(hull, (p, q) => Math.hypot(q[0] - p[0], q[1] - p[1]))
  const long = Math.hypot(b[0] - a[0], b[1] - a[1])
  // v along the long line from a, u at right angles to it.
  const d: Point = [(b[0] - a[0]) / long, (b[1] - a[1]) / long]
  const n: Point = [-d[1], d[0]]
  const to = ([x, y]: Point): Point => {
    const [px, py] = [x - a[0], y - a[1]]
    return [px * n[0] + py * n[1], px * d[0] + py * d[1]]
  }
  const back = ([u, v]: Point): Point => [a[0] + u * n[0] + v * d[0], a[1] + u * n[1] + v * d[1]]
  const c = across(
    rings.map((r) => r.map(to)),
    0,
    long,
  )
  return {
    long,
    short: c.short,
    crossOnLong: c.crossOnLong,
    crossOnShort: c.crossOnShort,
    lines: [[a, b], c.row.map(back)],
  }
}

const RAD = Math.PI / 180

/**
 * The lines on the sphere, for exterior rings of [lon, lat] degrees: the long line is the
 * geodesic between the farthest pair (found on the convex hull, `hull`, also [lon, lat]), the
 * short line the longest geodesic at right angles to it. Lines come back densified.
 */
export function sphericalDiagonals(
  rings: readonly (readonly [number, number])[][],
  hull: readonly [number, number][],
  nearLon: number,
): Diagonals {
  const [a, b] = farthest(hull.map(toVec), distance)
  const long = distance(a, b)
  // Frame of the long line's great circle: its pole P, longitude 0 at the line's midpoint.
  const P = normalize(cross(a, b))
  const b1 = normalize(add(a, b))
  const frame: Frame = { P, b1, b2: cross(P, b1) }
  // In the frame (degrees) the long line runs along latitude 0, and lines at right angles to it
  // are meridians (constant longitude), whose lengths are latitude spans: swap so they're rows.
  const swapped = rings.map((r) =>
    r.map((p) => {
      const [λ, φ] = toFrame(frame, toVec(p))
      return [φ, λ] as Point
    }),
  )
  const half = long / RAD / 2
  const c = across(swapped, -half, half)
  const densify = ([p, q]: readonly [Point, Point]) =>
    Array.from({ length: 33 }, (_, k): [number, number] => {
      const t = k / 32
      const v = fromFrame(frame, [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t])
      return toLonLat(v, nearLon)
    })
  const [[lo, λ], [hi]] = c.row
  return {
    long,
    short: c.short * RAD,
    crossOnLong: c.crossOnLong,
    crossOnShort: c.crossOnShort,
    lines: [
      densify([
        [-half, 0],
        [half, 0],
      ]),
      densify([
        [λ, lo],
        [λ, hi],
      ]),
    ],
  }
}
