/**
 * Runs boundary loading and metric calculation off the UI thread. Holds the parsed boundaries
 * for the life of the page so switching metric or option doesn't reload them.
 */
// Import the specific modules, not the `@/lib` barrel: in dev, a change to any module the worker
// imports makes Vite reload the whole page (workers can't be hot-updated), so going through the
// barrel would turn every edit to UI-only lib code (e.g. display.ts) into a full reload.
import {
  CALCULATION_MAX_SEGMENT_DEGREES,
  countPositions,
  parseBoundaries,
  type BoundaryTopology,
} from '@/lib/boundaries'
import { MeasureCache } from '@/lib/measure'
import { computeMetric } from '@/lib/metrics'
import type { StateBoundary } from '@/lib/types'
import type { WorkerRequest, WorkerResponse } from './protocol'

let boundaries: StateBoundary[] | undefined
/** Projected geometry, hulls and boxes, reused across requests. */
const cache = new MeasureCache()

const reply = (msg: WorkerResponse) => self.postMessage(msg)

async function init(id: number, dataUrl: string) {
  const t0 = performance.now()
  const res = await fetch(dataUrl)
  if (!res.ok) throw new Error(`Failed to load boundary data (${res.status} ${res.statusText})`)
  const topology = (await res.json()) as BoundaryTopology
  boundaries = parseBoundaries(topology, { maxSegmentDegrees: CALCULATION_MAX_SEGMENT_DEGREES })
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
    if (msg.type === 'init') return await init(msg.id, msg.dataUrl)
    if (!boundaries) throw new Error('Boundary data is not loaded yet')
    if (msg.type === 'outline') {
      const b = boundaries.find((s) => s.state.code === msg.code)
      if (!b) throw new Error(`Unknown state ${msg.code}`)
      return reply({ type: 'outline', id: msg.id, geometry: b.geometry })
    }
    const t0 = performance.now()
    const results = computeMetric(msg.metricId, boundaries, msg.ctx, cache)
    reply({ type: 'results', id: msg.id, results, computeMs: performance.now() - t0 })
  } catch (err) {
    reply({ type: 'error', id: msg.id, message: err instanceof Error ? err.message : String(err) })
  }
}
