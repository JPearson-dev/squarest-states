import { diagonalParts } from './geometry'
import { METRIC_NAMES } from './metricNames'
import { MeasureCache, type BoxSpec, type Measured, type MeasuredBox } from './measure'
import { isGlobe } from './projections'
import type {
  BoxType,
  ComputeContext,
  Metric,
  MetricId,
  MetricResult,
  Param,
  ParamContext,
  ParamValues,
  ProjectionId,
  ResultBox,
  ResultDetails,
  StateBoundary,
  WidestType,
} from './types'

const is3D = ({ projection }: ParamContext) => isGlobe(projection)
const GREAT_CIRCLE_TYPES: readonly BoxType[] = [
  'rectangle',
  'parallelogram',
  'trapezoid',
  'saccheri',
]
export const isWidest = (t: BoxType): t is WidestType => t === 'widest' || t === 'widest-both'

/** An option's name where it's shown. */
export const optionLabel = (
  o: Extract<Param, { kind: 'choice' }>['options'][number],
  ctx: ParamContext,
) => (typeof o.label === 'function' ? o.label(ctx) : o.label)

/** A choice's options that apply here. */
export const availableOptions = (p: Extract<Param, { kind: 'choice' }>, ctx: ParamContext) =>
  p.options.filter((o) => o.available?.(ctx) ?? true)

/**
 * Every combination of a group's options that the UI can show, without duplicates: hidden
 * options keep their default, and choices offer only the options available here.
 */
export function paramCombinations(defs: readonly Param[], projection: ProjectionId): ParamValues[] {
  let combos: ParamValues[] = [{}]
  for (const def of defs) {
    const next: ParamValues[] = []
    for (const values of combos) {
      const ctx = { projection, values }
      const choices =
        def.visible && !def.visible(ctx)
          ? [def.default]
          : def.kind === 'boolean'
            ? [false, true]
            : availableOptions(def, ctx).map((o) => o.value)
      for (const v of choices) next.push({ ...values, [def.key]: v })
    }
    combos = next
  }
  return combos
}

/** A choice's value in effect here: the chosen one if it applies, else the default. */
/** A metric's formula with these options, if it shows one (see `Metric.formula`). */
export function metricFormula(m: Metric, ctx: ParamContext): string | undefined {
  return typeof m.formula === 'function' ? m.formula(ctx) : m.formula
}

export function choiceValue(p: Extract<Param, { kind: 'choice' }>, ctx: ParamContext): string {
  const v = ctx.values[p.key]
  return availableOptions(p, ctx).some((o) => o.value === v) ? (v as string) : p.default
}

/** The box type in effect: 3D-only types count as the bounding box on flat maps. */
const typeOf = ({ projection, values }: ParamContext): BoxType => {
  const t = (values.boxType as BoxType | undefined) ?? 'bounds'
  return !isGlobe(projection) && GREAT_CIRCLE_TYPES.includes(t) ? 'bounds' : t
}
/** Squares are only defined for boxes with two mirror axes, and not for widest boxes. */
const squareAllowed = (ctx: ParamContext) => {
  const t = typeOf(ctx)
  return t === 'bounds' || t === 'rectangle'
}

/** What the great-circle types' sides are: on the ellipsoid they're measured as its geodesics. */
const sideLines = (ctx: ParamContext) =>
  ctx.projection === 'ellipsoid' ? 'Geodesics' : 'Great circles'
/**
 * On the ellipsoid, great-circle boxes are found on the sphere and measured between the same
 * corners (see `EllipsoidMeasured`), so what's equal on the sphere is only nearly equal: by up to
 * 0.57° and 0.5% for turned boxes (Florida, Texas), 0.09° aligned.
 */
const foundOnSphere = (ctx: ParamContext) =>
  ctx.projection === 'ellipsoid'
    ? ' Found as this shape on the sphere, then measured on the ellipsoid, where its equal angles and sides can differ by up to about 0.6° and 0.5%.'
    : ''

