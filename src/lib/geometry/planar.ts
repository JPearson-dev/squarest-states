/** Measurements on projected (flat) shapes. Units are whatever the projection produced. */

export type Point = readonly [x: number, y: number]
/** Polygons → rings → points. The first ring of each polygon is the exterior; the rest are holes. */
export type PlanarShape = Point[][][]

function ringSignedArea(ring: readonly Point[]): number {
  let s = 0
  for (let i = 0; i < ring.length - 1; i++) {
    const [x0, y0] = ring[i]!
    const [x1, y1] = ring[i + 1]!
    s += x0 * y1 - x1 * y0
  }
  return s / 2
}

function ringLength(ring: readonly Point[]): number {
  let s = 0
  for (let i = 0; i < ring.length - 1; i++) {
    const [x0, y0] = ring[i]!
    const [x1, y1] = ring[i + 1]!
    s += Math.hypot(x1 - x0, y1 - y0)
  }
  return s
}

/** True when a box's sides aren't along the map axes (a rotated box). `corners` in ring order. */
export function isRotated(corners: readonly (readonly [number, number])[]): boolean {
  const [a, b] = corners as [Point, Point]
  const dx = Math.abs(b[0] - a[0])
  const dy = Math.abs(b[1] - a[1])
  return Math.min(dx, dy) > 1e-9 * Math.max(dx, dy)
}

/** Exterior areas minus hole areas. Independent of ring orientation (projections may flip it). */
export function planarArea(shape: PlanarShape): number {
  let a = 0
  for (const poly of shape)
    poly.forEach((ring, i) => (a += (i === 0 ? 1 : -1) * Math.abs(ringSignedArea(ring))))
  return a
}

/** Total boundary length: every part's exterior plus any holes (a hole's edge is still border). */
export function planarPerimeter(shape: PlanarShape): number {
  let s = 0
  for (const poly of shape) for (const ring of poly) s += ringLength(ring)
  return s
}

/** All vertices of the shape's exterior rings (holes can't affect hulls or bounding boxes). */
export function exteriorPoints(shape: PlanarShape): Point[] {
  return shape.flatMap((poly) => poly[0] ?? [])
}

/**
 * Indices of the points of a polyline kept by Ramer–Douglas–Peucker simplification: every
 * dropped point is within `tolerance` of the simplified line. The ends are always kept.
 */
export function simplifyIndices(points: readonly Point[], tolerance: number): number[] {
  const n = points.length
  if (n <= 2) return [...points.keys()]
  const keep = new Uint8Array(n)
  keep[0] = keep[n - 1] = 1
  const stack: [number, number][] = [[0, n - 1]]
  while (stack.length) {
    const [i, j] = stack.pop()!
    const [ax, ay] = points[i]!
    const [bx, by] = points[j]!
    const dx = bx - ax
    const dy = by - ay
    const len = Math.hypot(dx, dy)
    let worst = -1
    let worstD = tolerance
    for (let k = i + 1; k < j; k++) {
      const [px, py] = points[k]!
      const d =
        len === 0 ? Math.hypot(px - ax, py - ay) : Math.abs(dx * (py - ay) - dy * (px - ax)) / len
      if (d > worstD) [worst, worstD] = [k, d]
    }
    if (worst >= 0) {
      keep[worst] = 1
      stack.push([i, worst], [worst, j])
    }
  }
  return [...keep.keys()].filter((k) => keep[k])
}
