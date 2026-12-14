/** What each box side is on the globe, and the geodesics beside those that aren't geodesics. */
import { geoArea, geoInterpolate, type GeoProjection } from 'd3-geo'
import { EARTH_RADIUS_M, type Point } from '../geometry'
import {
  add,
  cross,
  distance,
  dot,
  eastNorth,
  midpoint,
  normalize,
  toLonLat,
  toVec,
  toward,
  type Vec,
} from '../geometry/sphere'
import type { ProjectionId } from '../types'
import { invert, pathData, project, type CorneredBox, type Round } from './shared'

/**
 * What a box side is on the globe. Geodesics (shortest paths): `meridian`, `geodesic` (any
 * other great-circle arc) and `pole-meridian` (a geodesic through a moved pole). Not geodesics:
 * `parallel` (constant latitude), `pole-circle` (constant distance from a moved pole), `rhumb`
 * (constant bearing: a straight line on a Mercator map) and `curve` (anything else: straight on
 * the map, but none of these on the globe).
 */
export type SideKind =
  'meridian' | 'geodesic' | 'pole-meridian' | 'parallel' | 'pole-circle' | 'rhumb' | 'curve'

export const isGeodesic = (kind: SideKind) =>
  kind === 'meridian' || kind === 'geodesic' || kind === 'pole-meridian'

export interface SideTypes {
  /**
   * Each side's kind and rough direction on the globe (closer to north–south or east–west), in
   * corner order. Sides of no length (a lat/long box reaching its pole) are left out.
   */
  sides: { kind: SideKind; direction: 'ns' | 'ew' }[]
  /** The geodesic between the ends of each side that isn't one (see `GapGeodesic`). */
  geodesics: GapGeodesic[]
}

/** A geodesic drawn beside a box side that isn't one, and the gap between the two. */
export interface GapGeodesic {
  /** Path data for the geodesic. */
  line: string
  /** Path data for the side itself (as drawn), for hovering near it too. */
  side: string
  /** Path data for the gap between the side and the geodesic, closed. */
  gap: string
  /** The gap's area on the globe, m². */
  area: number
  /** The gap's area on a flat map, m² (absent in 3D). */
  mapArea?: number
  /** Unit vector away from the box, in drawing coordinates, for placing a tip outside it. */
  outward: [number, number]
}

/** Samples along each flat-map side when classifying it on the globe. */
const SIDE_SAMPLES = 32
/** Samples along a side and its geodesic when drawing and measuring the gap between them. */
const GAP_SAMPLES = 128

/**
 * Each box side's kind on the globe (see `SideKind`), and the geodesic between the ends of those
 * that aren't geodesics, drawn in the same projection. 3D boxes' kinds follow from how they're
 * built; a flat map's straight sides are mapped back onto the globe and compared with the great
 * circle through their ends, then with a parallel.
 */