/**
 * The kind of box. Named "Box shape" when it's the only box control shown, and "Box type" beside
 * "Box proportions" (rectangle or square), so neither name could be read as the other. Shown
 * wherever it has more than one option: great-circle types are 3D only, and which widest types
 * a metric offers depends on what it measures (`widest`: none, width only, or `both` too).
 */
const boxTypeParam = (withProportions: boolean, widest: 'none' | 'width' | 'both'): Param => {
  /**
   * Aspect ratio (the only metric offering both widest types) ranks widest boxes turned to any
   * angle very differently when the outline is simplified; see DECISIONS.md, "Sensitivity check".
   * Fill with the same boxes doesn't, so the warning is only added here.
   */
  const fragile = (ctx: ParamContext) =>
    widest === 'both' && rotated(ctx.values) ? ` ${TURNED_WIDEST_WARNING}` : ''
  const p: Param = {
    kind: 'choice',
    key: 'boxType',
    label: (ctx) => (withProportions && squareAllowed(ctx) ? 'Box type' : 'Box shape'),
    visible: (ctx) => availableOptions(p as Extract<Param, { kind: 'choice' }>, ctx).length > 1,
    options: [
      {
        value: 'bounds',
        label: (ctx) => (is3D(ctx) ? 'Latitude and longitude lines' : 'Bounding box'),
        hint: (ctx) =>
          is3D(ctx)
            ? 'Four right angles. Two sides are meridians; the other two curve along parallels.'
            : 'The smallest box around the state on this map.',
      },
      {
        value: 'rectangle',
        label: (ctx) => `${sideLines(ctx)}, four equal angles`,
        hint: (ctx) =>
          `A ${ctx.projection === 'ellipsoid' ? 'rectangle of geodesics' : 'spherical rectangle'}: four equal angles that are slightly over 90°, and two lines of symmetry.${foundOnSphere(ctx)}`,
        available: is3D,
      },
      {
        value: 'parallelogram',
        label: (ctx) => `${sideLines(ctx)}, opposite angles equal`,
        hint: (ctx) =>
          `A ${ctx.projection === 'ellipsoid' ? 'parallelogram of geodesics' : 'spherical parallelogram'}: symmetric through its center, with angles free to lean.${foundOnSphere(ctx)}`,
        available: is3D,
      },
      {
        value: 'trapezoid',
        label: (ctx) => `${sideLines(ctx)}, one line of symmetry`,
        hint: (ctx) =>
          `An isosceles trapezoid: two bases, equal legs, and equal angles at each base.${foundOnSphere(ctx)}`,
        available: is3D,
      },
      {
        value: 'saccheri',
        label: (ctx) => `${sideLines(ctx)}, two right angles`,
        hint: (ctx) =>
          `A Saccheri quadrilateral: right angles along its base, and two equal angles over 90° opposite it.${foundOnSphere(ctx)}`,
        available: is3D,
      },
      ...(widest === 'none'
        ? []
        : [
            {
              value: 'widest',
              label: 'Widest at one latitude',
              hint: (ctx: ParamContext) =>
                (is3D(ctx)
                  ? 'Width is the widest distance along a single parallel between the state’s outermost land; height is its full north–south extent. The box is a band that wide, as straight as it can be while holding the whole state.'
                  : 'Width is the widest straight line across a single row of this map between the state’s outermost land; height is its full extent at right angles. The box is a band that wide, as straight as it can be while holding the whole state.') +
                fragile(ctx),
            },
          ]),
      ...(widest === 'both'
        ? [
            {
              value: 'widest-both',
              label: 'Widest at one latitude, tallest at one longitude',
              hint: (ctx: ParamContext) =>
                (is3D(ctx)
                  ? 'Width is the widest distance along a single parallel between the state’s outermost land; height is the longest along a single meridian. Not a box: the two lines are drawn instead.'
                  : 'Width is the widest line across a single row of this map between the state’s outermost land; height is the longest down a single column. Not a box: the two lines are drawn instead.') +
                fragile(ctx),
            },
          ]
        : []),
    ],
    default: 'bounds',
  }
  return p
}

