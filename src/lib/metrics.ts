import { MeasureCache, type Measured, type MeasuredBox } from './measure'
import type {
  ComputeContext,
  Metric,
  MetricId,
  MetricResult,
  Param,
  ParamValues,
  ResultDetails,
  StateBoundary,
} from './types'

const ORIENTATION_PARAM: Param = {
  kind: 'choice',
  key: 'orientation',
  label: 'Box orientation',
  options: [
    {
      value: 'aligned',
      label: 'Aligned to the map',
      hint: "Sides run along the map's horizontal and vertical directions.",
    },
    {
      value: 'rotated',
      label: 'Any angle (smallest area)',
      hint: 'Turned to whichever angle gives the box the smallest area on this map (on the globe, in 3D).',
    },
  ],
  default: 'aligned',
}
const rotated = (p: ParamValues) => p.orientation === 'rotated'

const BOX_SHAPE_PARAM: Param = {
  kind: 'choice',
  key: 'boxShape',
  label: 'Box shape',
  options: [
    { value: 'rectangle', label: 'Rectangle' },
    { value: 'square', label: 'Square' },
  ],
  default: 'rectangle',
}

const BORDER_SCORING_PARAM: Param = {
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
      'min(width, height) / max(width, height) of the bounding box. 1 = equal width and height.',
    higherIsBetter: true,
    params: [ORIENTATION_PARAM],
  },
  {
    id: 'bbox-fill',
    name: 'Bounding box fill',
    description: 'Area of the state divided by the area of its bounding box. 1 = fills it exactly.',
    higherIsBetter: true,
    params: [BOX_SHAPE_PARAM, ORIENTATION_PARAM],
  },
  {
    id: 'border-vs-square',
    name: 'Border length vs. ideal square',
    description:
      'Border length compared with 4·√area, the border of a square with the same area. Distance: |border − 4√A| / 4√A (0 is best). Ratio: border / 4√A (lower is better; a circle scores ≈ 0.886). Very sensitive to coastline detail.',
    higherIsBetter: false,
    params: [BORDER_SCORING_PARAM],
  },
  {
    id: 'bbox-border-vs-square',
    name: 'Bounding box perimeter vs. ideal square',
    description:
      '(2·width + 2·height − 4·√area) / 4·√area for the bounding box. 0 = a perfect square with no gaps.',
    higherIsBetter: false,
    params: [ORIENTATION_PARAM],
  },
]

export function getMetric(id: MetricId): Metric {
  const m = METRICS.find((m) => m.id === id)
  if (!m) throw new Error(`Unknown metric: ${id}`)
  return m
}

export function defaultParams(metric: Metric): ParamValues {
  return Object.fromEntries(metric.params.map((p) => [p.key, p.default]))
}

type Scored = { score: number; details: ResultDetails; box?: MeasuredBox } | { unavailable: string }

const boxDetails = (b: MeasuredBox): ResultDetails => ({ boxWidth: b.width, boxHeight: b.height })

const SCORERS: Record<MetricId, (m: Measured, params: ParamValues) => Scored> = {
  'aspect-ratio': (m, p) => {
    const b = m.box(rotated(p), false)
    if ('unavailable' in b) return b
    return {
      score: Math.min(b.width, b.height) / Math.max(b.width, b.height),
      details: { area: m.area, ...boxDetails(b) },
      box: b,
    }
  },
  'bbox-fill': (m, p) => {
    const b = m.box(rotated(p), p.boxShape === 'square')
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
    const b = m.box(rotated(p), false)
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
      return { state: boundary.state, score: null, unavailable: r.unavailable, details: {}, ...areas }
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
