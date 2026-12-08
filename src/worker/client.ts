/** Promise-based wrapper around the compute worker, for use from the UI. */
import type { MultiPolygon } from 'geojson'
import { BOUNDARY_SOURCE, type ComputeContext, type MetricId, type MetricResult } from '@/lib'
import type { WorkerRequest, WorkerResponse } from './protocol'

type Pending = { resolve: (r: WorkerResponse) => void; reject: (e: Error) => void }

export interface DataInfo {
  stateCount: number
  pointCount: number
  loadMs: number
}

export class ComputeClient {
  private worker = new Worker(new URL('./compute.worker.ts', import.meta.url), { type: 'module' })
  private pending = new Map<number, Pending>()
  private nextId = 1
  readonly ready: Promise<DataInfo>

  constructor() {
    this.worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const p = this.pending.get(e.data.id)
      if (!p) return
      this.pending.delete(e.data.id)
      if (e.data.type === 'error') p.reject(new Error(e.data.message))
      else p.resolve(e.data)
    }
    this.worker.onerror = (e) => {
      const err = new Error(e.message || 'Compute worker failed')
      for (const p of this.pending.values()) p.reject(err)
      this.pending.clear()
    }
    // The worker's own location differs from the page's, so resolve the data URL here.
    const dataUrl = new URL(
      import.meta.env.BASE_URL + BOUNDARY_SOURCE.calculation.path,
      location.href,
    )
    this.ready = this.send({ type: 'init', id: 0, dataUrl: dataUrl.href }).then((r) => {
      if (r.type !== 'ready') throw new Error(`Unexpected reply: ${r.type}`)
      return { stateCount: r.stateCount, pointCount: r.pointCount, loadMs: r.loadMs }
    })
  }

  async compute(
    metricId: MetricId,
    ctx: ComputeContext,
  ): Promise<{ results: MetricResult[]; computeMs: number }> {
    await this.ready
    const r = await this.send({ type: 'compute', id: 0, metricId, ctx })
    if (r.type !== 'results') throw new Error(`Unexpected reply: ${r.type}`)
    return { results: r.results, computeMs: r.computeMs }
  }

  /** A state's full-resolution boundary, as used for calculations. */
  async outline(code: string): Promise<MultiPolygon> {
    await this.ready
    const r = await this.send({ type: 'outline', id: 0, code })
    if (r.type !== 'outline') throw new Error(`Unexpected reply: ${r.type}`)
    return r.geometry
  }

  terminate() {
    this.worker.terminate()
  }

  private send(msg: WorkerRequest): Promise<WorkerResponse> {
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.worker.postMessage({ ...msg, id })
    })
  }
}