const TURNED_WIDEST_WARNING =
  'Turned to any angle, this ranking is sensitive to outline detail: a slightly simplified outline moves some states 30 places.'
/** For the diagonal test's crossing parts scored alone; see DECISIONS.md, "Sensitivity check". */
const crossingWarning = (places: string) =>
  `Scored alone, this part is sensitive to outline detail: a slightly simplified outline moves some states ${places} places.`

const ALIGNED_HINTS: Partial<Record<BoxType, string>> = {
  bounds: 'Sides follow the real lines of latitude and longitude.',
  rectangle: 'One line of symmetry runs along a meridian.',
  parallelogram: 'Two sides cross the meridian through its center at right angles.',
  trapezoid: 'Its line of symmetry runs along a meridian.',
  saccheri: 'Its line of symmetry runs along a meridian, with the base to the north or south.',
  widest: 'Rows follow the real parallels.',
  'widest-both': 'Rows follow the real parallels, columns the real meridians.',
}
const ROTATED_HINTS: Partial<Record<BoxType, string>> = {
  bounds:
    'Latitude and longitude lines drawn around whichever pole gives the box the smallest area on the globe.',
  rectangle: 'Turned to whichever angle gives the box the smallest area on the globe.',
  parallelogram:
    'Turned and leaned to whichever angles give the box the smallest area on the globe.',
  trapezoid: 'Turned and shaped to give the box the smallest area on the globe.',
  saccheri: 'Turned to whichever angle gives the box the smallest area on the globe.',
  widest:
    'Rows follow the parallels of a pole moved 90° from the state’s centroid, so they run nearly straight across it, turned to whichever direction gives the band the smallest area on the globe. Keeps the real pole if it does better.',
  'widest-both':
    'Rows and columns follow the parallels and meridians of a pole moved 90° from the state’s centroid, turned to whichever direction gives width × height its smallest value on the globe. Keeps the real pole if it does better.',
}

/**
 * Whether the box can turn. Lat/long and widest boxes turn by moving their pole, which has no
 * counterpart on the ellipsoid (see `EllipsoidMeasured`), so there they're only aligned.
 */
const canTurn = (ctx: ParamContext) => {
  const t = typeOf(ctx)
  return !(ctx.projection === 'ellipsoid' && (t === 'bounds' || isWidest(t)))
}

const ORIENTATION_PARAM: Param = {
  kind: 'choice',
  key: 'orientation',
  label: 'Box orientation',
  visible: canTurn,
  options: [
    {
      value: 'aligned',
      label: 'Aligned to the map',
      hint: (ctx) => {
        const t = typeOf(ctx)
        if (is3D(ctx)) return ALIGNED_HINTS[t] ?? ''
        return isWidest(t)
          ? "Rows run along the map's horizontal direction."
          : "Sides run along the map's horizontal and vertical directions."
      },
    },
    {
      value: 'rotated',
      label: 'Any angle (smallest area)',
      available: canTurn,
      hint: (ctx) => {
        const t = typeOf(ctx)
        if (is3D(ctx)) return ROTATED_HINTS[t] ?? ''
        return t === 'widest'
          ? 'Rows turned to whichever angle gives the band the smallest area on this map.'
          : t === 'widest-both'
            ? 'Rows and columns turned to whichever angle gives width × height its smallest value on this map.'
            : 'Turned to whichever angle gives the box the smallest area on this map.'
      },
    },
  ],
  default: 'aligned',
}
const rotated = (p: ParamValues) => p.orientation === 'rotated'

const BOX_TYPE_FILL = boxTypeParam(true, 'width')
const BOX_SHAPE_PARAM: Param = {
  kind: 'choice',
  key: 'boxShape',
  // Beside "Box type" wherever that's shown; see boxTypeParam.
  label: (ctx) => (BOX_TYPE_FILL.visible!(ctx) ? 'Box proportions' : 'Box shape'),
  visible: squareAllowed,
  options: [
    { value: 'rectangle', label: 'Rectangle' },
    {
      value: 'square',
      label: 'Square',
      // What "square" can mean differs by box: no box on a sphere has four equal sides and four
      // equal angles, so 3D squares match the box's width and height (see the box types).
      hint: (ctx) => {
        const sides = is3D(ctx) ? typeOf(ctx) : undefined
        if (sides === 'bounds')
          return 'Width along the middle parallel equals height along a meridian, as distances on the ground (equal degrees would make it narrow, since degrees of longitude shrink away from the equator).'
        if (sides === 'rectangle')
          return 'The two lines joining midpoints of opposite sides are the same length, so all four sides are equal too.'
        return 'Width and height equal on this map.'
      },
    },
  ],
  default: 'rectangle',
}

