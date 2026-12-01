/**
 * Core domain types. Nothing in `src/lib` may depend on Vue or the DOM.
 */
import type { MultiPolygon } from 'geojson'

export interface State {
  /** USPS code, e.g. "OH". Used as the stable id. */
  code: string
  name: string
}

/**
 * A state's normalized boundary (see `src/lib/boundaries`). Coordinates are [lon, lat] degrees,
 * contiguous across the antimeridian, with rings oriented for d3-geo.
 */
export interface StateBoundary {
  state: State
  /** All parts of the state, including islands. */
  geometry: MultiPolygon
  /** Census-reported land area, m². */
  landArea: number
  /** Census-reported water area, m². */
  waterArea: number
}

export type ProjectionId = 'geodesic' | 'local' | 'albers' | 'mercator' | 'equirectangular'

export interface Projection {
  id: ProjectionId
  name: string
  description: string
}

export type MetricId = 'aspect-ratio' | 'bbox-fill' | 'border-vs-square' | 'bbox-border-vs-square'

/** A user-adjustable input a metric needs beyond the projection. */
export type MetricParam =
  | { kind: 'boolean'; key: string; label: string; default: boolean }
  | {
      kind: 'choice'
      key: string
      label: string
      options: { value: string; label: string }[]
      default: string
    }

export type ParamValues = Record<string, boolean | string>

export interface Metric {
  id: MetricId
  name: string
  description: string
  /** Whether a higher score means "more square". */
  higherIsBetter: boolean
  params: MetricParam[]
}

export interface ComputeContext {
  projection: ProjectionId
  params: ParamValues
}

/** Raw output of a metric for one state, before ranking. */
export interface MetricResult {
  state: State
  score: number
  /** Optional named intermediate quantities (width, height, area, …) for display. */
  details: Record<string, number>
}

export interface RankedResult extends MetricResult {
  /** 1-based; tied scores share a rank. */
  rank: number
}
