/**
 * Latitude/longitude boxes on the sphere, around the real pole or any other. Around a pole P,
 * "meridians" are the great circles through P and "parallels" are circles centered on it; a box
 * spans a range of each, so it has four right angles, two great-circle sides and two curved ones.
 * Around the real pole it's the ordinary lat/long box. Rotated, the pole is placed wherever the box
 * has the smallest area, as long as the pole is outside the state's convex hull (otherwise the
 * box would wrap around it).
 */
import { convexHull } from './bbox'
import { gridNelderMead, nelderMead } from './optimize'
import { simplifyIndices, type Point } from './planar'
import {
  add,
  cross,
  dot,
  eastNorth,
  nearLongitude,
  normalize,
  toLonLat,
  toVec,
  toward,
  type Vec,
} from './sphere'

export interface LatLongBox {
  /** [lon, lat] of the pole the box is built around. */
  pole: [number, number]
  /** Whether that's the real North Pole (an ordinary lat/long box). */
  truePole: boolean
  /** Longitude span around the pole, radians. */
  lonSpan: number
  /** Latitude range around the pole, radians. */
  latRange: [number, number]
  /**
   * Width and height, radians: the longitude span measured along the middle parallel and the
   * latitude span measured along a meridian, swapped (`swapped`) if the pole's meridians run
   * closer to east–west than north–south at the box's center.
   */
  width: number
  height: number
  swapped: boolean
  /** Steradians. */
  area: number
  /** Radians. */
  perimeter: number
  /** Closed [lon, lat] ring: along the parallel nearest the pole first, densified. */
  ring: [number, number][]
  /** [lon, lat] of the four corners, in ring order. */
  corners: [number, number][]
}

/** A box's extent around pole P: P's meridians through c0 are longitude 0. */
interface Extent {
  P: Vec
  b1: Vec
  b2: Vec
  lon: [number, number]
  lat: [number, number]
}

/** Unit vectors packed as x, y, z triples, for the inner loops of the pole search. */
type Packed = Float64Array
const pack = (vs: readonly Vec[]): Packed => Float64Array.from(vs.flat())

/** The hull and what the search reuses for every pole: its edges' planes (normals, packed). */
interface Hull {
  vertices: Packed
  edges: Packed
}
function hullData(hull: readonly Vec[]): Hull {
  return {
    vertices: pack(hull),
    edges: pack(hull.map((h, i) => cross(h, hull[(i + 1) % hull.length]!))),
  }
}

/** Whether P is inside the convex hull: on the same side of every edge's plane. */
function inside({ edges }: Hull, [px, py, pz]: Vec): boolean {
  let sign = 0
  for (let i = 0; i < edges.length; i += 3) {
    const s = Math.sign(edges[i]! * px + edges[i + 1]! * py + edges[i + 2]! * pz)
    if (s === 0) continue
    if (sign === 0) sign = s
    else if (s !== sign) return false
  }
  return true
}

function extentAround(
  P: Vec,
  c0: Vec,
  hull: Hull,
  points: Packed,
  checkInside: boolean,
): Extent | undefined {
  const toC0 = add(c0, P, -dot(c0, P))
  if (Math.hypot(...toC0) < 1e-9) return undefined
  if (checkInside && inside(hull, P)) return undefined
  const b1 = normalize(toC0)
  const b2 = cross(P, b1)
  // Meridians are great circles, so only the hull can touch them.
  const h = hull.vertices
  let lon0 = Infinity
  let lon1 = -Infinity
  for (let i = 0; i < h.length; i += 3) {
    const [x, y, z] = [h[i]!, h[i + 1]!, h[i + 2]!]
    const λ = Math.atan2(x * b2[0] + y * b2[1] + z * b2[2], x * b1[0] + y * b1[1] + z * b1[2])
    if (λ < lon0) lon0 = λ
    if (λ > lon1) lon1 = λ
  }
  if (lon1 - lon0 >= Math.PI) return undefined
  const [px, py, pz] = P
  let z0 = Infinity
  let z1 = -Infinity
  for (let i = 0; i < points.length; i += 3) {
    const z = points[i]! * px + points[i + 1]! * py + points[i + 2]! * pz
    if (z < z0) z0 = z
    if (z > z1) z1 = z
  }
  return {
    P,
    b1,
    b2,
    lon: [lon0, lon1],
    lat: [Math.asin(Math.max(-1, z0)), Math.asin(Math.min(1, z1))],
  }
}

/** The box for an extent, squared if asked by widening its shorter side about its center. */
function boxOf(x: Extent, square: boolean) {
  let [lon0, lon1] = x.lon
  let [lat0, lat1] = x.lat
  const k = Math.cos((lat0 + lat1) / 2)
  if (square) {
    const side = Math.max((lon1 - lon0) * k, lat1 - lat0)
    const [λm, φm] = [(lon0 + lon1) / 2, (lat0 + lat1) / 2]
    ;[lon0, lon1] = [λm - side / k / 2, λm + side / k / 2]
    ;[lat0, lat1] = [φm - side / 2, φm + side / 2]
  }
  const lonSpan = lon1 - lon0
  return {
    // Squaring widens about the center, which near a pole can carry a side past it (the box
    // would fold over the pole) or the longitudes to 180° or more around it, which unsquared boxes
    // never reach (see `extentAround`) and drawing relies on. Only moved poles get that close.
    valid: lat0 >= -Math.PI / 2 && lat1 <= Math.PI / 2 && lonSpan < Math.PI,
    lon: [lon0, lon1] as [number, number],
    lat: [lat0, lat1] as [number, number],
    lonSpan,
    along: lonSpan * k,
    across: lat1 - lat0,
    area: lonSpan * (Math.sin(lat1) - Math.sin(lat0)),
  }
}

