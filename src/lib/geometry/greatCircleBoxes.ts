/**
 * Bounding quadrilaterals on the sphere with great-circle sides (the shortest paths on the globe).
 * A great-circle quadrilateral can't have four right angles (its angles add up to 360° plus its
 * area in steradians, as degrees), so "rectangle" splits into shapes that each keep part of what
 * makes a flat rectangle:
 *
 * - rectangle: four equal angles; two mirror axes, equal opposite sides.
 * - parallelogram: point symmetry through its center; opposite sides and angles equal.
 * - trapezoid (isosceles): one mirror axis; two bases crossing it at right angles, equal legs,
 *   equal angles at each base.
 * - saccheri: a trapezoid with right angles at one base (the Saccheri quadrilateral).
 *
 * All are found with the gnomonic projection, which draws great circles as straight lines, and
 * keeps symmetries about its center: a reflection across a great circle through the center is a
 * reflection across a line through the origin, and point symmetry about the center is point
 * symmetry about the origin. So in the gnomonic projection centered on its symmetry point, each
 * shape is the flat shape of the same name: a rectangle centered on the origin, a Saccheri
 * quadrilateral [−u, u] × [0, h] (legs perpendicular to the base pass through the base's pole, far
 * off along y), a parallelogram centered on the origin, and an isosceles trapezoid symmetric about
 * the y axis (from any center on that axis). Fitting one re-centers the projection on the shape's
 * symmetry point until it's there; the true area on the sphere is then minimized over the free
 * parameters (orientation, and for the parallelogram and trapezoid, one more).
 *
 * Only the convex hull can touch great-circle sides, and gnomonic projections from different
 * centers differ by a projective map, which keeps the same hull vertices.
 */
import { convexHull } from './bbox'
import { gridGolden, gridNelderMead } from './optimize'
import type { Point } from './planar'
import {
  add,
  cross,
  cornerAngles,
  distance,
  dot,
  eastNorth,
  fromGnomonic,
  gnomonic,
  greatCircleRing,
  midpoint,
  moveFrame,
  normalize,
  sideLengths,
  toLonLat,
  toVec,
  turned,
  type Frame,
  type Vec,
} from './sphere'

export type GreatCircleSides = 'rectangle' | 'parallelogram' | 'trapezoid' | 'saccheri'

export interface GreatCircleBox {
  sides: GreatCircleSides
  /**
   * Corners in order, as [lon, lat]. Side 0 (corner 0 to 1) and side 2 are a trapezoid's bases,
   * side 0 the one at the Saccheri quadrilateral's right angles; sides 1 and 3 are its legs.
   */
  corners: [number, number][]
  /** Interior angle at each corner, radians. */
  angles: number[]
  /** Length of each side (corner i to i + 1), radians. */
  lengths: number[]
  /**
   * Width and height, radians: the bimedians, the great-circle arcs joining the midpoints of
   * opposite sides (a rectangle's mirror axes). Width is the one closer to east–west.
   */
  width: number
  height: number
  /** Whether the width bimedian runs alongside sides 0 and 2 (else alongside 1 and 3). */
  widthAlongFirst: boolean
  /** Steradians. */
  area: number
  /** Radians. */
  perimeter: number
  /** [lon, lat] where the bimedians cross. */
  center: [number, number]
  /** Closed [lon, lat] ring, densified along the sides. */
  ring: [number, number][]
}

/** Iterations to re-center a fit; it converges in a handful for state-sized shapes. */
const MAX_ITERATIONS = 100
const CONVERGED = 1e-13

type Corners = [Vec, Vec, Vec, Vec]

/**
 * Ranges of the hull's gnomonic coordinates in frame `f` along two directions (unit vectors in
 * the projection's x, y). The searches call this many thousands of times, so it doesn't allocate.
 */
function ranges(
  hull: readonly Vec[],
  f: Frame,
  d1x: number,
  d1y: number,
  d2x: number,
  d2y: number,
) {
  const [cx, cy, cz] = f.c
  const [ex, ey, ez] = f.e
  const nx = cy * ez - cz * ey
  const ny = cz * ex - cx * ez
  const nz = cx * ey - cy * ex
  let min1 = Infinity
  let max1 = -Infinity
  let min2 = Infinity
  let max2 = -Infinity
  for (const [px, py, pz] of hull) {
    const d = px * cx + py * cy + pz * cz
    if (d <= 0) throw new Error('Shape is too large for a gnomonic frame')
    const u = (px * ex + py * ey + pz * ez) / d
    const v = (px * nx + py * ny + pz * nz) / d
    const a = u * d1x + v * d1y
    const b = u * d2x + v * d2y
    if (a < min1) min1 = a
    if (a > max1) max1 = a
    if (b < min2) min2 = b
    if (b > max2) max2 = b
  }
  return { min1, max1, min2, max2, mid1: (min1 + max1) / 2, mid2: (min2 + max2) / 2 }
}

