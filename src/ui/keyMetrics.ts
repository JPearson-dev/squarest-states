/**
 * The rankings a state's page leads with, each a fixed metric, projection and options. They don't
 * share a projection: each uses what suits it. Box types and options that DECISIONS.md keeps out of
 * summaries ("Box types kept but left out of summaries", "Sensitivity check") aren't used here.
 */
import {
  DEFAULT_BOUNDARY,
  defaultParams,
  defaultProjectionParams,
  getMetric,
  getProjection,
  type BoundaryId,
  type MetricId,
  type ParamValues,
  type ProjectionId,
} from '@/lib'
import { routePath } from './routes'
import { writeState } from './urlState'

export interface KeyRanking {
  /** Unique among key rankings. */
  key: string
  /** Short name, e.g. in the table's first column. */
  label: string
  /** What sets it apart from the others with the same metric. */
  detail: string
  /** A sentence or two on what `detail` means, where it's shown (the full table's preview). */
  about?: string
  /** The states' outlines: land territory if not given. */
  boundary?: BoundaryId
  metricId: MetricId
  projection: ProjectionId
  /** Every option of the metric and projection, defaults filled in. */
  params: ParamValues
  projectionParams: ParamValues
}

function keyRanking(
  key: string,
  label: string,
  detail: string,
  metricId: MetricId,
  projection: ProjectionId,
  params: ParamValues = {},
): KeyRanking {
  return {
    key,
    label,
    detail,
    metricId,
    projection,
    params: { ...defaultParams(getMetric(metricId)), ...params },
    projectionParams: defaultProjectionParams(getProjection(projection)),
  }
}

/**
 * In the order shown. All on the sphere for now (an ellipsoid later); that isn't said on the page,
 * but each links to the ranking page with its full settings.
 */
export const KEY_RANKINGS: readonly KeyRanking[] = [
  keyRanking('aspect', 'Aspect ratio', 'Latitude and longitude box', 'aspect-ratio', 'geodesic', {
    boxType: 'bounds',
    orientation: 'aligned',
  }),
  keyRanking(
    'fill',
    'Rectangular fill',
    'Latitude and longitude rectangle',
    'bbox-fill',
    'geodesic',
    { boxType: 'bounds', boxShape: 'rectangle', orientation: 'aligned' },
  ),
  keyRanking(
    'square-fill',
    'Square fill',
    'Latitude and longitude square',
    'bbox-fill',
    'geodesic',
    { boxType: 'bounds', boxShape: 'square', orientation: 'aligned' },
  ),
  keyRanking(
    'widest',
    'Aspect ratio, widest',
    'Widest at one latitude; height is the full north–south extent',
    'aspect-ratio',
    'geodesic',
    { boxType: 'widest', orientation: 'aligned' },
  ),
  keyRanking(
    'widest-tallest',
    'Aspect ratio, widest and tallest',
    'Widest at one latitude, tallest at one longitude',
    'aspect-ratio',
    'geodesic',
    { boxType: 'widest-both', orientation: 'aligned' },
  ),
]

/**
 * The ranking page's URL for a ranking (under the site's base), with `state`'s details open if
 * given. Also identifies the ranking's settings, e.g. to cache its results.
 */
export const rankingHref = (k: KeyRanking, state?: string) =>
  routePath(
    { page: 'rankings', metricId: k.metricId, projection: k.projection, boundary: k.boundary },
    import.meta.env.BASE_URL,
    writeState({
      boundary: k.boundary ?? DEFAULT_BOUNDARY,
      metricId: k.metricId,
      projection: k.projection,
      params: k.params,
      projectionParams: k.projectionParams,
      selected: state,
    }).toString(),
  )

/**
 * Which rows of a ranking to show beside a state: the top two, the state, and the rows just above
 * and below it, about `size` in all. Where those overlap (a state near the top) or run off the end
 * (near the bottom), the best-ranked rows not yet picked make up the number. `at` is the state's
 * row, or -1 if it isn't ranked. Returns row indices in order.
 */
export function sampleRows(count: number, at: number, size = 5): number[] {
  const picks = new Set<number>()
  for (const i of [0, 1, at - 1, at, at + 1]) if (i >= 0 && i < count) picks.add(i)
  for (let i = 0; picks.size < Math.min(size, count); i++) picks.add(i)
  return [...picks].sort((a, b) => a - b)
}