/** The diagonal test's score: the average of its three parts, or one of them. */
const DIAGONAL_SCORING_PARAM: Extract<Param, { kind: 'choice' }> = {
  kind: 'choice',
  key: 'diagonalScore',
  label: 'Score as',
  options: [
    {
      value: 'average',
      label: 'Average of the parts',
      hint: 'Each part is 0 to 1, with 1 for a square: the lengths compared, and how near each line crosses the other to its own midpoint. d is the distance from where the lines cross to that line’s midpoint.',
      formula: String.raw`\begin{aligned} \text{lengths} &= \frac{\text{short}}{\text{long}} \\ \text{crossing}_\text{long} &= 1 - \frac{2\,d}{\text{long}} \\ \text{crossing}_\text{short} &= \max\Big(0,\ 1 - \frac{2\,d}{\text{short}}\Big) \end{aligned}`,
    },
    {
      value: 'lengths',
      label: 'Lengths: short ÷ long',
      hint: 'How close the two lines are to the same length.',
      formula: String.raw`\frac{\text{short}}{\text{long}}`,
    },
    {
      value: 'longCrossing',
      label: 'Crossing on the long line',
      hint: `Where the short line crosses the long one: 1 at the long line’s midpoint, 0 at either end. d is the distance from the crossing to the long line’s midpoint. ${crossingWarning('30')}`,
      formula: String.raw`1 - \frac{2\,d}{\text{long}}`,
    },
    {
      value: 'shortCrossing',
      label: 'Crossing on the short line',
      hint: `Where the long line crosses the short one: 1 at the short line’s midpoint, 0 at either end or where the short line stops before reaching the long one. d is the distance from the crossing to the short line’s midpoint. ${crossingWarning('over 10')}`,
      formula: String.raw`\max\Big(0,\ 1 - \frac{2\,d}{\text{short}}\Big)`,
    },
  ],
  default: 'average',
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
    name: METRIC_NAMES['aspect-ratio'],
    description:
      'Ranks states by how close their bounding boxes are to equal width and height. 1 means they are exactly equal.',
    formula: String.raw`\frac{\min(\text{width}, \text{height})}{\max(\text{width}, \text{height})}`,
    higherIsBetter: true,
    params: [boxTypeParam(false, 'both'), ORIENTATION_PARAM],
  },
  {
    id: 'bbox-fill',
    name: METRIC_NAMES['bbox-fill'],
    description:
      'Ranks states by how well they fill their bounding boxes. 100% means a state fills its box exactly.',
    formula: String.raw`\frac{\text{state area}}{\text{bounding box area}}`,
    higherIsBetter: true,
    percent: true,
    params: [BOX_TYPE_FILL, BOX_SHAPE_PARAM, ORIENTATION_PARAM],
  },
  {
    id: 'diagonal-test',
    name: METRIC_NAMES['diagonal-test'],
    description:
      'Ranks states by how close their two “diagonals” come to a square’s, which are equal, at right angles, and cross at both midpoints. The long line joins the state’s two farthest points; the short line is the longest line at right angles to it. Three parts are scored from 0 to 1: the lengths compared, and how near each line crosses the other to its own midpoint. By default they are averaged. 1 is best.',
    // The parts are defined under "Score as", with the selected option; a single part's formula
    // is shown there alone.
    formula: (ctx) =>
      choiceValue(DIAGONAL_SCORING_PARAM, ctx) === 'average'
        ? String.raw`\frac{\text{lengths} + \text{crossing}_\text{long} + \text{crossing}_\text{short}}{3}`
        : undefined,
    higherIsBetter: true,
    params: [DIAGONAL_SCORING_PARAM],
  },
  {
    id: 'border-vs-square',
    name: METRIC_NAMES['border-vs-square'],
    description:
      'Ranks states by how close their border length is to the perimeter of a flat square with the state’s area. Very sensitive to coastline detail. Penalizes non-compactness, including spikes, wiggles, islands, and notches. This would benefit circles, more than squares, but there aren’t any states that are more compact than a square. 0 is best.',
    formula: String.raw`\frac{\lvert \text{border length} - 4\sqrt{\text{area}} \rvert}{4\sqrt{\text{area}}}`,
    higherIsBetter: false,
    // Scored as distance only: no state's border is shorter than its square's, so distance and
    // ratio rank the same. BORDER_SCORING_PARAM stays for metrics or shapes where they'd differ.
    params: [],
  },
  {
    id: 'bbox-border-vs-square',
    name: METRIC_NAMES['bbox-border-vs-square'],
    description:
      'Ranks states by how close their bounding box perimeter is to the perimeter of a flat square with the state’s area. 0 is best.',
    // On the globe a box's sides aren't all as long as its width and height (a lat/long box's
    // width is measured along its middle parallel, and the others' sides are great circles), so
    // its perimeter is measured directly.
    formula: ({ projection }) =>
      String.raw`\frac{\lvert ${isGlobe(projection) ? String.raw`\text{box perimeter}` : String.raw`2 \cdot \text{width} + 2 \cdot \text{height}`} - 4\sqrt{\text{area}} \rvert}{4\sqrt{\text{area}}}`,
    higherIsBetter: false,
    params: [boxTypeParam(false, 'none'), ORIENTATION_PARAM],
  },
]