/** Rectangle centered on `f`'s center, re-centered until it's on the rectangle's own center. */
function fitRectangle(hull: readonly Vec[], f: Frame, square: boolean, aligned: boolean): Corners {
  for (let i = 0; ; i++) {
    const r = ranges(hull, f, 1, 0, 0, 1)
    if ((Math.abs(r.mid1) < CONVERGED && Math.abs(r.mid2) < CONVERGED) || i === MAX_ITERATIONS) {
      let [hu, hv] = [(r.max1 - r.min1) / 2, (r.max2 - r.min2) / 2]
      if (square) hu = hv = Math.max(hu, hv)
      return [
        fromGnomonic(f, r.mid1 - hu, r.mid2 - hv),
        fromGnomonic(f, r.mid1 + hu, r.mid2 - hv),
        fromGnomonic(f, r.mid1 + hu, r.mid2 + hv),
        fromGnomonic(f, r.mid1 - hu, r.mid2 + hv),
      ]
    }
    f = moveFrame(f, r.mid1, r.mid2, aligned)
  }
}

/**
 * Saccheri quadrilateral symmetric about `f`'s y axis (a great circle), with its base below and
 * the top toward +y. The frame slides along that axis until it sits on the base, which doesn't
 * turn it; there the legs, perpendicular to the base, are the lines u = ±max |u|. (Re-centering
 * sideways as well, as the rectangle does, can settle on a slightly wrong orientation.)
 */
function fitSaccheri(hull: readonly Vec[], f: Frame): Corners {
  for (let i = 0; ; i++) {
    const r = ranges(hull, f, 1, 0, 0, 1)
    if (Math.abs(r.min2) < CONVERGED || i === MAX_ITERATIONS) {
      const u = Math.max(-r.min1, r.max1)
      return [
        fromGnomonic(f, -u, r.min2),
        fromGnomonic(f, u, r.min2),
        fromGnomonic(f, u, r.max2),
        fromGnomonic(f, -u, r.max2),
      ]
    }
    f = moveFrame(f, 0, r.min2, false)
  }
}

/** Parallelogram whose sides have normals at angles φ1, φ2 from `f`'s x axis, centered on it. */
function fitParallelogram(
  hull: readonly Vec[],
  f: Frame,
  φ1: number,
  φ2: number,
  aligned: boolean,
): Corners | undefined {
  const [c1, s1, c2, s2] = [Math.cos(φ1), Math.sin(φ1), Math.cos(φ2), Math.sin(φ2)]
  const det = c1 * s2 - s1 * c2
  if (Math.abs(det) < 0.02) return undefined
  /** The point q with d1·q = a and d2·q = b. */
  const solve = (a: number, b: number): [number, number] => [
    (a * s2 - b * s1) / det,
    (c1 * b - c2 * a) / det,
  ]
  for (let i = 0; ; i++) {
    const r = ranges(hull, f, c1, s1, c2, s2)
    if ((Math.abs(r.mid1) < CONVERGED && Math.abs(r.mid2) < CONVERGED) || i === MAX_ITERATIONS) {
      const at = (a: number, b: number) => fromGnomonic(f, ...solve(a, b))
      return [at(r.min1, r.min2), at(r.max1, r.min2), at(r.max1, r.max2), at(r.min1, r.max2)]
    }
    f = moveFrame(f, ...solve(r.mid1, r.mid2), aligned)
  }
}

/**
 * Smallest isosceles trapezoid symmetric about `f`'s y axis (the mirror axis), with bases
 * perpendicular to it. Each leg is u = ±(a + b·v); the tightest ones lie along an edge of the
 * upper hull of the points (v, |u|), so those edges are the candidates.
 */
