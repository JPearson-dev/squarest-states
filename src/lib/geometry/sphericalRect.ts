/**
 * Bounding "rectangles" on the sphere. A four-sided shape with great-circle sides can't have four
 * right angles on a sphere (its angles add up to 360° plus its area in steradians, in degrees), so
 * the closest thing is a quadrilateral with four equal angles, each a little over 90°. Like a flat
 * rectangle it has equal opposite sides, equal diagonals and two mirror axes: the great circles
 * through its center that cross the midpoints of opposite sides.
 *
 * Found with the gnomonic projection, which maps great circles to straight lines. Centered on the
 * shape's center, a spherical rectangle is exactly a rectangle centered on the origin (symmetry
 * across each axis carries over), so for a given orientation the smallest one is the projected
 * bounding box once it's centered: re-center on the box's midpoint until it is. Its true area on
 * the sphere is then minimized over orientations.
 */
import { geoInterpolate } from 'd3-geo'
import { convexHull } from './bbox'
import type { Point } from './planar'

type Vec = [number, number, number]

const RAD = Math.PI / 180
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
const add = (a: Vec, b: Vec, k: number): Vec => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k]
const normalize = (a: Vec): Vec => {
  const l = Math.hypot(...a)
  return [a[0] / l, a[1] / l, a[2] / l]
}
const toVec = ([lon, lat]: readonly [number, number]): Vec => {
  const λ = lon * RAD
  const φ = lat * RAD
  return [Math.cos(φ) * Math.cos(λ), Math.cos(φ) * Math.sin(λ), Math.sin(φ)]
}
/** [lon, lat] degrees, with longitude within 180° of `nearLon` (states' longitudes are unwrapped). */
const toLonLat = (v: Vec, nearLon: number): [number, number] => {
  let lon = Math.atan2(v[1], v[0]) / RAD
  lon += Math.round((nearLon - lon) / 360) * 360
  return [lon, Math.asin(Math.max(-1, Math.min(1, v[2]))) / RAD]
}
/** East and north unit vectors at `c`. */
function eastNorth(c: Vec): [Vec, Vec] {
  const east = normalize(cross([0, 0, 1], c))
  return [east, cross(c, east)]
}

/**
 * Area in steradians of the spherical rectangle whose gnomonic half-sides are `u` and `v`: the
 * solid angle of a rectangular pyramid.
 */
export const rectArea = (u: number, v: number) =>
  4 * Math.asin((u * v) / Math.sqrt((1 + u * u) * (1 + v * v)))
/** Angular length of the side at gnomonic distance `u` from the center, spanning ±`v`. */
const sideLength = (u: number, v: number) =>
  Math.acos((1 + u * u - v * v) / (1 + u * u + v * v))

/** A frame on the sphere: center `c` and the unit tangent `e` along the width axis. */
interface Fit {
  c: Vec
  e: Vec
  /** Gnomonic half-extents along the width and height axes. */
  u: number
  v: number
}

/** The tightest rectangle (or square) centered on its own midpoint, starting from `c`, `e`. */
function fit(points: readonly Vec[], c: Vec, e: Vec, square: boolean): Fit {
  for (let i = 0; ; i++) {
    const n = cross(c, e)
    let minU = Infinity
    let maxU = -Infinity
    let minV = Infinity
    let maxV = -Infinity
    for (const p of points) {
      const d = dot(p, c)
      if (d <= 0) throw new Error('Shape is too large for a spherical bounding box')
      const u = dot(p, e) / d
      const v = dot(p, n) / d
      if (u < minU) minU = u
      if (u > maxU) maxU = u
      if (v < minV) minV = v
      if (v > maxV) maxV = v
    }
    const midU = (minU + maxU) / 2
    const midV = (minV + maxV) / 2
    let u = (maxU - minU) / 2
    let v = (maxV - minV) / 2
    if ((Math.abs(midU) < 1e-12 && Math.abs(midV) < 1e-12) || i === 100) {
      if (square) u = v = Math.max(u, v)
      return { c, e, u, v }
    }
    // Move the center to the box's midpoint and carry the width axis along with it.
    const next = normalize(add(add(c, e, midU), n, midV))
    e = normalize(add(e, next, -dot(e, next)))
    c = next
  }
}