export function sideTypes(
  box: CorneredBox,
  proj: GeoProjection,
  projection: ProjectionId,
  n: Round,
): SideTypes {
  const toGlobe = (p: readonly [number, number]) => invert(proj, p)
  const corners = box.kind === 'planar' ? box.corners.map(toGlobe) : box.corners
  const flatKind = (a: readonly [number, number], b: readonly [number, number]): SideKind => {
    const pts: [number, number][] = []
    for (let k = 0; k <= SIDE_SAMPLES; k++) {
      const t = k / SIDE_SAMPLES
      pts.push(toGlobe([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]))
    }
    const va = toVec(pts[0]!)
    const vb = toVec(pts[SIDE_SAMPLES]!)
    const plane = normalize(cross(va, vb))
    const off = Math.max(...pts.map((p) => Math.abs(dot(toVec(p), plane))))
    // Longitudes relative to the first point's: invert() wraps them to ±180°, so a side on the
    // antimeridian would otherwise jump between −180° and 180°.
    const rel = (p: [number, number], i: 0 | 1) =>
      i ? p[1] : ((((p[0] - pts[0]![0] + 180) % 360) + 360) % 360) - 180
    const spread = (i: 0 | 1) =>
      Math.max(...pts.map((p) => rel(p, i))) - Math.min(...pts.map((p) => rel(p, i)))
    // Within a millionth of the side's length of the great circle: a geodesic.
    if (off < distance(va, vb) * 1e-6) return spread(0) < 1e-6 ? 'meridian' : 'geodesic'
    if (spread(1) < 1e-6) return 'parallel'
    return projection === 'mercator' ? 'rhumb' : 'curve'
  }

  /** Points along a side on the globe, from a to b, as [lon, lat]. */
  const alongSide = (i: number, a: [number, number], b: [number, number]): [number, number][] => {
    const pts: [number, number][] = []
    if (box.kind === 'planar') {
      const [p, q] = [box.corners[i]!, box.corners[(i + 1) % box.corners.length]!]
      for (let k = 0; k <= GAP_SAMPLES; k++) {
        const t = k / GAP_SAMPLES
        pts.push(toGlobe([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]))
      }
      return pts
    }
    // A circle around the box's pole: turn a about the pole until it reaches b, the short way
    // round, as lat/long boxes span under 180° of longitude (see `boxOf` in latLongBox.ts).
    const P = box.kind === 'lonlat' && box.pole ? toVec(box.pole.at) : ([0, 0, 1] as Vec)
    const [va, vb] = [toVec(a), toVec(b)]
    const [pa, pb] = [add(va, P, -dot(va, P)), add(vb, P, -dot(vb, P))]
    const turn = Math.atan2(dot(cross(pa, pb), P), dot(pa, pb))
    const w = cross(P, va)
    for (let k = 0; k <= GAP_SAMPLES; k++) {
      const t = (turn * k) / GAP_SAMPLES
      const v = add(
        add(add(va, va, Math.cos(t) - 1), w, Math.sin(t)),
        P,
        dot(P, va) * (1 - Math.cos(t)),
      )
      pts.push(toLonLat(v, a[0]))
    }
    return pts
  }
  const projected = project(proj, corners)
  const centroid: Point = [
    projected.reduce((sum, p) => sum + p[0], 0) / projected.length,
    projected.reduce((sum, p) => sum + p[1], 0) / projected.length,
  ]

  const sides: SideTypes['sides'] = []
  const geodesics: GapGeodesic[] = []
  corners.forEach((a, i) => {
    const b = corners[(i + 1) % corners.length]!
    const [va, vb] = [toVec(a), toVec(b)]
    if (distance(va, vb) < 1e-9) return
    let kind: SideKind
    if (box.kind === 'spherical') kind = 'geodesic'
    else if (box.kind === 'lonlat') {
      // Corners run along the parallel nearest the pole first, then down a meridian.
      const moved = !!box.pole
      kind =
        i % 2 === 0 ? (moved ? 'pole-circle' : 'parallel') : moved ? 'pole-meridian' : 'meridian'
    } else kind = flatKind(box.corners[i]!, box.corners[(i + 1) % corners.length]!)
    const mid = midpoint(va, vb)
    const direction =
      Math.abs(dot(toward(mid, vb), eastNorth(mid)[1])) >= Math.SQRT1_2 ? 'ns' : 'ew'
    sides.push({ kind, direction })
    if (!isGeodesic(kind)) {
      const along = geoInterpolate(a, b)
      const geo: [number, number][] = []
      for (let k = 0; k <= GAP_SAMPLES; k++) geo.push(along(k / GAP_SAMPLES) as [number, number])
      const side = alongSide(i, a, b)
      // A side can cross its geodesic (straight lines on an Albers map can), leaving a lobe on
      // each side of it; the gap is their total, not the difference a single ring would give.
      const lobes = gapLobes(side)
      const sphere = lobes.reduce((sum, lobe) => {
        const a = geoArea({ type: 'Polygon', coordinates: [[...lobe, lobe[0]!]] })
        return sum + Math.min(a, 4 * Math.PI - a)
      }, 0)
      const geoXY = project(proj, geo)
      const sideXY =
        box.kind === 'planar'
          ? [box.corners[i]!, box.corners[(i + 1) % corners.length]!]
          : project(proj, side)
      const flat = [...sideXY, ...geoXY.slice(0, -1).reverse()]
      const mapArea = lobes.reduce(
        (sum, lobe) => sum + Math.abs(shoelace(project(proj, lobe))) / 2,
        0,
      )
      // Away from the box: the side of the chord facing away from the corners' center.
      const [pa, pb] = [projected[i]!, projected[(i + 1) % corners.length]!]
      const len = Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) || 1
      let normal: [number, number] = [-(pb[1] - pa[1]) / len, (pb[0] - pa[0]) / len]
      const mid: Point = [(pa[0] + pb[0]) / 2, (pa[1] + pb[1]) / 2]
      if (normal[0] * (mid[0] - centroid[0]) + normal[1] * (mid[1] - centroid[1]) < 0)
        normal = [-normal[0], -normal[1]]
      geodesics.push({
        line: pathData(geoXY, n),
        side: pathData(sideXY, n),
        gap: pathData(flat, n, true),
        area: sphere * EARTH_RADIUS_M ** 2,
        mapArea: box.kind === 'planar' ? mapArea * EARTH_RADIUS_M ** 2 : undefined,
        outward: normal,
      })
    }
  })
  return { sides, geodesics }
}

