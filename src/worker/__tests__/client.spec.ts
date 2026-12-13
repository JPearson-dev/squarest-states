import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { WorkerRequest } from '../protocol'

/** Stands in for the compute worker: records requests and replies when told to. */
class FakeWorker {
  static last: FakeWorker
  sent: WorkerRequest[] = []
  onmessage?: (e: { data: unknown }) => void
  onerror?: (e: { message: string }) => void
  constructor() {
    FakeWorker.last = this
  }
  postMessage(msg: WorkerRequest) {
    this.sent.push(msg)
    if (msg.type === 'init')
      queueMicrotask(() =>
        this.onmessage?.({
          data: { type: 'ready', id: msg.id, stateCount: 0, pointCount: 0, loadMs: 0 },
        }),
      )
  }
  reply(msg: WorkerRequest) {
    this.onmessage?.({ data: { type: 'results', id: msg.id, results: [], computeMs: 0 } })
  }
  terminate() {}
}

const ctx = { projection: 'geodesic' as const, projectionParams: {}, params: {} }
const computes = (w: FakeWorker) => w.sent.filter((m) => m.type === 'compute')
const settle = () => new Promise((r) => setTimeout(r, 0))

describe('ComputeClient', () => {
  beforeEach(() => vi.stubGlobal('Worker', FakeWorker))
  afterEach(() => vi.unstubAllGlobals())

  it('runs one compute at a time, and only the latest of those asked for meanwhile', async () => {
    const { ComputeClient, SupersededError } = await import('../client')
    const client = new ComputeClient()
    const w = FakeWorker.last
    const first = client.compute('aspect-ratio', ctx)
    await settle()
    const second = client.compute('bbox-fill', ctx)
    // Handled now: it's rejected as soon as the next one is asked for.
    second.catch(() => {})
    const third = client.compute('diagonal-test', ctx)
    await settle()
    // Only the first has reached the worker; the second was replaced by the third.
    expect(computes(w).map((m) => m.type === 'compute' && m.metricId)).toEqual(['aspect-ratio'])
    await expect(second).rejects.toBeInstanceOf(SupersededError)
    w.reply(computes(w)[0]!)
    await first
    await settle()
    expect(computes(w).map((m) => m.type === 'compute' && m.metricId)).toEqual([
      'aspect-ratio',
      'diagonal-test',
    ])
    w.reply(computes(w)[1]!)
    await expect(third).resolves.toMatchObject({ results: [] })
  })

  it('rejects at once after the worker fails, rather than waiting forever', async () => {
    const { ComputeClient } = await import('../client')
    const client = new ComputeClient()
    await client.ready
    FakeWorker.last.onerror?.({ message: 'boom' })
    await expect(client.compute('aspect-ratio', ctx)).rejects.toThrow('boom')
    await expect(client.outline('CO')).rejects.toThrow('boom')
  })
})
