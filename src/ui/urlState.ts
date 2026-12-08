/**
 * Picker state <-> URL query string, so rankings can be linked. Unknown or invalid values fall
 * back to defaults; defaults are left out of the URL to keep links short.
 */
import {
  METRICS,
  PROJECTIONS,
  STATES,
  defaultParams,
  defaultProjectionParams,
  getMetric,
  getProjection,
  type MetricId,
  type Param,
  type ParamValues,
  type ProjectionId,
} from '@/lib'
import type { Units } from './format'

export interface PickerState {
  metricId: MetricId
  projection: ProjectionId
  params: ParamValues
  projectionParams: ParamValues
  /** Rows to show; 0 = all. */
  limit: number
  units: Units
  /** USPS code of the state whose detail view is open. */
  selected?: string
}

export const DEFAULT_STATE: Omit<PickerState, 'params' | 'projectionParams'> = {
  metricId: 'aspect-ratio',
  projection: 'geodesic',
  limit: 10,
  units: 'metric',
}

const LIMITS: Record<string, number> = { '5': 5, '10': 10, all: 0 }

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

function writeParams(defs: Param[], values: ParamValues, q: URLSearchParams) {
  for (const p of defs) {
    const v = values[p.key]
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
  const show = q.get('show')
  const units = q.get('units')
  return {
    metricId,
    projection,
    params: readParams(metric.params, defaultParams(metric), q),
    projectionParams: readParams(proj.params, defaultProjectionParams(proj), q),
    limit: show !== null && show in LIMITS ? LIMITS[show]! : DEFAULT_STATE.limit,
    units: units === 'us' || units === 'metric' ? units : DEFAULT_STATE.units,
    selected: STATES.find((s) => s.code === q.get('state')?.toUpperCase())?.code,
  }
}

export function writeState(s: PickerState): URLSearchParams {
  const q = new URLSearchParams()
  if (s.metricId !== DEFAULT_STATE.metricId) q.set('metric', s.metricId)
  writeParams(getMetric(s.metricId).params, s.params, q)
  if (s.projection !== DEFAULT_STATE.projection) q.set('projection', s.projection)
  writeParams(getProjection(s.projection).params, s.projectionParams, q)
  if (s.limit !== DEFAULT_STATE.limit) q.set('show', s.limit === 0 ? 'all' : String(s.limit))
  if (s.units !== DEFAULT_STATE.units) q.set('units', s.units)
  if (s.selected) q.set('state', s.selected)
  return q
}
