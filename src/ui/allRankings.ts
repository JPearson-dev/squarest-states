/**
 * The rankings in a state's page's full table: every metric under every combination of its options
 * for one projection, minus the box types DECISIONS.md keeps out of summaries ("Box types kept but
 * left out of summaries"); see `inFullTable`.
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
    label: 'Equirectangular (state lat)',
    projection: 'equirectangular',
    projectionParams: { standardParallel: 'centroid' },
  },
]
export const TABLE_VIEW_IDS = TABLE_VIEWS.map((v) => v.id)

/**
 * Whether the full table shows this ranking: everything but the box types "Box types kept but left
 * out of summaries" names, whose shapes can surprise. Options that are only fragile ("Sensitivity
 * check") are shown, as here they sit among the others rather than standing for the state.
 */
export function inFullTable(metricId: MetricId, projection: ProjectionId, params: ParamValues) {
  const metric = getMetric(metricId)
  if (movesPole(metric, projection, params)) return false
  const hasBoxType = metric.params.some((p) => p.key === 'boxType')
  return !(hasBoxType && projection === 'geodesic' && params.boxType === 'trapezoid')
}

/**
 * Whether a more prominent summary (such as the key rankings) may use this ranking: also leaves
 * out the options "Sensitivity check" finds fragile.
 */
export function inSummaries(metricId: MetricId, projection: ProjectionId, params: ParamValues) {
  if (!inFullTable(metricId, projection, params)) return false
  if (
    metricId === 'aspect-ratio' &&
    isWidest(params.boxType as BoxType) &&
    params.orientation === 'rotated'
  )
    return false
  return !(metricId === 'diagonal-test' && String(params.diagonalScore).endsWith('Crossing'))
}

/** The names of the options shown for a ranking, e.g. ["Bounding box", "Square", "Aligned to the map"]. */
function optionNames(metric: Metric, projection: ProjectionId, params: ParamValues): string[] {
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
}

export interface TableRow {
  ranking: KeyRanking
  /** The row's own name: the options after the subgroup's, or the metric's name if it has none. */
  label: string
}
export interface TableSubgroup {
  /** The first option's name, where a ranking has more than one option. */
  heading?: string
  rows: TableRow[]
}
export interface TableGroup {
  metric: Metric
  subgroups: TableSubgroup[]
}

/**
 * The table's rankings for a view, grouped by metric in the usual order, then by the first option
 * (usually the box type) where there are more. Each ranking's key is its ranking page query, so it
 * matches a key ranking with the same settings. Its `label` is the metric's name and `detail` all
 * its options (empty for a metric without any).
 */
export function tableGroups(view: TableView): TableGroup[] {
  const projectionParams = {
    ...defaultProjectionParams(getProjection(view.projection)),
    ...view.projectionParams,
  }
  return METRICS.map((metric) => {
    const subgroups: TableSubgroup[] = []
    for (const params of paramCombinations(metric.params, view.projection)) {
      if (!inFullTable(metric.id, view.projection, params)) continue
      const names = optionNames(metric, view.projection, params)
      const ranking: KeyRanking = {
        key: '',
        label: metric.name,
        detail: names.join(' · '),
        metricId: metric.id,
        projection: view.projection,
        params,
        projectionParams,
      }
      ranking.key = rankingQuery(ranking)
      const heading = names.length > 1 ? names[0] : undefined
      const label = (names.length > 1 ? names.slice(1) : names).join(' · ') || metric.name
      const last = subgroups[subgroups.length - 1]
      if (last && last.heading === heading) last.rows.push({ ranking, label })
      else subgroups.push({ heading, rows: [{ ranking, label }] })
    }
    return { metric, subgroups }
  }).filter((g) => g.subgroups.length)
}

/** Every ranking in the table, in order. */
export const tableRankings = (groups: TableGroup[]) =>
  groups.flatMap((g) => g.subgroups.flatMap((s) => s.rows.map((r) => r.ranking)))
