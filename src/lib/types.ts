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

export type ProjectionId =
  'ellipsoid' | 'geodesic' | 'local' | 'albers' | 'mercator' | 'equirectangular'

export interface Projection {
  id: ProjectionId
  name: string
  description: string
  /** Whether areas measured in this projection are true ground areas. */
  equalArea: boolean
  params: Param[]
}

export type MetricId =
  'aspect-ratio' | 'bbox-fill' | 'diagonal-test' | 'border-vs-square' | 'bbox-border-vs-square'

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
      /**
       * `hint`, if given, is shown under the control while that option is selected. `available`,
       * if given, hides the option where it doesn't apply; a value that isn't available counts as
       * the default there (and is kept, so it comes back where it applies).
       */
      options: {
        value: string
        label: string | ((ctx: ParamContext) => string)
        hint?: string | ((ctx: ParamContext) => string)
        /** The score's formula with this option, in LaTeX (see `Metric.formula`). */
        formula?: string
        available?: (ctx: ParamContext) => boolean
      }[]
      default: string
    }
)

export type ParamValues = Record<string, boolean | string>

export interface Metric {
  id: MetricId
  name: string
  description: string
  /**
   * The score's formula, in LaTeX (rendered with KaTeX). A function where it depends on the
   * options, returning nothing where an option shows its own (see `metricFormula`).
   */
  formula?: string | ((ctx: ParamContext) => string | undefined)
  /** Whether a higher score means "more square". */
  higherIsBetter: boolean
  /** Shown as a percent (a share of something, like fill) rather than a 0–1 ratio. */
  percent?: boolean
  params: Param[]
}

/** Which outline each state has; see `BOUNDARY_SETS`. */
export type BoundaryId = 'water' | 'lakes' | 'land' | 'mainland'

export interface ComputeContext {
  /** The states' outlines; land territory if not given. */
  boundary?: BoundaryId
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
  /** Diagonal test: the long line (the state's two farthest points) and the short line. */
  longLine?: number
  shortLine?: number
  /** Diagonal test parts, 0 to 1 (see `diagonalParts`), and their average. */
  diagonalLengths?: number
  longCrossing?: number
  shortCrossing?: number
  diagonalAverage?: number
}

/** A bounding box (or the diagonal test's lines) to draw over the state's outline. */
export type ResultBox =
  /**
   * The diagonal test's long and short lines (see `planarDiagonals`), in projected coordinates
   * (`flat`, like `planar` boxes) or [lon, lat], densified. No box: the state can stick out past
   * the kite they make.
   */
  | {
      kind: 'lines'
      flat: boolean
      /** The long line, then the short line. */
      lines: [number, number][][]
      /** Where each line crosses the other, as a share of its own length (see `Diagonals`). */
      crossOnLong: number
      crossOnShort: number
    }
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
  /**
   * Widest at one latitude (see `widestBox`): a band of constant width centered on the state's
   * land at every row, and the lines its width (and, for `widest-both`, height) were measured
   * along. `flat`: coordinates are projected like `planar` boxes; else [lon, lat], densified.
   */
  | {
      kind: 'band'
      type: WidestType
      flat: boolean
      /** Closed outline of the band; absent for `widest-both`, which isn't a box. */
      ring?: [number, number][]
      /** The widest row, then for `widest-both` the longest column, as polylines. */
      lines: [number, number][][]
      /**
       * Angle of the rows, radians: on a flat map from its horizontal; in 3D, how far they're
       * turned from east–west at the centroid (0 along the real parallels).
       */
      angle: number
      /** In 3D, [lon, lat] of the pole whose parallels the rows follow, if not the real one. */
      pole?: [number, number]
      /**
       * Whether the rows were free to turn (any angle). In 3D without `pole`, turning did no
       * better than the real parallels.
       */
      rotated?: boolean
    }
  /** Geodesic, with great-circle sides (see `greatCircleBox`): a closed ring, densified. */
  | {
      kind: 'spherical'
      sides: GreatCircleType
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

/**
 * The kind of box (see `boxTypeParam`). `bounds` is the bounding box: along latitude and longitude
 * lines in 3D, along the map's axes on flat maps. The great-circle types are 3D only. `widest`
 * takes the widest distance at one latitude (map row on flat maps) as width; `widest-both` also
 * takes the longest at one longitude (map column) as height.
 */
export type BoxType = 'bounds' | GreatCircleType | WidestType
export type GreatCircleType = 'rectangle' | 'parallelogram' | 'trapezoid' | 'saccheri'
export type WidestType = 'widest' | 'widest-both'

/** Output of a metric for one state, before ranking. */
export type MetricResult = {
  state: State
  details: ResultDetails
  /** [lon, lat] the state's projection is centered on (see `makeProjection`); for drawing. */
  center?: [number, number]
  box?: ResultBox
  /** Which of several shown details the score is (the diagonal test's parts and average). */
  ranked?: keyof ResultDetails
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
