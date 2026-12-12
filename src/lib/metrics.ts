import { MeasureCache, type BoxSpec, type Measured, type MeasuredBox } from './measure'
import type {
  BoxSides,
  ComputeContext,
  Metric,
  MetricId,
  MetricResult,
  Param,
  ParamContext,
  ParamValues,
  ProjectionId,
  ResultDetails,
  StateBoundary,
} from './types'

const is3D = ({ projection }: ParamContext) => projection === 'geodesic'
/** The 3D box sides in effect (flat maps ignore the option). */
const sidesOf = ({ projection, values }: ParamContext): BoxSides | undefined =>
  projection === 'geodesic' ? ((values.boxSides as BoxSides | undefined) ?? 'latlong') : undefined
/** Squares are only defined for boxes with two mirror axes. */
const squareAllowed = (ctx: ParamContext) => {
  const sides = sidesOf(ctx)
  return sides === undefined || sides === 'latlong' || sides === 'rectangle'
}

/**
 * The kind of box in 3D. Named "Box shape" when it's the only box control shown, and "Box type"
 * beside "Box proportions" (rectangle or square), so neither name could be read as the other.
 */
const boxSidesParam = (withProportions: boolean): Param => ({
  kind: 'choice',
  key: 'boxSides',
  label: withProportions ? (ctx) => (squareAllowed(ctx) ? 'Box type' : 'Box shape') : 'Box shape',
  visible: is3D,
  options: [
    {
      value: 'latlong',
      label: 'Latitude and longitude lines',
      hint: 'Four right angles. Two sides are meridians; the other two curve along parallels.',
    },
    {
      value: 'rectangle',
      label: 'Great circles, four equal angles',
      hint: 'A spherical rectangle: all four angles equal, a little over 90°, and two lines of symmetry.',
    },
    {
      value: 'parallelogram',
      label: 'Great circles, opposite angles equal',
      hint: 'A spherical parallelogram: symmetric through its center, with angles free to lean.',
    },
    {
      value: 'trapezoid',
      label: 'Great circles, one line of symmetry',
      hint: 'An isosceles trapezoid: two bases, equal legs, and equal angles at each base.',
    },
    {
      value: 'saccheri',
      label: 'Great circles, two right angles',
      hint: 'A Saccheri quadrilateral: right angles along its base, two equal angles over 90° opposite.',
    },
  ],
  default: 'latlong',
})

const ALIGNED_HINTS: Record<BoxSides, string> = {
  latlong: 'Sides follow the real lines of latitude and longitude.',
  rectangle: 'One line of symmetry runs along a meridian.',
  parallelogram: 'Two sides cross the meridian through its center at right angles.',
  trapezoid: 'Its line of symmetry runs along a meridian.',
  saccheri: 'Its line of symmetry runs along a meridian, with the base to the north or south.',
}
const ROTATED_HINTS: Record<BoxSides, string> = {
  latlong:
    'Latitude and longitude lines drawn around whichever pole gives the box the smallest area on the globe.',
  rectangle: 'Turned to whichever angle gives the box the smallest area on the globe.',
  parallelogram:
    'Turned and leaned to whichever angles give the box the smallest area on the globe.',
  trapezoid: 'Turned and shaped to give the box the smallest area on the globe.',
  saccheri: 'Turned to whichever angle gives the box the smallest area on the globe.',
}

const ORIENTATION_PARAM: Param = {
  kind: 'choice',
  key: 'orientation',
  label: 'Box orientation',
  options: [
    {
      value: 'aligned',
      label: 'Aligned to the map',
      hint: (ctx) => {
        const sides = sidesOf(ctx)
        return sides
          ? ALIGNED_HINTS[sides]
          : "Sides run along the map's horizontal and vertical directions."
      },
    },
    {
      value: 'rotated',
      label: 'Any angle (smallest area)',
      hint: (ctx) => {
        const sides = sidesOf(ctx)
        return sides
          ? ROTATED_HINTS[sides]
          : 'Turned to whichever angle gives the box the smallest area on this map.'
      },
    },
  ],
  default: 'aligned',
}
const rotated = (p: ParamValues) => p.orientation === 'rotated'

