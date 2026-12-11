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

/**
 * What an option's visibility or hint can depend on: the projection and the values of the other
 * options in the same group.
 */
export type ParamContext = { projection: ProjectionId; values: ParamValues }

/**
 * A user-adjustable option on a metric or projection. `visible`, if given, hides it where it
 * doesn't apply (its value is kept, so it comes back as it was).
 */
export type Param = {
  key: string
  /** A function where the name depends on what's shown beside it (see `paramLabel`). */
  label: string | ((ctx: ParamContext) => string)
  visible?: (ctx: ParamContext) => boolean
} & (
  | { kind: 'boolean'; default: boolean }
  | {
      kind: 'choice'
      /** `hint`, if given, is shown under the control while that option is selected. */
      options: {
        value: string
        label: string
        hint?: string | ((ctx: ParamContext) => string)
      }[]
      default: string
    }
)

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
  /**
   * Geodesic, along latitude and longitude lines: a closed [lon, lat] ring, densified. `pole` is
   * set when the lines are drawn around a pole other than the real one, with the box's latitude
   * range around it (degrees) and whether width is its latitude span rather than its longitude
   * span (`swapped`). Its four corners are right angles.
   */
  | {
      kind: 'lonlat'
      ring: [number, number][]
      /** [lon, lat] of its four corners, in ring order. */
      corners: [number, number][]
      pole?: { at: [number, number]; latRange: [number, number]; swapped: boolean }
    }
  /** Geodesic, with great-circle sides (see `greatCircleBox`): a closed ring, densified. */
  | {
      kind: 'spherical'
      sides: BoxSides
      ring: [number, number][]
      /** [lon, lat] of its four corners, in ring order (matching `angles`). */
      corners: [number, number][]
      /** [lon, lat] where the lines joining midpoints of opposite sides cross. */
      center: [number, number]
      /** Each corner's angle, degrees, in ring order. */
      angles: number[]
      /** Side lengths, m, from each corner to the next. */
      lengths: number[]
      /** Whether the width runs alongside sides 0 and 2 (else 1 and 3). */
      widthAlongFirst: boolean
    }

/** What the sides of a 3D box are (see `BOX_SIDES_PARAM`). */
export type BoxSides = 'latlong' | 'rectangle' | 'parallelogram' | 'trapezoid' | 'saccheri'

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
