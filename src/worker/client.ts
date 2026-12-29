/** Promise-based wrapper around the compute worker, for use from the UI. */
import type { MultiPolygon } from 'geojson'
import { type BoundaryId, type ComputeContext, type MetricId, type MetricResult } from '@/lib'
import type { WorkerRequest, WorkerResponse } from './protocol'

type Pending = { resolve: (r: WorkerResponse) => void; reject: (e: Error) => void }

export interface DataInfo {
  stateCount: number
  pointCount: number
  loadMs: number
}

/** Rejects a compute request replaced by a newer one before it started. */
export class SupersededError extends Error {
  constructor() {
    super('Superseded by a newer request')
  }
}

type Computed = { results: MetricResult[]; computeMs: number }
type QueuedCompute = {
  metricId: MetricId
  ctx: ComputeContext
  resolve: (r: Computed) => void
  reject: (e: Error) => void
}

export class ComputeClient {
  private worker = new Worker(new URL('./compute.worker.ts', import.meta.url), { type: 'module' })
  private pending = new Map<number, Pending>()
  private nextId = 1
  /** Set once the worker has failed: later requests reject at once rather than wait forever. */
  private failed?: Error
  /** Whether a compute is running in the worker, and the latest one waiting for it to finish. */
  private computing = false
  private queued?: QueuedCompute
  readonly ready: Promise<DataInfo>

  constructor() {
    this.worker.onmessage = (e: MessageEvent<WorkerResponse>) => {
      const p = this.pending.get(e.data.id)
      if (!p) return
      this.pending.delete(e.data.id)
      if (e.data.type === 'error') p.reject(new Error(e.data.message))
      else p.resolve(e.data)
    }
    // The worker catches errors in its own handlers, so this is a failure to load or run it.
    this.worker.onerror = (e) => {
      const err = new Error(e.message || 'Compute worker failed')
      this.failed = err
      for (const p of this.pending.values()) p.reject(err)
      this.pending.clear()
      this.queued?.reject(err)
      this.queued = undefined
    }
    // The worker's own location differs from the page's, so resolve the site's URL here.
    const baseUrl = new URL(import.meta.env.BASE_URL, location.href)
    this.ready = this.send({ type: 'init', id: 0, baseUrl: baseUrl.href }).then((r) => {
      if (r.type !== 'ready') throw new Error(`Unexpected reply: ${r.type}`)
      return { stateCount: r.stateCount, pointCount: r.pointCount, loadMs: r.loadMs }
    })
  }

  /**
   * Results for a metric. At most one runs at a time: one asked for meanwhile waits, and a newer
   * one replaces it (rejecting it with `SupersededError`), so quickly stepping through options
   * computes only the last rather than queueing every step in the worker.
   */
  async compute(metricId: MetricId, ctx: ComputeContext): Promise<Computed> {
    await this.ready
    return new Promise((resolve, reject) => {
      this.queued?.reject(new SupersededError())
      this.queued = { metricId, ctx, resolve, reject }
      this.next()
    })
  }

  private next() {
    const q = this.queued
    if (this.computing || !q) return
    this.queued = undefined
    this.computing = true
    this.send({ type: 'compute', id: 0, metricId: q.metricId, ctx: q.ctx })
      .then((r) => {
        if (r.type !== 'results') throw new Error(`Unexpected reply: ${r.type}`)
        q.resolve({ results: r.results, computeMs: r.computeMs })
      })
      .catch(q.reject)
      .finally(() => {
        this.computing = false
        this.next()
      })
  }

  /**
   * Results for a metric, never superseded: for a page that needs several rankings at once (a
   * state's page), not one that replaces its ranking as options change (see `compute`). Runs after
   * any compute already in the worker.
   */
  async computeEach(metricId: MetricId, ctx: ComputeContext): Promise<Computed> {
    await this.ready
    const r = await this.send({ type: 'compute', id: 0, metricId, ctx })
    if (r.type !== 'results') throw new Error(`Unexpected reply: ${r.type}`)
    return { results: r.results, computeMs: r.computeMs }
  }

  /** A state's full-resolution boundary, as used for calculations (land territory by default). */
  async outline(code: string, boundary?: BoundaryId): Promise<MultiPolygon> {
    await this.ready
    const r = await this.send({ type: 'outline', id: 0, code, boundary })
    if (r.type !== 'outline') throw new Error(`Unexpected reply: ${r.type}`)
    return r.geometry
  }

  terminate() {
    this.worker.terminate()
  }

  private send(msg: WorkerRequest): Promise<WorkerResponse> {
    if (this.failed) return Promise.reject(this.failed)
    const id = this.nextId++
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
      this.worker.postMessage({ ...msg, id })
    })
  }
}

let shared: ComputeClient | undefined
/**
 * The page's compute worker, started on first use and kept for the life of the page, so moving
 * between pages doesn't reload the boundary data or drop the worker's cache.
 */
export const sharedComputeClient = () => (shared ??= new ComputeClient())
