/**
 * Vector helpers for shapes on the unit sphere: points as unit vectors, frames for the gnomonic
 * projection (which draws great circles as straight lines), and measurements of polygons with
 * great-circle sides.
 */
import { geoInterpolate } from 'd3-geo'

export type Vec = [number, number, number]

const RAD = Math.PI / 180

export const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a: Vec, b: Vec): Vec => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
]
/** a + k·b */
export const add = (a: Vec, b: Vec, k = 1): Vec => [
  a[0] + b[0] * k,
  a[1] + b[1] * k,
  a[2] + b[2] * k,
]
export const normalize = (a: Vec): Vec => {
  const l = Math.hypot(...a)
  return [a[0] / l, a[1] / l, a[2] / l]
}

export const toVec = ([lon, lat]: readonly [number, number]): Vec => {
  const λ = lon * RAD
  const φ = lat * RAD
  return [Math.cos(φ) * Math.cos(λ), Math.cos(φ) * Math.sin(λ), Math.sin(φ)]
}

/** Shift `lon` by whole turns to within 180° of `nearLon` (states' longitudes are unwrapped). */
export const nearLongitude = (lon: number, nearLon: number) =>
  lon + Math.round((nearLon - lon) / 360) * 360

/** [lon, lat] degrees, with longitude within 180° of `nearLon`. */
export const toLonLat = (v: Vec, nearLon: number): [number, number] => [
  nearLongitude(Math.atan2(v[1], v[0]) / RAD, nearLon),
  Math.asin(Math.max(-1, Math.min(1, v[2]))) / RAD,
]

/** East and north unit vectors at `c`. */
export function eastNorth(c: Vec): [Vec, Vec] {
  const east = normalize(cross([0, 0, 1], c))
  return [east, cross(c, east)]
}

/** Angle between two unit vectors, radians (a great-circle distance on the unit sphere). */
export const distance = (a: Vec, b: Vec) => Math.atan2(Math.hypot(...cross(a, b)), dot(a, b))

/** Unit tangent at `a` pointing along the great circle toward `b`. */
export const toward = (a: Vec, b: Vec): Vec => normalize(add(b, a, -dot(a, b)))

/** Great-circle midpoint. */
export const midpoint = (a: Vec, b: Vec): Vec => normalize(add(a, b))

/**
 * A gnomonic frame: center `c` and a unit tangent `e` there (the projection's x axis); its y
 * axis is `c × e`. A point p projects to (p·e, p·n) / p·c.
 */
export interface Frame {
  c: Vec
  e: Vec
}
export const yAxis = (f: Frame) => cross(f.c, f.e)

/** The point at gnomonic (u, v) in frame `f`. */
export const fromGnomonic = (f: Frame, u: number, v: number): Vec =>
  normalize(add(add(f.c, f.e, u), yAxis(f), v))

/** Gnomonic coordinates of `points` in frame `f`; every point must be within 90° of `f.c`. */
export function gnomonic(points: readonly Vec[], f: Frame): { u: Float64Array; v: Float64Array } {
  const n = yAxis(f)
  const u = new Float64Array(points.length)
  const v = new Float64Array(points.length)
  points.forEach((p, i) => {
    const d = dot(p, f.c)
    if (d <= 0) throw new Error('Shape is too large for a gnomonic frame')
    u[i] = dot(p, f.e) / d
    v[i] = dot(p, n) / d
  })
  return { u, v }
}

/**
 * Re-center frame `f` on its gnomonic point (du, dv). The x axis is carried along (parallel
 * transport, for rotated boxes), or with `aligned` kept pointing east, or west if it was.
 */
export function moveFrame(f: Frame, du: number, dv: number, aligned: boolean): Frame {
  const c = fromGnomonic(f, du, dv)
  if (!aligned) return { c, e: normalize(add(f.e, c, -dot(f.e, c))) }
  const [east] = eastNorth(c)
  return { c, e: dot(f.e, east) < 0 ? [-east[0], -east[1], -east[2]] : east }
}

/** Frame at `c` with its x axis turned `θ` from `e` toward `c × e`. */
export function turned(c: Vec, e: Vec, θ: number): Frame {
  const n = cross(c, e)
  return { c, e: add(add([0, 0, 0], e, Math.cos(θ)), n, Math.sin(θ)) }
}

/** Interior angles of a convex polygon with great-circle sides, radians, at each corner in order. */
export function cornerAngles(corners: readonly Vec[]): number[] {
  return corners.map((c, i) => {
    const prev = corners[(i + corners.length - 1) % corners.length]!
    const next = corners[(i + 1) % corners.length]!
    const d = dot(toward(c, prev), toward(c, next))
    return Math.acos(Math.max(-1, Math.min(1, d)))
  })
}

/** Area (steradians) of a convex polygon with great-circle sides: its angle excess (Girard). */
export const polygonArea = (corners: readonly Vec[]) =>
  cornerAngles(corners).reduce((s, a) => s + a, 0) - (corners.length - 2) * Math.PI

/** Side lengths (radians) of a polygon, from each corner to the next. */
export const sideLengths = (corners: readonly Vec[]) =>
  corners.map((c, i) => distance(c, corners[(i + 1) % corners.length]!))

/** The polygon as a closed [lon, lat] ring, sides densified along their great circles. */
export function greatCircleRing(
  corners: readonly Vec[],
  nearLon: number,
  steps = 16,
): [number, number][] {
  const ring: [number, number][] = []
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length]!
    const interpolate = geoInterpolate(toLonLat(a, nearLon), toLonLat(b, nearLon))
    for (let k = 0; k < steps; k++) ring.push(interpolate(k / steps) as [number, number])
  })
  ring.push(ring[0]!)
  return ring.map(([lon, lat]) => [nearLongitude(lon, nearLon), lat])
}

/** Whether `p` is inside the convex spherical polygon `ring` (corners in either winding). */
export function insideConvex(ring: readonly Vec[], p: Vec): boolean {
  let sign = 0
  for (let i = 0; i < ring.length; i++) {
    const s = Math.sign(dot(cross(ring[i]!, ring[(i + 1) % ring.length]!), p))
    if (s === 0) continue
    if (sign === 0) sign = s
    else if (s !== sign) return false
  }
  return true
}