/**
 * The lat/long box around the real pole, or with `rotated` around whichever pole gives the
 * smallest area (side, for squares). `rings` are the state's exterior rings as [lon, lat]
 * degrees; `start` is a point near the middle, e.g. its centroid.
 */
export function latLongBox(
  rings: readonly (readonly [number, number])[][],
  start: [number, number],
  { rotated, square = false }: { rotated: boolean; square?: boolean },
): LatLongBox {
  const c0 = toVec(start)
  const [east0, north0] = eastNorth(c0)
  const all = rings.flat().map(toVec)
  const projectedAt = (v: Vec): Point => {
    const d = dot(v, c0)
    if (d <= 0) throw new Error('Shape is too large for a lat/long box')
    return [dot(v, east0) / d, dot(v, north0) / d]
  }
  const byPoint = new Map<Point, Vec>()
  for (const v of all) byPoint.set(projectedAt(v), v)
  const hullVecs = convexHull([...byPoint.keys()]).map((p) => byPoint.get(p)!)
  const hull = hullData(hullVecs)
  const allPacked = pack(all)

  const north: Vec = [0, 0, 1]
  let best = extentAround(north, c0, hull, allPacked, false)!
  if (rotated) {
    // Search on simplified outlines: a grid of poles on one within 1/200 of the state's size,
    // refined from the best few on one within 1/1,000, and the winner polished on one within
    // 1/10,000; then the chosen pole's box is measured exactly.
    const size = Math.max(...hullVecs.map((p) => Math.hypot(...projectedAt(p))))
    const projected = rings.map((ring) => {
      const vs = ring.map(toVec)
      return { vs, xy: vs.map(projectedAt) }
    })
    const simplified = (tolerance: number) =>
      pack(
        projected.flatMap(({ vs, xy }) => simplifyIndices(xy, size * tolerance).map((i) => vs[i]!)),
      )
    const coarse = simplified(5e-3)
    const medium = simplified(1e-3)
    const fine = simplified(1e-4)
    const value = (x: Extent | undefined) => {
      if (!x) return Infinity
      const b = boxOf(x, square)
      if (!b.valid) return Infinity
      return square ? b.along : b.area
    }
    // Pole at distance d from c0 in direction β (from east toward north); P and −P give the same
    // box, so d ≤ 90° covers every pole.
    const poleAt = (d: number, β: number): Vec =>
      add(
        add([0, 0, 0], c0, Math.cos(d)),
        add(add([0, 0, 0], east0, Math.cos(β)), north0, Math.sin(β)),
        Math.sin(d),
      )
    const objective = (points: Packed) => (d: number, β: number) => {
      if (d <= 0) [d, β] = [-d, β + Math.PI]
      if (d > Math.PI / 2) [d, β] = [Math.PI - d, β + Math.PI]
      return value(extentAround(poleAt(d, β), c0, hull, points, true))
    }
    const search = gridNelderMead(
      objective(coarse),
      [0, Math.PI / 2],
      [0, 2 * Math.PI],
      45,
      72,
      8,
      objective(medium),
    )
    const polished = nelderMead(objective(fine), search.x, [0.005, 0.005], 100, 1e-7)
    const found = extentAround(poleAt(...polished.x), c0, hull, allPacked, true)
    if (found && value(found) < value(best)) best = found
  }
  return describe(best, square, start[0])
}

function describe(x: Extent, square: boolean, nearLon: number): LatLongBox {
  const b = boxOf(x, square)
  const point = (λ: number, φ: number): Vec =>
    add(
      add(add([0, 0, 0], x.b1, Math.cos(φ) * Math.cos(λ)), x.b2, Math.cos(φ) * Math.sin(λ)),
      x.P,
      Math.sin(φ),
    )
  const [lon0, lon1] = b.lon
  const [lat0, lat1] = b.lat
  const ring: Vec[] = []
  const steps = 32
  for (let i = 0; i <= steps; i++) ring.push(point(lon0 + ((lon1 - lon0) * i) / steps, lat1))
  for (let i = 1; i < 8; i++) ring.push(point(lon1, lat1 - ((lat1 - lat0) * i) / 8))
  for (let i = 0; i <= steps; i++) ring.push(point(lon1 - ((lon1 - lon0) * i) / steps, lat0))
  for (let i = 1; i < 8; i++) ring.push(point(lon0, lat0 + ((lat1 - lat0) * i) / 8))
  ring.push(ring[0]!)
  // Which way the pole's meridians run at the box's center decides which span is the width.
  const center = point((lon0 + lon1) / 2, (lat0 + lat1) / 2)
  const [, north] = eastNorth(center)
  const truePole = x.P[2] > 1 - 1e-12
  const swapped = !truePole && Math.abs(dot(toward(center, x.P), north)) < Math.SQRT1_2
  const pole = toLonLat(x.P, nearLon)
  return {
    pole: [nearLongitude(pole[0], nearLon), pole[1]],
    truePole,
    lonSpan: b.lonSpan,
    latRange: b.lat,
    width: swapped ? b.across : b.along,
    height: swapped ? b.along : b.across,
    swapped,
    area: b.area,
    perimeter: 2 * b.across + b.lonSpan * (Math.cos(lat0) + Math.cos(lat1)),
    ring: ring.map((v) => toLonLat(v, nearLon)),
    corners: [point(lon0, lat1), point(lon1, lat1), point(lon1, lat0), point(lon0, lat0)].map((v) =>
      toLonLat(v, nearLon),
    ),
  }
}
