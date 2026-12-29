/**
 * The rankings in a state's page's full table: every metric under every combination of its options
 * for one projection, minus those DECISIONS.md keeps out of summaries ("Box types kept but left out
 * of summaries", "Sensitivity check").
 */
import {
  METRICS,
  choiceValue,
  getMetric,
  defaultProjectionParams,
  getProjection,
  isWidest,
  movesPole,
  optionLabel,
  paramCombinations,
  type BoxType,
  type Metric,
  type MetricId,
  type Param,
  type ParamValues,
  type ProjectionId,
} from '@/lib'
import { rankingQuery, type KeyRanking } from './keyMetrics'

/** A projection and its options, as the table's picker offers them. */
export interface TableView {
  id: string
  label: string
  projection: ProjectionId
  projectionParams: ParamValues
}

export const TABLE_VIEWS: readonly TableView[] = [
  { id: 'geodesic', label: 'Sphere (3D)', projection: 'geodesic', projectionParams: {} },
  { id: 'local', label: 'Local (per state)', projection: 'local', projectionParams: {} },
  { id: 'albers', label: 'Albers (US map)', projection: 'albers', projectionParams: {} },
  { id: 'mercator', label: 'Mercator (web map)', projection: 'mercator', projectionParams: {} },
  {
    id: 'equirectangular',
    label: 'Equirectangular (raw lat/long)',
    projection: 'equirectangular',
    projectionParams: { standardParallel: 'equator' },
  },
  {
    id: 'equirectangular-centroid',
    label: 'Equirectangular, centered on each state',
    projection: 'equirectangular',
    projectionParams: { standardParallel: 'centroid' },
  },
]
export const TABLE_VIEW_IDS = TABLE_VIEWS.map((v) => v.id)

/** Whether a summary page may show this ranking; see the module comment. */
export function inSummaries(metricId: MetricId, projection: ProjectionId, params: ParamValues) {
  const metric = getMetric(metricId)
  if (movesPole(metric, projection, params)) return false
  const hasBoxType = metric.params.some((p) => p.key === 'boxType')
  if (hasBoxType && projection === 'geodesic' && params.boxType === 'trapezoid') return false
  if (
    metricId === 'aspect-ratio' &&
    isWidest(params.boxType as BoxType) &&
    params.orientation === 'rotated'
  )
    return false
  if (metricId === 'diagonal-test' && String(params.diagonalScore).endsWith('Crossing'))
    return false
  return true
}

/** The options shown for a ranking, by name, e.g. "Bounding box · Square · Aligned to the map". */
function optionsText(metric: Metric, projection: ProjectionId, params: ParamValues): string {
  const ctx = { projection, values: params }
  return metric.params
    .filter((p): p is Extract<Param, { kind: 'choice' }> => p.kind === 'choice')
    .filter((p) => !p.visible || p.visible(ctx))
    .map((p) => {
      const v = choiceValue(p, ctx)
      return optionLabel(
        p.options.find((o) => o.value === v)!,
        ctx,
      )
    })
    .join(' · ')
}

export interface TableGroup {
  metric: Metric
  rankings: KeyRanking[]
}

/**
 * The table's rankings for a view, grouped by metric in the usual order. Each one's key is its
 * ranking page query, so it matches a key ranking with the same settings. `label` is the metric's
 * name and `detail` its options (empty for a metric without any).
 */
export function tableGroups(view: TableView): TableGroup[] {
  const projectionParams = {
    ...defaultProjectionParams(getProjection(view.projection)),
    ...view.projectionParams,
  }
  return METRICS.map((metric) => ({
    metric,
    rankings: paramCombinations(metric.params, view.projection)
      .filter((params) => inSummaries(metric.id, view.projection, params))
      .map((params) => {
        const k: KeyRanking = {
          key: '',
          label: metric.name,
          detail: optionsText(metric, view.projection, params),
          metricId: metric.id,
          projection: view.projection,
          params,
          projectionParams,
        }
        k.key = rankingQuery(k)
        return k
      }),
  })).filter((g) => g.rankings.length)
}