function fitTrapezoid(hull: readonly Vec[], f: Frame): Corners {
  const { u, v } = gnomonic(hull, f)
  const pts: Point[] = [...u].map((x, i) => [v[i]!, Math.abs(x)] as Point)
  pts.sort((a, b) => a[0] - b[0] || b[1] - a[1])
  const upper: Point[] = []
  for (const p of pts) {
    while (upper.length >= 2) {
      const [o, a] = [upper[upper.length - 2]!, upper[upper.length - 1]!]
      if ((a[0] - o[0]) * (p[1] - o[1]) - (a[1] - o[1]) * (p[0] - o[0]) < 0) break
      upper.pop()
    }
    upper.push(p)
  }
  const v0 = pts[0]![0]
  const v1 = pts[pts.length - 1]![0]
  const legs: { a: number; b: number }[] = []
  for (let i = 1; i < upper.length; i++) {
    const [p, q] = [upper[i - 1]!, upper[i]!]
    if (q[0] - p[0] < 1e-15) continue
    const b = (q[1] - p[1]) / (q[0] - p[0])
    legs.push({ a: p[1] - b * p[0], b })
  }
  if (legs.length === 0) legs.push({ a: Math.max(...pts.map((p) => p[1])), b: 0 })
  // On the flat projection the trapezoid's area is linear in the leg, smallest for the hull edge
  // over the middle height; the true area is smallest at or next to that edge.
  const vm = (v0 + v1) / 2
  const flat = legs.reduce(
    (best, l, i) => (l.a + l.b * vm < legs[best]!.a + legs[best]!.b * vm ? i : best),
    0,
  )
  let best: { corners: Corners; area: number } | undefined
  for (const { a, b } of legs.slice(Math.max(0, flat - 2), flat + 3)) {
    // A base of zero width (a point exactly on the axis at the end, and the leg through it) would
    // give two identical corners and no angle between them; a tiny base keeps the corners apart.
    const w0 = Math.max(1e-12, a + b * v0)
    const w1 = Math.max(1e-12, a + b * v1)
    const corners: Corners = [
      fromGnomonic(f, -w0, v0),
      fromGnomonic(f, w0, v0),
      fromGnomonic(f, w1, v1),
      fromGnomonic(f, -w1, v1),
    ]
    const area = areaOf(corners)
    if (!best || area < best.area) best = { corners, area }
  }
  return best!.corners
}

const areaOf = (c: readonly Vec[]) => cornerAngles(c).reduce((s, a) => s + a, 0) - 2 * Math.PI

/** `fit` with errors (a frame too far from the shape) and degenerate shapes counted as no box. */
const areaOrInfinity = (fit: () => Corners | undefined) => {
  try {
    const c = fit()
    return c ? areaOf(c) : Infinity
  } catch {
    return Infinity
  }
}

const smallest = (...candidates: (Corners | undefined)[]) =>
  candidates
    .filter((c): c is Corners => c !== undefined)
    .reduce((a, b) => (areaOf(b) < areaOf(a) ? b : a))

export interface BoxOptions {
  sides: GreatCircleSides
  /** Any orientation, rather than aligned with the meridian through the box's center. */
  rotated: boolean
  /** Rectangles only: equal width and height. */
  square?: boolean
}

/**
 * The smallest-area box of the given kind containing `points` ([lon, lat] degrees). `start` is a
 * point near the middle of the shape, e.g. its centroid; the shape must lie well within the
 * hemisphere around it.
 *
 * Aligned boxes are symmetric about a meridian where they have a mirror axis (rectangle,
 * trapezoid, Saccheri, whose base may face north or south), and a parallelogram has one pair of
 * sides crossing the meridian through its center at right angles.
 */
export function greatCircleBox(
  points: readonly (readonly [number, number])[],
  start: [number, number],
  { sides, rotated, square = false }: BoxOptions,
): GreatCircleBox {
  const c0 = toVec(start)
  const [east0, north0] = eastNorth(c0)
  const hull = hullOf(points, c0, east0, north0)
  const aligned: Frame = { c: c0, e: east0 }
  const at = (θ: number) => turned(c0, east0, θ)

  const rectangle = (): Corners => {
    if (!rotated) return fitRectangle(hull, aligned, square, true)
    const θ = gridGolden(
      (t) => areaOf(fitRectangle(hull, at(t), square, false)),
      0,
      Math.PI / 2,
      360,
    ).x
    return fitRectangle(hull, at(θ), square, false)
  }
  // Frames whose y axis is a candidate line of symmetry. Rotated: the great circle through
  // c0 + s·e(θ), along the y axis there. Aligned: the meridian at longitude λ (x axis east, or
  // west to put a Saccheri base on the north side).
  const axisFrame = (θ: number, s: number): Frame => {
    const f = at(θ)
    const c = normalize(add(c0, f.e, s))
    return { c, e: normalize(add(f.e, c, -dot(f.e, c))) }
  }
  const meridianFrame = (λ: number, west = false): Frame => {
    const c = toVec([λ, start[1]])
    const [east] = eastNorth(c)
    return { c, e: west ? [-east[0], -east[1], -east[2]] : east }
  }
  const reach = Math.max(...hull.map((p) => Math.tan(distance(p, c0))))
  const lons = hull.map((p) => toLonLat(p, start[0])[0])
  const lonRange: [number, number] = [Math.min(...lons), Math.max(...lons)]
  /** The best box over lines of symmetry, for a fit that takes such a frame. */
  const overAxes = (fit: (f: Frame) => Corners, fullTurn: boolean, flips: boolean[]): Corners => {
    if (rotated) {
      const best = gridNelderMead(
        (θ, s) => areaOrInfinity(() => fit(axisFrame(θ, s))),
        [0, fullTurn ? 2 * Math.PI : Math.PI],
        [-reach, reach],
        fullTurn ? 48 : 24,
        15,
        10,
      ).x
      return fit(axisFrame(...best))
    }
    return smallest(
      ...flips.map((west) => {
        const λ = gridGolden(
          (x) => areaOrInfinity(() => fit(meridianFrame(x, west))),
          lonRange[0],
          lonRange[1],
          60,
        ).x
        return fit(meridianFrame(λ, west))
      }),
    )
  }
  // A Saccheri base can face either way along its axis; a trapezoid's legs handle both.
  const saccheri = () => overAxes((f) => fitSaccheri(hull, f), true, [false, true])

  let corners: Corners
  switch (sides) {
    case 'rectangle':
      corners = rectangle()
      break
    case 'saccheri':
      corners = saccheri()
      break
    case 'parallelogram': {
      // Normals at φ1 and φ1 + δ; aligned boxes fix φ1 = 90° (sides crossing the meridian).
      const fit = (φ1: number, δ: number) =>
        fitParallelogram(hull, rotated ? at(0) : aligned, φ1, φ1 + δ, !rotated)
      const best = rotated
        ? gridNelderMead(
            (φ1, δ) => areaOrInfinity(() => fit(φ1, δ)),
            [0, Math.PI],
            [0.05, Math.PI - 0.05],
            18,
            17,
            5,
          ).x
        : ([
            Math.PI / 2,
            gridGolden((δ) => areaOrInfinity(() => fit(Math.PI / 2, δ)), 0.05, Math.PI - 0.05, 72)
              .x,
          ] as const)
      // A rectangle is a parallelogram, so never do worse than one.
      corners = smallest(fit(best[0], best[1]), rectangle())
      break
    }
    case 'trapezoid': {
      const best = overAxes((f) => fitTrapezoid(hull, f), false, [false])
      // Rectangles and Saccheri quadrilaterals are isosceles trapezoids too.
      corners = smallest(best, rectangle(), saccheri())
      break
    }
  }
  return describe(corners, sides, start[0])
}

