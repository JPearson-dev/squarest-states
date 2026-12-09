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
  /** Whether areas measured in this projection are true ground areas. */
  equalArea: boolean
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
      /** `hint`, if given, is shown under the control while that option is selected. */
      options: { value: string; label: string; hint?: string }[]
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

/**
 * Named quantities for display. Lengths in meters, areas in m², as measured in the projection
 * (true ground values only where the projection preserves them).
 */
export interface ResultDetails {
  area?: number
  /** Border length. */
  perimeter?: number
  /** Bounding box side lengths: width is the box's horizontal (or first) side. */
  boxWidth?: number
  boxHeight?: number
  boxPerimeter?: number
  /** Border length of a square with the state's area, 4·√area. */
  idealPerimeter?: number
}

/** A bounding box to draw over the state's outline. */
export type ResultBox =
  /** Corners in projected units (Earth radii) of the result's projection, built from `center`. */
  | { kind: 'planar'; corners: [number, number][] }
  /** Geodesic: a closed [lon, lat] ring (a latitude/longitude box, densified along parallels). */
  | { kind: 'lonlat'; ring: [number, number][] }
  /**
   * Geodesic, rotated: a spherical rectangle (great-circle sides, four equal angles just over
   * 90°; see `minSphericalRect`) as a closed [lon, lat] ring, densified along its sides.
   */
  | {
      kind: 'spherical'
      ring: [number, number][]
      /** [lon, lat] of its center, where its middle lines cross. */
      center: [number, number]
      /** Each corner's angle, degrees. */
      cornerAngle: number
      /** Side lengths, m: the sides running along its width and along its height. */
      widthSide: number
      heightSide: number
    }

/** Output of a metric for one state, before ranking. */
export type MetricResult = {
  state: State
  details: ResultDetails
  /** [lon, lat] the state's projection is centered on (see `makeProjection`); for drawing. */
  center?: [number, number]
  box?: ResultBox
  /**
   * The state's area on the globe, m², whatever the projection: what `details.area` should be
   * compared with in projections whose areas aren't true (see `areaKind`).
   */
  groundArea?: number
  /** The state's border length on the globe, m, for comparison with map border lengths. */
  groundPerimeter?: number
  /** Census-reported areas, m², for comparison with the calculated ones. */
  officialArea?: { land: number; water: number }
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
