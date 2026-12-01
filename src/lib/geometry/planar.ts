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
