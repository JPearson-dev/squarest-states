/** The whole country on one map, every state its own shape, for picking a state. */
import { geoAlbersUsa, geoPath } from 'd3-geo'
import type { Feature, FeatureCollection, MultiPolygon } from 'geojson'

export interface NationalMap {
  viewBox: string
  /** The viewBox as numbers: x, y, width, height. */
  extent: [number, number, number, number]
  /** Path data for each state, in the order given, and its bounds: [x0, y0, x1, y1]. */
  states: { code: string; d: string; bounds: [number, number, number, number] }[]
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
  const extent = [x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad].map((v) =>
    Math.round(v),
  ) as NationalMap['extent']
  return {
    viewBox: extent.join(' '),
    extent,
    states: features.map((f) => {
      const [[a, b], [c, d]] = path.bounds(f)
      return { code: f.properties.code, d: path(f) ?? '', bounds: [a, b, c, d] }
    }),
    hits,
    hitMargin: HIT_MARGIN,
  }
}

/**
 * States drawn smaller than this on the national map (the square root of their bounds' width ×
 * height, in viewBox units: Maryland and the smaller northeastern states) are hard to see on a
 * small locator map, so `locatorView` zooms in on them.
 */
const SMALL_STATE = 60
/** How big `locatorView` draws a small state, in the same measure. */
const ZOOMED_STATE = 90

/**
 * The part of `map` to show to locate `code`: the whole map, or for a small state a closer view
 * around it, with the same proportions and kept within the map's edges, so its neighbors still
 * show where it is.
 */
export function locatorView(map: NationalMap, code: string): { viewBox: string; zoomed: boolean } {
  const s = map.states.find((s) => s.code === code)
  const [x, y, w, h] = map.extent
  if (!s) return { viewBox: map.viewBox, zoomed: false }
  const [x0, y0, x1, y1] = s.bounds
  const size = Math.sqrt((x1 - x0) * (y1 - y0))
  if (size >= SMALL_STATE) return { viewBox: map.viewBox, zoomed: false }
  const scale = ZOOMED_STATE / Math.max(size, 1)
  const zw = w / scale
  const zh = h / scale
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)
  const zx = clamp((x0 + x1) / 2 - zw / 2, x, x + w - zw)
  const zy = clamp((y0 + y1) / 2 - zh / 2, y, y + h - zh)
  const r = (v: number) => Math.round(v * 10) / 10
  return { viewBox: [zx, zy, zw, zh].map(r).join(' '), zoomed: true }
}
