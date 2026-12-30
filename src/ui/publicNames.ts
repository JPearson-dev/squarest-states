/**
 * The names the ranking page's URLs use for metrics, projections and options, mapped from the
 * code's ids, so the code can rename things without breaking links and links can read well.
 * Metric, projection and boundaries go in the path (`/rankings/box-fill/albers/land/`), options in the query
 * (`?shape=square&orientation=any-angle`). Ids and values not listed here are public as they are.
 *
 * Imports only types, with a relative path, so the build (`build/pages.ts`) can use it.
 */
import type { BoundaryId, MetricId, ProjectionId } from '../lib/types'

export const METRIC_SLUGS: Record<MetricId, string> = {
  'aspect-ratio': 'aspect-ratio',
  'bbox-fill': 'box-fill',
  'diagonal-test': 'diagonal-test',
  'border-vs-square': 'border-length',
  'bbox-border-vs-square': 'box-perimeter',
}

export const PROJECTION_SLUGS: Record<ProjectionId, string> = {
  ellipsoid: 'ellipsoid',
  geodesic: 'sphere',
  local: 'local',
  albers: 'albers',
  mercator: 'mercator',
  equirectangular: 'equirectangular',
}

export const BOUNDARY_SLUGS: Record<BoundaryId, string> = {
  water: 'full-territory',
  lakes: 'no-oceans',
  land: 'land',
  mainland: 'mainland',
}

/** Option keys in the query, by the code's key. */
const PARAM_KEYS: Record<string, string> = {
  boxType: 'box',
  boxShape: 'shape',
  diagonalScore: 'score',
  standardParallel: 'standard-parallel',
}

/** Option values in the query, by the code's key and value. */
const PARAM_VALUES: Record<string, Record<string, string>> = {
  boxType: { bounds: 'bounding', 'widest-both': 'widest-tallest' },
  orientation: { rotated: 'any-angle' },
  diagonalScore: { longCrossing: 'long-crossing', shortCrossing: 'short-crossing' },
  standardParallel: { centroid: 'state-centroid' },
}

const bySlug = <T extends string>(slugs: Record<T, string>, slug: string): T | undefined =>
  (Object.keys(slugs) as T[]).find((id) => slugs[id] === slug)

/** The metric for a public name. */
export const metricBySlug = (slug: string) => bySlug(METRIC_SLUGS, slug)
/** The projection for a public name. */
export const projectionBySlug = (slug: string) => bySlug(PROJECTION_SLUGS, slug)

/** The boundary set for a public name. */
export const boundaryBySlug = (slug: string) => bySlug(BOUNDARY_SLUGS, slug)

/** An option's key in the query. */
export const publicKey = (key: string) => PARAM_KEYS[key] ?? key
/** An option's value in the query. */
export const publicValue = (key: string, value: string) => PARAM_VALUES[key]?.[value] ?? value
/**
 * The code's value for an option value from the query, by its public name. Values that aren't a
 * public name come back unchanged, for the caller to accept if they're the code's own (names not
 * renamed) or reject.
 */
export function internalValue(key: string, value: string): string {
  const values = PARAM_VALUES[key]
  if (!values) return value
  const id = Object.keys(values).find((v) => values[v] === value)
  // A renamed value's old name isn't accepted.
  return id ?? (Object.prototype.hasOwnProperty.call(values, value) ? '' : value)
}