/** Twice the signed area of a closed polygon (the last point joins the first). */
function shoelace(ring: readonly Point[]): number {
  let sum = 0
  ring.forEach((p, k) => {
    const q = ring[(k + 1) % ring.length]!
    sum += p[0] * q[1] - q[0] * p[1]
  })
  return sum
}

/**
 * The gap between a side (sampled from end to end, [lon, lat]) and the geodesic joining its ends,
 * as one ring per lobe: split where the side crosses the geodesic's great circle, each piece
 * closed back along the geodesic.
 */
export function gapLobes(side: readonly [number, number][]): [number, number][][] {
  const vs = side.map(toVec)
  const plane = normalize(cross(vs[0]!, vs[vs.length - 1]!))
  const off = vs.map((v) => dot(v, plane))
  const max = Math.max(...off.map(Math.abs))
  // Ignore wobble at rounding level (the ends sit on the plane).
  const sign = (k: number) => (Math.abs(off[k]!) <= max * 1e-6 ? 0 : Math.sign(off[k]!))
  const cuts: { k: number; at: [number, number] }[] = [{ k: 0, at: side[0]! }]
  let last = 0
  for (let k = 1; k < side.length - 1; k++) {
    const s = sign(k)
    if (!s) continue
    if (last && s !== last) {
      // Between the previous signed sample and this one: where the offset is zero.
      let j = k - 1
      while (!sign(j)) j--
      const t = off[j]! / (off[j]! - off[k]!)
      const v = normalize(add(add([0, 0, 0], vs[j]!, 1 - t), vs[k]!, t))
      cuts.push({ k, at: toLonLat(v, side[j]![0]) })
    }
    last = s
  }
  cuts.push({ k: side.length - 1, at: side[side.length - 1]! })
  const lobes: [number, number][][] = []
  for (let c = 1; c < cuts.length; c++) {
    const [from, to] = [cuts[c - 1]!, cuts[c]!]
    const along: [number, number][] = [from.at, ...side.slice(from.k + 1, to.k), to.at]
    const back = geoInterpolate(to.at, from.at)
    const geo: [number, number][] = []
    for (let k = 1; k < GAP_SAMPLES; k++) geo.push(back(k / GAP_SAMPLES) as [number, number])
    lobes.push([...along, ...geo])
  }
  return lobes
}