const BOX_SHAPE_PARAM: Param = {
  kind: 'choice',
  key: 'boxShape',
  // Beside "Box type" in 3D; see boxSidesParam.
  label: (ctx) => (is3D(ctx) ? 'Box proportions' : 'Box shape'),
  visible: squareAllowed,
  options: [
    { value: 'rectangle', label: 'Rectangle' },
    {
      value: 'square',
      label: 'Square',
      // What "square" can mean differs by box: no box on a sphere has four equal sides and four
      // equal angles, so 3D squares match the box's width and height (see the box types).
      hint: (ctx) => {
        const sides = sidesOf(ctx)
        if (sides === 'latlong')
          return 'Width along the middle parallel equals height along a meridian, as distances on the ground (equal degrees would make it narrow, since degrees of longitude shrink away from the equator).'
        if (sides === 'rectangle')
          return 'The two lines joining midpoints of opposite sides are the same length, so all four sides are equal too.'
        return 'Width and height equal on this map.'
      },
    },
  ],
  default: 'rectangle',
}

/** Not on any metric for now; see border-vs-square. */
export const BORDER_SCORING_PARAM: Param = {
  kind: 'choice',
  key: 'scoring',
  label: 'Score as',
  options: [
    { value: 'distance', label: 'Distance from the square’s border length' },
    { value: 'ratio', label: 'Ratio to the square’s border length (also rewards round shapes)' },
  ],
  default: 'distance',
}

export const METRICS: readonly Metric[] = [
  {
    id: 'aspect-ratio',
    name: 'Aspect ratio',
    description:
      'Ranks states by how close their bounding boxes are to equal width and height. 1 means they are exactly equal. min(width, height) / max(width, height)',
    higherIsBetter: true,
    params: [boxSidesParam(false), ORIENTATION_PARAM],
  },
  {
    id: 'bbox-fill',
    name: 'Bounding box fill',
    description:
      'Ranks states by how well they fill their bounding boxes. 1 means a state fills its box exactly. (state area) / (bounding box area)',
    higherIsBetter: true,
    params: [boxSidesParam(true), BOX_SHAPE_PARAM, ORIENTATION_PARAM],
  },
  {
    id: 'border-vs-square',
    name: 'Border length vs. ideal square',
    description:
      'Ranks states by how close their border length is to the perimeter of a flat square with the state’s area. Very sensitive to coastline detail. Penalizes non-compactness, including spikes, wiggles, islands, and notches. This would benefit circles, more than squares, but there aren’t any states that are more compact than a square. 0 is best. |border length − 4√(area)| / 4√(area)',
    higherIsBetter: false,
    // Scored as distance only: no state's border is shorter than its square's, so distance and
    // ratio rank the same. BORDER_SCORING_PARAM stays for metrics or shapes where they'd differ.
    params: [],
  },
  {
    id: 'bbox-border-vs-square',
    name: 'Bounding box perimeter vs. ideal square',
    description:
      'Ranks states by how close their bounding box perimeter is to the perimeter of a flat square with the state’s area. 0 is best. (2·width + 2·height − 4√(area)) / 4√(area)',
    higherIsBetter: false,
    params: [boxSidesParam(false), ORIENTATION_PARAM],
  },
]

/**
 * Whether a metric's boxes are lat/long boxes free to move their pole (3D, latitude and longitude
 * lines, any angle), which can give surprising shapes.
 */
/** A param's name where it's shown. */
export const paramLabel = (p: Param, ctx: ParamContext) =>
  typeof p.label === 'function' ? p.label(ctx) : p.label

export function movesPole(metric: Metric, projection: ProjectionId, params: ParamValues): boolean {
  return (
    metric.params.some((p) => p.key === 'boxSides') &&
    sidesOf({ projection, values: params }) === 'latlong' &&
    rotated(params)
  )
}

