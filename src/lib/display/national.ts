/** The whole country on one map, every state its own shape, for picking a state. */
import { geoAlbersUsa, geoPath } from 'd3-geo'
import type { Feature, FeatureCollection, MultiPolygon } from 'geojson'

export interface NationalMap {
  viewBox: string
  /** Path data for each state, in the order given. */
  states: { code: string; d: string }[]
  /**
   * Each state's convex hull, largest first, for a picker to catch clicks near a state as well as
   * on it: between islands (Hawaii, the Aleutians), across bays, and, drawn with a wide stroke
   * (`hitMargin`, in viewBox units), just off its edge. Drawn under `states`, so a neighbor's own
   * shape wins over a hull, and smallest on top, so small states win over large ones' hulls.
   */
  hits: { code: string; d: string }[]
  hitMargin: number
}

/** Convex hull of `points` (Andrew's monotone chain), counterclockwise. */
function hull(points: [number, number][]): [number, number][] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (pts.length < 3) return pts
  const cross = (o: [number, number], a: [number, number], b: [number, number]) =>
    (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list: [number, number][]) => {
    const out: [number, number][] = []
    for (const p of list) {
      while (out.length >= 2 && cross(out[out.length - 2]!, out[out.length - 1]!, p) <= 0) out.pop()
      out.push(p)
    }
    out.pop()
    return out
  }
  return [...half(pts), ...half(pts.reverse())]
}

/** Twice a polygon's area (absolute), for ordering hulls. */
const area2 = (ring: [number, number][]) =>
  Math.abs(
    ring.reduce((a, p, i) => {
      const q = ring[(i + 1) % ring.length]!
      return a + p[0] * q[1] - q[0] * p[1]
    }, 0),
  )

/** Width of the drawing in viewBox units; heights follow from the projection. */
const WIDTH = 960
/** See `NationalMap.hitMargin`: about 1.5% of the map’s width each side. */
const HIT_MARGIN = 28

/**
 * Draw `outlines` (display-resolution boundaries by state code) on Albers USA: the usual national
 * map, with Alaska and Hawaii moved and scaled into insets below the lower 48. It's only for
 * finding a state, so its insets and distortions don't matter; rankings never use it.
 */
export function drawNationalMap(outlines: ReadonlyMap<string, MultiPolygon>): NationalMap {
  const features: Feature<MultiPolygon, { code: string }>[] = [...outlines].map(
    ([code, geometry]) => ({ type: 'Feature', properties: { code }, geometry }),
  )
  const collection: FeatureCollection<MultiPolygon, { code: string }> = {
    type: 'FeatureCollection',
    features,
  }
  const projection = geoAlbersUsa().fitWidth(WIDTH, collection)
  const path = geoPath(projection).digits(1)
  const [[x0, y0], [x1, y1]] = path.bounds(collection)
  const pad = HIT_MARGIN / 2
  const round = (v: number) => Math.round(v * 10) / 10
  const hits = features
    .map((f) => {
      const pts: [number, number][] = []
      for (const polygon of f.geometry.coordinates)
        for (const [lon, lat] of polygon[0] ?? []) {
          const p = projection([lon!, lat!])
          if (p) pts.push(p)
        }
      const ring = hull(pts)
      return { code: f.properties.code, ring }
    })
    .filter((h) => h.ring.length >= 3)
    .sort((a, b) => area2(b.ring) - area2(a.ring))
    .map(({ code, ring }) => ({
      code,
      d: `M${ring.map((p) => `${round(p[0])},${round(p[1])}`).join('L')}Z`,
    }))
  return {
    viewBox: [x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad]
      .map((v) => Math.round(v))
      .join(' '),
    states: features.map((f) => ({ code: f.properties.code, d: path(f) ?? '' })),
    hits,
    hitMargin: HIT_MARGIN,
  }
}
