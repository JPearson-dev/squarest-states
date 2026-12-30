/**
 * Picker state <-> URL, so rankings can be linked: metric, projection and boundaries in the path (see
 * `routes.ts`), options and the open state in the query string, all by their public names
 * (`publicNames.ts`). Unknown or invalid values fall back to defaults; defaults, and options not in
 * effect, are left out of the query to keep links short and accurate. Display preferences (units,
 * list length) aren't in the URL: they're stored per browser (see `storedFlag.ts`).
 */
import {
  DEFAULT_BOUNDARY,
  STATES,
  choiceValue,
  defaultParams,
  defaultProjectionParams,
  getMetric,
  getProjection,
  type BoundaryId,
  type MetricId,
  type Param,
  type ParamContext,
  type ParamValues,
  type ProjectionId,
} from '@/lib'
import { internalValue, publicKey, publicValue } from './publicNames'

export interface PickerState {
  boundary: BoundaryId
  metricId: MetricId
  projection: ProjectionId
  params: ParamValues
  projectionParams: ParamValues
  /** USPS code of the state whose detail view is open. */
  selected?: string
}

export const DEFAULT_STATE: Omit<PickerState, 'params' | 'projectionParams'> = {
  boundary: DEFAULT_BOUNDARY,
  metricId: 'aspect-ratio',
  projection: 'ellipsoid',
}

function readParams(defs: Param[], defaults: ParamValues, q: URLSearchParams): ParamValues {
  const out = { ...defaults }
  for (const p of defs) {
    const raw = q.get(publicKey(p.key))
    if (raw === null) continue
    const v = internalValue(p.key, raw)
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
    q.set(publicKey(p.key), typeof v === 'boolean' ? (v ? '1' : '0') : publicValue(p.key, v))
  }
}

/**
 * The picker state from a ranking page's URL: its query, and the metric, projection and boundaries
 * from its path.
 */
export function readState(
  q: URLSearchParams,
  path: { metricId?: MetricId; projection?: ProjectionId; boundary?: BoundaryId } = {},
): PickerState {
  const boundary = path.boundary ?? DEFAULT_STATE.boundary
  const metricId = path.metricId ?? DEFAULT_STATE.metricId
  const projection = path.projection ?? DEFAULT_STATE.projection
  const metric = getMetric(metricId)
  const proj = getProjection(projection)
  return {
    boundary,
    metricId,
    projection,
    params: readParams(metric.params, defaultParams(metric), q),
    projectionParams: readParams(proj.params, defaultProjectionParams(proj), q),
    selected: STATES.find((s) => s.code === q.get('state')?.toUpperCase())?.code,
  }
}

/** The query string for the picker state; the metric, projection and boundaries go in the path. */
export function writeState(s: PickerState): URLSearchParams {
  const q = new URLSearchParams()
  writeParams(getMetric(s.metricId).params, { projection: s.projection, values: s.params }, q)
  writeParams(
    getProjection(s.projection).params,
    { projection: s.projection, values: s.projectionParams },
    q,
  )
  if (s.selected) q.set('state', s.selected)
  return q
}