export function getMetric(id: MetricId): Metric {
  const m = METRICS.find((m) => m.id === id)
  if (!m) throw new Error(`Unknown metric: ${id}`)
  return m
}

export function defaultParams(metric: Metric): ParamValues {
  return Object.fromEntries(metric.params.map((p) => [p.key, p.default]))
}

/**
 * Values for a newly chosen metric's or projection's options: the last value chosen for each
 * option (same key, and a value it allows), its default otherwise.
 */
export function carryParams(defs: readonly Param[], previous: ParamValues): ParamValues {
  const out: ParamValues = {}
  for (const p of defs) {
    const v = previous[p.key]
    out[p.key] =
      (p.kind === 'boolean' && typeof v === 'boolean') ||
      (p.kind === 'choice' && typeof v === 'string' && p.options.some((o) => o.value === v))
        ? v
        : p.default
  }
  return out
}

type Scored = { score: number; details: ResultDetails; box?: MeasuredBox } | { unavailable: string }

const boxDetails = (b: MeasuredBox): ResultDetails => ({ boxWidth: b.width, boxHeight: b.height })

/** The box a metric asks for under these options. */
const boxSpec = (p: ParamValues, square = false): BoxSpec => ({
  rotated: rotated(p),
  square,
  sides: (p.boxSides as BoxSides | undefined) ?? 'latlong',
})

const SCORERS: Record<MetricId, (m: Measured, params: ParamValues) => Scored> = {
  'aspect-ratio': (m, p) => {
    const b = m.box(boxSpec(p))
    if ('unavailable' in b) return b
    return {
      score: Math.min(b.width, b.height) / Math.max(b.width, b.height),
      details: { area: m.area, ...boxDetails(b) },
      box: b,
    }
  },
  'bbox-fill': (m, p) => {
    const b = m.box(boxSpec(p, p.boxShape === 'square'))
    if ('unavailable' in b) return b
    return {
      score: m.area / (b.area ?? b.width * b.height),
      details: { area: m.area, ...boxDetails(b) },
      box: b,
    }
  },
  'border-vs-square': (m, p) => {
    const ideal = 4 * Math.sqrt(m.area)
    const score =
      p.scoring === 'ratio' ? m.perimeter / ideal : Math.abs(m.perimeter - ideal) / ideal
    return { score, details: { area: m.area, perimeter: m.perimeter, idealPerimeter: ideal } }
  },
  'bbox-border-vs-square': (m, p) => {
    const b = m.box(boxSpec(p))
    if ('unavailable' in b) return b
    const ideal = 4 * Math.sqrt(m.area)
    const boxPerimeter = b.perimeter ?? 2 * (b.width + b.height)
    return {
      score: Math.abs(boxPerimeter - ideal) / ideal,
      details: { area: m.area, ...boxDetails(b), boxPerimeter, idealPerimeter: ideal },
      box: b,
    }
  },
}

/**
 * Compute a metric for every state. Pass a long-lived `cache` to reuse projected geometry across
 * calls (the compute worker keeps one for the life of the page).
 */
export function computeMetric(
  id: MetricId,
  boundaries: readonly StateBoundary[],
  ctx: ComputeContext,
  cache: MeasureCache = new MeasureCache(),
): MetricResult[] {
  const scorer = SCORERS[id]
  return boundaries.map((boundary) => {
    const measured = cache.get(boundary, ctx.projection, ctx.projectionParams)
    const globe = cache.get(boundary, 'geodesic', {})
    const areas = {
      groundArea: globe.area,
      groundPerimeter: globe.perimeter,
      officialArea: { land: boundary.landArea, water: boundary.waterArea },
    }
    const r = scorer(measured, ctx.params)
    if ('unavailable' in r)
      return {
        state: boundary.state,
        score: null,
        unavailable: r.unavailable,
        details: {},
        ...areas,
      }
    return {
      state: boundary.state,
      score: r.score,
      details: r.details,
      center: measured.center,
      box: r.box?.shape,
      ...areas,
    }
  })
}
