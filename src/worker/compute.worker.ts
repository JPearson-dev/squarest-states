/**
 * Runs boundary loading and metric calculation off the UI thread. Holds the parsed boundaries
 * for the life of the page so switching metric or option doesn't reload them: the default set
 * from the start, others from when they're first asked for.
 */
// Import the specific modules, not the `@/lib` barrel: in dev, a change to any module the worker
// imports makes Vite reload the whole page (workers can't be hot-updated), so going through the
// barrel would turn every edit to UI-only lib code (e.g. display/) into a full reload.
import {
  CALCULATION_MAX_SEGMENT_DEGREES,
  DEFAULT_BOUNDARY,
  countPositions,
  getBoundarySet,
  parseBoundarySet,
  type BoundaryTopology,
} from '@/lib/boundaries'
import { MeasureCache } from '@/lib/measure'
import { computeMetric } from '@/lib/metrics'
import type { BoundaryId, StateBoundary } from '@/lib/types'
import type { WorkerRequest, WorkerResponse } from './protocol'

interface Loaded {
  boundaries: StateBoundary[]
  /** Projected geometry, hulls and boxes, reused across requests with these boundaries. */
  cache: MeasureCache
}
let baseUrl: string | undefined
/** Each boundary set, loaded on first use; a failed load is retried on the next request. */
const sets = new Map<BoundaryId, Promise<Loaded>>()

function load(id: BoundaryId): Promise<Loaded> {
  if (!baseUrl) return Promise.reject(new Error('Boundary data is not loaded yet'))
  let p = sets.get(id)
  if (!p) {
    const set = getBoundarySet(id)
    p = fetch(new URL(set.calculationPath, baseUrl))
      .then((res) => {
        if (!res.ok)
          throw new Error(`Failed to load boundary data (${res.status} ${res.statusText})`)
        return res.json() as Promise<BoundaryTopology>
      })
      .then((topology) => ({
        boundaries: parseBoundarySet(set, topology, {
          maxSegmentDegrees: CALCULATION_MAX_SEGMENT_DEGREES,
        }),
        cache: new MeasureCache(),
      }))
    sets.set(id, p)
    p.catch(() => sets.delete(id))
  }
  return p
}

const reply = (msg: WorkerResponse) => self.postMessage(msg)

async function init(id: number, base: string) {
  const t0 = performance.now()
  baseUrl = base
  const { boundaries } = await load(DEFAULT_BOUNDARY)
  reply({
    type: 'ready',
    id,
    stateCount: boundaries.length,
    pointCount: boundaries.reduce((n, b) => n + countPositions(b.geometry), 0),
    loadMs: performance.now() - t0,
  })
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const msg = event.data
  try {
    if (msg.type === 'init') return await init(msg.id, msg.baseUrl)
    if (msg.type === 'outline') {
      const { boundaries } = await load(msg.boundary ?? DEFAULT_BOUNDARY)
      const b = boundaries.find((s) => s.state.code === msg.code)
      if (!b) throw new Error(`Unknown state ${msg.code}`)
      return reply({ type: 'outline', id: msg.id, geometry: b.geometry })
    }
    const { boundaries, cache } = await load(msg.ctx.boundary ?? DEFAULT_BOUNDARY)
    const t0 = performance.now()
    const results = computeMetric(msg.metricId, boundaries, msg.ctx, cache)
    reply({ type: 'results', id: msg.id, results, computeMs: performance.now() - t0 })
  } catch (err) {
    reply({ type: 'error', id: msg.id, message: err instanceof Error ? err.message : String(err) })
  }
}
