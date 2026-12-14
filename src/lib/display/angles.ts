/** Corner angle labels and marks. */
import type { GeoProjection } from 'd3-geo'
import { type Point } from '../geometry'
import { dot, toVec, toward, type Vec } from '../geometry/sphere'
import { invert, overlaps, project, type Bounds, type CorneredBox, type Round } from './shared'

export interface AngleLabels {
  /**
   * One label per corner, inside the box, centered on x/y. `text` is the angle on the globe, to
   * a tenth of a degree (or a hundredth, when that's all that separates it from 90°); `precise`
   * gives three decimals. `merged` marks a lat/long box's corner at its own pole, where two
   * right-angle corners are one point (see `boxCorners`).
   */
  labels: { x: number; y: number; text: string; precise: string; merged: boolean }[]
  /**
   * Path data marking each angle: an arc across it, with ticks shared by equal angles, or a
   * right-angle mark (two strokes along the sides, a square where the map keeps the angle).
   */
  marks: string
  /** Label size in viewBox units. */
  fontSize: number
}

/**
 * "92.3°"; a hundredth of a degree within 0.1° of 90° (unless it rounds to 90.00°), so near-right
 * angles all show the same precision.
 */
export function formatAngle(deg: number): string {
  const off = Math.abs(deg - 90)
  return (off < 0.1 && off >= 0.005 ? deg.toFixed(2) : deg.toFixed(1)) + '°'
}

/**
 * A box's corners in drawing coordinates with each one's angle on the globe and two points its
 * sides head toward. A flat projection's box has right angles on the map; on the globe each is
 * the angle between the directions its two sides leave the corner in, mapped back through the
 * projection (90° only where the projection keeps angles there). 3D boxes carry their own angles
 * (lat/long boxes' are all right angles). A lat/long box reaching its own pole has no top side:
 * its two top corners are the pole, merged here into one corner whose angle is the box's
 * longitude span, so it's drawn as the wedge it is.
 */
function boxCorners(
  box: CorneredBox,
  proj: GeoProjection,
  size: number,
): { at: Point; angle: number; toward: [Point, Point]; merged?: boolean }[] {
  const same = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1]) < size * 1e-6
  if (box.kind !== 'planar') {
    // Sides can curve (strongly, for a lat/long box around a nearby pole), so each corner's sides
    // leave it toward the nearest distinct points of the densified ring, not toward the next
    // corners.
    const ring = project(proj, box.ring.slice(0, -1))
    const all = project(proj, box.corners).map((at, i) => ({
      at,
      i,
      angle: box.kind === 'spherical' ? box.angles[i]! : 90,
    }))
    const corners = all.filter((c, k) => !same(c.at, all[(k + 1) % all.length]!.at))
    const globe = box.corners.map(toVec)
    return corners.map(({ at, i, angle }, k) => {
      let at0 = 0
      ring.forEach((p, j) => {
        if (
          Math.hypot(p[0] - at[0], p[1] - at[1]) <
          Math.hypot(ring[at0]![0] - at[0], ring[at0]![1] - at[1])
        )
          at0 = j
      })
      const step = (d: number) => {
        for (let j = 1; j < ring.length; j++) {
          const p = ring[(at0 + d * j + ring.length * j) % ring.length]!
          if (!same(p, at)) return p
        }
        return at
      }
      let merged = false
      if (corners.length < all.length && all.length - corners.length === 1) {
        // A merged corner: the angle between its sides on the globe. At a pole it's the box's
        // longitude span, under 180° (see `boxOf` in latLongBox.ts), so acos's range suffices.
        const prev = corners[(k + corners.length - 1) % corners.length]!.i
        const next = corners[(k + 1) % corners.length]!.i
        merged = all.some((c, m) => m !== i && same(c.at, at))
        if (merged) {
          const c = globe[i]!
          const d = dot(toward(c, globe[prev]!), toward(c, globe[next]!))
          angle = (Math.acos(Math.max(-1, Math.min(1, d))) * 180) / Math.PI
        }
      }
      return { at, angle, merged, toward: [step(-1), step(1)] as [Point, Point] }
    })
  }
  const step = size * 1e-4
  const onGlobe = (p: Point): Vec => toVec(invert(proj, p))
  const cs = box.corners
  return cs.map((at, i) => {
    const c = onGlobe(at)
    const [d1, d2] = [cs[(i + cs.length - 1) % cs.length]!, cs[(i + 1) % cs.length]!].map((q) => {
      const len = Math.hypot(q[0] - at[0], q[1] - at[1])
      const p = onGlobe([
        at[0] + ((q[0] - at[0]) * step) / len,
        at[1] + ((q[1] - at[1]) * step) / len,
      ])
      return toward(c, p)
    }) as [Vec, Vec]
    const angle = (Math.acos(Math.max(-1, Math.min(1, dot(d1, d2)))) * 180) / Math.PI
    return {
      at,
      angle,
      toward: [cs[(i + cs.length - 1) % cs.length]!, cs[(i + 1) % cs.length]!] as [Point, Point],
    }
  })
}

/** Angles this close to 90° (labeled 90.0°) get a right-angle mark instead of an arc. */
const RIGHT_ANGLE = 0.005
/** Angles this close to each other count as equal and share tick marks. */
const EQUAL_ANGLES = 0.05