export interface SphericalRect {
  /** [lon, lat] of the center. */
  center: [number, number]
  /**
   * Direction of the width axis at the center, radians from east turning toward south, in
   * (−π/4, π/4]: width is the side closer to east–west.
   */
  angle: number
  /** Lengths of the middle lines (the mirror axes, between midpoints of opposite sides), radians. */
  width: number
  height: number
  /** Side lengths, radians: the two sides running along the width axis, and along the height. */
  widthSide: number
  heightSide: number
  /** Steradians. */
  area: number
  /** Each of the four equal angles, radians (π/2 + area/4). */
  cornerAngle: number
  /**
   * The outline as a closed [lon, lat] ring, sides densified so it draws as great-circle arcs in
   * any projection. Starts at the corner at −width, −height, along the width side first.
   */
  ring: [number, number][]
}

/** Orientations tried before refining; the box repeats every 90°. */
const ANGLE_STEPS = 360

/**
 * The smallest-area spherical rectangle (or square) containing `points`, at any orientation.
 * `start` is a point near the middle of the shape, e.g. its centroid; the shape must lie well
 * within the hemisphere around it.
 */
export function minSphericalRect(
  points: readonly (readonly [number, number])[],
  start: [number, number],
  square = false,
): SphericalRect {
  const c0 = toVec(start)
  const [east0, north0] = eastNorth(c0)
  // Only the convex hull can touch the sides, and gnomonic projections from different centers
  // differ by a projective map, which keeps the hull's vertices the same.
  const projected = new Map<Point, Vec>()
  for (const p of points) {
    const v = toVec(p)
    const d = dot(v, c0)
    projected.set([dot(v, east0) / d, dot(v, north0) / d], v)
  }
  const hull = convexHull([...projected.keys()]).map((p) => projected.get(p)!)

  const at = (θ: number) =>
    fit(hull, c0, add(add([0, 0, 0], east0, Math.cos(θ)), north0, Math.sin(θ)), square)
  const area = (f: Fit) => rectArea(f.u, f.v)

  const step = Math.PI / 2 / ANGLE_STEPS
  let bestθ = 0
  let best = at(0)
  for (let i = 1; i < ANGLE_STEPS; i++) {
    const f = at(i * step)
    if (area(f) < area(best)) [best, bestθ] = [f, i * step]
  }
  // Golden-section search around the best step.
  const g = (Math.sqrt(5) - 1) / 2
  let lo = bestθ - step
  let hi = bestθ + step
  for (let k = 0; k < 40; k++) {
    const a = hi - g * (hi - lo)
    const b = lo + g * (hi - lo)
    if (area(at(a)) < area(at(b))) hi = b
    else lo = a
  }
  const refined = at((lo + hi) / 2)
  if (area(refined) < area(best)) best = refined

  return describe(best, start[0])
}

function describe(f: Fit, nearLon: number): SphericalRect {
  let { e, u, v } = f
  const { c } = f
  // Report the width axis as the one within 45° of east, as flat boxes do, measuring the angle
  // toward south as they do (their y axis points south). Turning the frame by 90° swaps width
  // and height.
  const [east, north] = eastNorth(c)
  const angleOf = (a: Vec) => Math.atan2(-dot(a, north), dot(a, east))
  let angle = angleOf(e)
  for (let k = 0; k < 3 && !(angle > -Math.PI / 4 && angle <= Math.PI / 4); k++) {
    e = cross(c, e)
    ;[u, v] = [v, u]
    angle = angleOf(e)
  }
  const n = cross(c, e)
  const corner = (su: number, sv: number) => normalize(add(add(c, e, su * u), n, sv * v))
  const corners = [corner(-1, -1), corner(1, -1), corner(1, 1), corner(-1, 1)]
  const ring: [number, number][] = []
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % 4]!
    const interpolate = geoInterpolate(toLonLat(a, nearLon), toLonLat(b, nearLon))
    for (let k = 0; k < 16; k++) ring.push(interpolate(k / 16) as [number, number])
  })
  ring.push(ring[0]!)
  const area = rectArea(u, v)
  return {
    center: toLonLat(c, nearLon),
    angle,
    width: 2 * Math.atan(u),
    height: 2 * Math.atan(v),
    widthSide: sideLength(v, u),
    heightSide: sideLength(u, v),
    area,
    cornerAngle: Math.PI / 2 + area / 4,
    ring: ring.map(([lon, lat]) => [lon + Math.round((nearLon - lon) / 360) * 360, lat]),
  }
}
