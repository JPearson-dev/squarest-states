/**
 * Bounding boxes of flat shapes, axis-aligned or rotated, rectangular or square.
 *
 * Rotated boxes are found from the convex hull. As the box rotates, the hull points touching each
 * side only change at "critical angles" (where a box side lines up with a hull edge). Between two
 * critical angles, width and height are each a sinusoid of the angle, so:
 * - the minimum-area rectangle has a side along a hull edge (Freeman & Shapira 1975), and
 * - the smallest square is either at a critical angle or where width = height.
 */
import type { Point } from './planar'

export interface Box {
  /** Side lengths along the box's own axes. */
  width: number
  height: number
  /**
   * Rotation of the box's width axis from the x axis, radians. For rotated boxes it's in
   * (−π/4, π/4], so width is the side closer to east–west (see `eastWestFirst`).
   */
  angle: number
  /** Corners in order, for drawing. */
  corners: [Point, Point, Point, Point]
}

const cross = (o: Point, a: Point, b: Point) =>
  (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

/** Convex hull, counter-clockwise (in y-up terms), without repeating the first point. Andrew's monotone chain. */
export function convexHull(points: readonly Point[]): Point[] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (pts.length < 3) return pts
  const lower: Point[] = []
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0)
      lower.pop()
    lower.push(p)
  }
  const upper: Point[] = []
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i]!
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0)
      upper.pop()
    upper.push(p)
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1))
}

/** The tightest box at a given rotation. */
export function boxAtAngle(points: readonly Point[], angle: number): Box {
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  let minU = Infinity
  let maxU = -Infinity
  let minV = Infinity
  let maxV = -Infinity
  for (const [x, y] of points) {
    const u = x * c + y * s
    const v = -x * s + y * c
    if (u < minU) minU = u
    if (u > maxU) maxU = u
    if (v < minV) minV = v
    if (v > maxV) maxV = v
  }
  const back = (u: number, v: number): Point => [u * c - v * s, u * s + v * c]
  return {
    width: maxU - minU,
    height: maxV - minV,
    angle,
    corners: [back(minU, minV), back(maxU, minV), back(maxU, maxV), back(minU, maxV)],
  }
}

/** Grow a box's shorter side (about its center) to make it square. */
export function squareOf(box: Box): Box {
  const side = Math.max(box.width, box.height)
  const c = Math.cos(box.angle)
  const s = Math.sin(box.angle)
  const [p0, , p2] = box.corners
  const cx = (p0[0] + p2[0]) / 2
  const cy = (p0[1] + p2[1]) / 2
  const h = side / 2
  const at = (u: number, v: number): Point => [cx + u * c - v * s, cy + u * s + v * c]
  return {
    width: side,
    height: side,
    angle: box.angle,
    corners: [at(-h, -h), at(h, -h), at(h, h), at(-h, h)],
  }
}

export function axisAlignedBox(points: readonly Point[]): Box {
  return boxAtAngle(points, 0)
}

/** Hull edge directions folded into [0, π/2), sorted and de-duplicated. */
function criticalAngles(hull: readonly Point[]): number[] {
  const half = Math.PI / 2
  const angles = hull.map((p, i) => {
    const q = hull[(i + 1) % hull.length]!
    const a = Math.atan2(q[1] - p[1], q[0] - p[0])
    return ((a % half) + half) % half
  })
  angles.sort((a, b) => a - b)
  return angles.filter((a, i) => i === 0 || a - angles[i - 1]! > 1e-12)
}

/**
 * The angle in (−π/4, π/4] giving the same box as `angle` (which repeats every π/2), so that its
 * width is the side closer to the x axis (east–west on a map).
 */
const eastWestFirst = (angle: number) => {
  const half = Math.PI / 2
  const a = ((angle % half) + half) % half
  return a > Math.PI / 4 ? a - half : a
}

/** Smallest-area rectangle at any rotation. Per the README, smallest area, not squarest. */
export function minAreaRect(points: readonly Point[]): Box {
  const hull = convexHull(points)
  let best = boxAtAngle(hull, 0)
  for (const a of criticalAngles(hull)) {
    const b = boxAtAngle(hull, a)
    if (b.width * b.height < best.width * best.height) best = b
  }
  return boxAtAngle(hull, eastWestFirst(best.angle))
}

/** Smallest square at any rotation. */
export function minSquare(points: readonly Point[]): Box {
  const hull = convexHull(points)
  const angles = criticalAngles(hull)
  if (angles.length === 0) return squareOf(boxAtAngle(hull, 0))
  const side = (b: Box) => Math.max(b.width, b.height)
  const diff = (a: number) => {
    const b = boxAtAngle(hull, a)
    return b.width - b.height
  }

  let best = boxAtAngle(hull, angles[0]!)
  const consider = (a: number) => {
    const b = boxAtAngle(hull, a)
    if (side(b) < side(best)) best = b
  }

  // Interval endpoints, wrapping around from the last angle back to the first + π/2.
  const ends = [...angles, angles[0]! + Math.PI / 2]
  for (let i = 0; i < ends.length - 1; i++) {
    let lo = ends[i]!
    let hi = ends[i + 1]!
    consider(lo)
    // width − height is a sinusoid within the interval; bisect if it changes sign.
    let dLo = diff(lo)
    if (dLo * diff(hi) < 0) {
      for (let k = 0; k < 60 && hi - lo > 1e-12; k++) {
        const mid = (lo + hi) / 2
        const dMid = diff(mid)
        if (dLo * dMid <= 0) hi = mid
        else [lo, dLo] = [mid, dMid]
      }
      consider((lo + hi) / 2)
    }
  }
  return squareOf(boxAtAngle(hull, eastWestFirst(best.angle)))
}
