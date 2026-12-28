/** The whole country on one map, every state its own shape, for picking a state. */
import { geoAlbersUsa, geoPath } from 'd3-geo'
import type { Feature, FeatureCollection, MultiPolygon } from 'geojson'

export interface NationalMap {
  viewBox: string
  /** Path data for each state, in the order given. */
  states: { code: string; d: string }[]
}

/** Width of the drawing in viewBox units; heights follow from the projection. */
const WIDTH = 960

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
  const pad = 4
  return {
    viewBox: [x0 - pad, y0 - pad, x1 - x0 + 2 * pad, y1 - y0 + 2 * pad]
      .map((v) => Math.round(v))
      .join(' '),
    states: features.map((f) => ({ code: f.properties.code, d: path(f) ?? '' })),
  }
}
