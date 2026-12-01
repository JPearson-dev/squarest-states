/** Messages between the UI thread and the compute worker. */
import type { ComputeContext, MetricId, MetricResult } from '@/lib'

export type WorkerRequest =
  | { type: 'init'; id: number; dataUrl: string }
  | { type: 'compute'; id: number; metricId: MetricId; ctx: ComputeContext }

export type WorkerResponse =
  | { type: 'ready'; id: number; stateCount: number; pointCount: number; loadMs: number }
  | { type: 'results'; id: number; results: MetricResult[]; computeMs: number }
  | { type: 'error'; id: number; message: string }