/**
 * Corner angle labels and marks. Each corner gets an arc across its angle (a small square for a
 * right angle); arcs of equal angles get the same number of ticks, one per group of equal
 * angles, as in geometry diagrams. Each label sits inside its corner beyond the mark, along the
 * line splitting the angle, far enough to clear both sides. Where two would overlap (a short
 * side, as on a narrow trapezoid), the later one moves just outside its corner instead. `extent`
 * covers every label, so the view can grow to fit those outside.
 */
export function angleLabels(
  box: CorneredBox,
  proj: GeoProjection,
  size: number,
  n: Round,
): AngleLabels & { extent: Bounds } {
  const fontSize = size * 0.03
  const radius = fontSize * 1.1
  const gap = fontSize * 0.35
  const corners = boxCorners(box, proj, size)
  const unit = (x: number, y: number): Point => {
    const l = Math.hypot(x, y) || 1
    return [x / l, y / l]
  }

  // Groups of equal angles that aren't right angles, numbered in corner order.
  const ticks = corners.map(() => 0)
  let groups = 0
  corners.forEach((c, i) => {
    if (ticks[i] || Math.abs(c.angle - 90) < RIGHT_ANGLE) return
    const equal = corners
      .map((d, j) => j)
      .filter((j) => j >= i && !ticks[j] && Math.abs(corners[j]!.angle - c.angle) < EQUAL_ANGLES)
    if (equal.length < 2) return
    groups++
    for (const j of equal) ticks[j] = groups
  })

  const marks: string[] = []
  const pt = (p: Point) => `${n(p[0])} ${n(p[1])}`
  const placed = corners.map(({ at, angle, merged, toward: ends }, i) => {
    const text = formatAngle(angle)
    const [w, h] = [text.length * fontSize * 0.6, fontSize]
    const sides = ends.map((q) => unit(q[0] - at[0], q[1] - at[1]))
    const [u, v] = sides as [Point, Point]
    const bisector = unit(u[0] + v[0], u[1] + v[1])
    const along = (d: Point, r: number): Point => [at[0] + d[0] * r, at[1] + d[1] * r]

    if (Math.abs(angle - 90) < RIGHT_ANGLE) {
      // Two short strokes along the sides' directions; a square where the map keeps the angle.
      const r = radius * 0.7
      marks.push(
        `M${pt(along(u, r))}L${pt([at[0] + (u[0] + v[0]) * r, at[1] + (u[1] + v[1]) * r])}L${pt(along(v, r))}`,
      )
    } else {
      // Boxes are convex, so every corner is under 180° and the arc is the small one.
      const sweep = u[0] * v[1] - u[1] * v[0] > 0 ? 1 : 0
      marks.push(
        `M${pt(along(u, radius))}A${n(radius)} ${n(radius)} 0 0 ${sweep} ${pt(along(v, radius))}`,
      )
      const k = ticks[i]!
      const mid = Math.atan2(bisector[1], bisector[0])
      for (let t = 0; t < k; t++) {
        const a = mid + ((t - (k - 1) / 2) * fontSize * 0.3) / radius
        const d: Point = [Math.cos(a), Math.sin(a)]
        marks.push(
          `M${pt(along(d, radius - fontSize * 0.3))}L${pt(along(d, radius + fontSize * 0.3))}`,
        )
      }
    }

    // Distance along the bisector at which the label's box is a small gap from each side, and
    // beyond the mark.
    const halfDepth = (w / 2) * Math.abs(bisector[0]) + (h / 2) * Math.abs(bisector[1])
    const reach = Math.max(
      radius + fontSize * 0.3 + halfDepth,
      ...sides.map(([ex, ey]) => {
        const [nx, ny] = [-ey, ex]
        const need = (w / 2) * Math.abs(nx) + (h / 2) * Math.abs(ny) + gap
        return need / Math.max(0.2, Math.abs(bisector[0] * nx + bisector[1] * ny))
      }),
    )
    // Outside, the sides run away from the label, so it only has to clear the corner itself.
    const out = halfDepth + gap
    return {
      text,
      angle,
      merged,
      w,
      h,
      center: along(bisector, reach),
      outside: along(bisector, -out),
    }
  })
  const rect = (l: (typeof placed)[number]): Bounds => ({
    minX: l.center[0] - l.w / 2,
    maxX: l.center[0] + l.w / 2,
    minY: l.center[1] - l.h / 2,
    maxY: l.center[1] + l.h / 2,
  })
  placed.forEach((l, i) => {
    if (placed.slice(0, i).some((o) => overlaps(rect(o), rect(l)))) l.center = l.outside
  })
  const rects = placed.map(rect)
  return {
    labels: placed.map((l) => ({
      x: n(l.center[0]),
      y: n(l.center[1]),
      text: l.text,
      precise: `${l.angle.toFixed(3)}°`,
      merged: !!l.merged,
    })),
    marks: marks.join(''),
    fontSize: n(fontSize),
    extent: {
      minX: Math.min(...rects.map((r) => r.minX)),
      minY: Math.min(...rects.map((r) => r.minY)),
      maxX: Math.max(...rects.map((r) => r.maxX)),
      maxY: Math.max(...rects.map((r) => r.maxY)),
    },
  }
}
