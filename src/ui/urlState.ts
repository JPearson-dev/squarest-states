/**
 * Picker state <-> URL query string, so rankings can be linked. Unknown or invalid values fall
 * back to defaults; defaults, and options not in effect, are left out of the URL to keep links
 * short and accurate. Display preferences (units, list length) aren't in the URL: they're stored
 * per browser (see `storedFlag.ts`).
 */
import {
  METRICS,
  PROJECTIONS,
  STATES,
  choiceValue,
  defaultParams,
  defaultProjectionParams,
  getMetric,
  getProjection,
  type MetricId,
  type Param,
  type ParamContext,
  type ParamValues,
  type ProjectionId,
} from '@/lib'

export interface PickerState {
  metricId: MetricId
  projection: ProjectionId
  params: ParamValues
  projectionParams: ParamValues
  /** USPS code of the state whose detail view is open. */
  selected?: string
}

export const DEFAULT_STATE: Omit<PickerState, 'params' | 'projectionParams'> = {
  metricId: 'aspect-ratio',
  projection: 'geodesic',
}

function readParams(defs: Param[], defaults: ParamValues, q: URLSearchParams): ParamValues {
  const out = { ...defaults }
  for (const p of defs) {
    const v = q.get(p.key)
    if (v === null) continue
    if (p.kind === 'boolean' && (v === '1' || v === '0')) out[p.key] = v === '1'
    if (p.kind === 'choice' && p.options.some((o) => o.value === v)) out[p.key] = v
  }
  return out
}

/**
 * Only the options in effect: a hidden option, or a choice that doesn't apply here (and so counts
 * as the default), stays out of links. The session still remembers them (`lastParams` in App).
 */
function writeParams(defs: Param[], ctx: ParamContext, q: URLSearchParams) {
  for (const p of defs) {
    if (p.visible && !p.visible(ctx)) continue
    const v = p.kind === 'choice' ? choiceValue(p, ctx) : ctx.values[p.key]
    if (v === undefined || v === p.default) continue
    q.set(p.key, typeof v === 'boolean' ? (v ? '1' : '0') : v)
  }
}

export function readState(q: URLSearchParams): PickerState {
  const m = q.get('metric')
  const metricId = METRICS.some((x) => x.id === m) ? (m as MetricId) : DEFAULT_STATE.metricId
  const p = q.get('projection')
  const projection = PROJECTIONS.some((x) => x.id === p)
    ? (p as ProjectionId)
    : DEFAULT_STATE.projection
  const metric = getMetric(metricId)
  const proj = getProjection(projection)
  return {
    metricId,
    projection,
    params: readParams(metric.params, defaultParams(metric), q),
    projectionParams: readParams(proj.params, defaultProjectionParams(proj), q),
    selected: STATES.find((s) => s.code === q.get('state')?.toUpperCase())?.code,
  }
}

export function writeState(s: PickerState): URLSearchParams {
  const q = new URLSearchParams()
  if (s.metricId !== DEFAULT_STATE.metricId) q.set('metric', s.metricId)
  writeParams(getMetric(s.metricId).params, { projection: s.projection, values: s.params }, q)
  if (s.projection !== DEFAULT_STATE.projection) q.set('projection', s.projection)
  writeParams(
    getProjection(s.projection).params,
    { projection: s.projection, values: s.projectionParams },
    q,
  )
  if (s.selected) q.set('state', s.selected)
  return q
}
