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
  params: Param[]
}

export type MetricId = 'aspect-ratio' | 'bbox-fill' | 'border-vs-square' | 'bbox-border-vs-square'

/** A user-adjustable option on a metric or projection. */
export type Param =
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
  params: Param[]
}

export interface ComputeContext {
  projection: ProjectionId
  /** Options for the projection (see `Projection.params`). */
  projectionParams: ParamValues
  /** Options for the metric (see `Metric.params`). */
  params: ParamValues
}

/** Named quantities for display. Lengths in meters, areas in m² (as measured in the projection). */
export interface ResultDetails {
  width?: number
  height?: number
  area?: number
  perimeter?: number
  boxWidth?: number
  boxHeight?: number
  [key: string]: number | undefined
}

/** A bounding box to draw over the state's outline. */
export interface ResultBox {
  /** Corners in projected units (Earth radii), in the projection rebuilt from `center`. */
  corners: [number, number][]
  /** [lon, lat] the projection was centered on; pass to `makeProjection` to draw outlines. */
  center: [number, number]
}

/** Output of a metric for one state, before ranking. */
export type MetricResult = {
  state: State
  details: ResultDetails
  box?: ResultBox
} & (
  | { score: number; unavailable?: undefined }
  /** The metric isn't defined for this state under these options; `unavailable` says why. */
  | { score: null; unavailable: string }
)

export type RankedResult = MetricResult & {
  score: number
  /** 1-based; tied scores share a rank. */
  rank: number
}