/** A param's name where it's shown. */
export const paramLabel = (p: Param, ctx: ParamContext) =>
  typeof p.label === 'function' ? p.label(ctx) : p.label

/**
 * Whether a metric's boxes are lat/long boxes free to move their pole (the sphere, latitude and
 * longitude lines, any angle), which can give surprising shapes.
 */
export function movesPole(metric: Metric, projection: ProjectionId, params: ParamValues): boolean {
  return (
    metric.params.some((p) => p.key === 'boxType') &&
    projection === 'geodesic' &&
    typeOf({ projection, values: params }) === 'bounds' &&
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

type Scored =
  | {
      score: number
      details: ResultDetails
      box?: { shape: ResultBox }
      /** The detail the score is, where several are shown (see `MetricResult.ranked`). */
      ranked?: keyof ResultDetails
    }
  | { unavailable: string }

const boxDetails = (b: MeasuredBox): ResultDetails => ({ boxWidth: b.width, boxHeight: b.height })

/** The box a metric asks for under these options. */
const boxSpec = (p: ParamValues, square = false): BoxSpec => ({
  rotated: rotated(p),
  square,
  type: (p.boxType as BoxType | undefined) ?? 'bounds',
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
  'diagonal-test': (m, p) => {
    const d = m.diagonals()
    const parts = diagonalParts(d)
    const average = (parts.lengths + parts.longCrossing + parts.shortCrossing) / 3
    const chosen = p.diagonalScore as keyof typeof parts | 'average' | undefined
    const part = chosen && chosen !== 'average' && chosen in parts ? chosen : undefined
    const RANKED = {
      lengths: 'diagonalLengths',
      longCrossing: 'longCrossing',
      shortCrossing: 'shortCrossing',
    } as const
    return {
      score: part ? parts[part] : average,
      ranked: part ? RANKED[part] : 'diagonalAverage',
      details: {
        area: m.area,
        longLine: d.long,
        shortLine: d.short,
        diagonalLengths: parts.lengths,
        longCrossing: parts.longCrossing,
        shortCrossing: parts.shortCrossing,
        diagonalAverage: average,
      },
      box: d,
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
      ...(r.ranked && { ranked: r.ranked }),
      ...areas,
    }
  })
}