/**
 * The vertices of the points' convex hull on the sphere, as [lon, lat], in order: all that a box
 * with great-circle sides can touch, so callers can pass these instead of every point.
 */
export function sphericalHull(
  points: readonly (readonly [number, number])[],
  start: [number, number],
): [number, number][] {
  const c0 = toVec(start)
  const [east0, north0] = eastNorth(c0)
  return hullOf(points, c0, east0, north0).map((v) => toLonLat(v, start[0]))
}

/** Convex hull of the points as unit vectors, in order, via the gnomonic projection at c0. */
function hullOf(
  points: readonly (readonly [number, number])[],
  c0: Vec,
  east0: Vec,
  north0: Vec,
): Vec[] {
  const projected = new Map<Point, Vec>()
  for (const p of points) {
    const v = toVec(p)
    const d = dot(v, c0)
    if (d <= 0) throw new Error('Shape is too large for a spherical bounding box')
    projected.set([dot(v, east0) / d, dot(v, north0) / d], v)
  }
  return convexHull([...projected.keys()]).map((p) => projected.get(p)!)
}

function describe(corners: Corners, sides: GreatCircleSides, nearLon: number): GreatCircleBox {
  const angles = cornerAngles(corners)
  const lengths = sideLengths(corners)
  const m = corners.map((c, i) => midpoint(c, corners[(i + 1) % 4]!))
  // Where the bimedians cross: their great circles meet at two opposite points, so take the one
  // on the box's side (near the corners' mean, which is the crossing only for symmetric boxes).
  const mean = normalize(corners.reduce((s, c) => add(s, c), [0, 0, 0] as Vec))
  const crossing = normalize(cross(cross(m[3]!, m[1]!), cross(m[0]!, m[2]!)))
  const center = dot(crossing, mean) < 0 ? add([0, 0, 0], crossing, -1) : crossing
  // Bimedian A joins the midpoints of sides 3 and 1, so it runs alongside sides 0 and 2.
  const a = distance(m[3]!, m[1]!)
  const b = distance(m[0]!, m[2]!)
  const along = normalize(add(add(m[1]!, m[3]!, -1), center, -dot(add(m[1]!, m[3]!, -1), center)))
  const [east] = eastNorth(center)
  const widthAlongFirst = Math.abs(dot(along, east)) >= Math.SQRT1_2
  return {
    sides,
    corners: corners.map((c) => toLonLat(c, nearLon)),
    angles,
    lengths,
    width: widthAlongFirst ? a : b,
    height: widthAlongFirst ? b : a,
    widthAlongFirst,
    area: angles.reduce((s, x) => s + x, 0) - 2 * Math.PI,
    perimeter: lengths.reduce((s, x) => s + x, 0),
    center: toLonLat(center, nearLon),
    ring: greatCircleRing(corners, nearLon),
  }
}
