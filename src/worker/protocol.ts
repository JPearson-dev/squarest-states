/** Messages between the UI thread and the compute worker. */
import type { MultiPolygon } from 'geojson'
import type { BoundaryId, ComputeContext, MetricId, MetricResult } from '@/lib'

export type WorkerRequest =
  /** Loads the default boundary set; `baseUrl` is the site's, for finding every set's file. */
  | { type: 'init'; id: number; baseUrl: string }
  | { type: 'compute'; id: number; metricId: MetricId; ctx: ComputeContext }
  /** A state's full-resolution boundary, for drawing it large. */
  | { type: 'outline'; id: number; code: string; boundary?: BoundaryId }

export type WorkerResponse =
  | { type: 'ready'; id: number; stateCount: number; pointCount: number; loadMs: number }
  | { type: 'results'; id: number; results: MetricResult[]; computeMs: number }
  | { type: 'outline'; id: number; geometry: MultiPolygon }
  | { type: 'error'; id: number; message: string }
