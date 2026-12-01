import { hashString, seededRandom } from './random'
import type {
  ComputeContext,
  Metric,
  MetricId,
  MetricResult,
  ParamValues,
  StateBoundary,
} from './types'

const ROTATION_PARAM = {
  kind: 'boolean',
  key: 'allowRotation',
  label: 'Allow bounding box to rotate (smallest-area box)',
  default: false,
} as const

export const METRICS: readonly Metric[] = [
  {
    id: 'aspect-ratio',
    name: 'Aspect ratio',
    description:
      'min(width, height) / max(width, height) of the bounding box. 1 = equal width and height.',
    higherIsBetter: true,
    params: [ROTATION_PARAM],
  },
  {
    id: 'bbox-fill',
    name: 'Bounding box fill',
    description: 'Area of the state divided by the area of its bounding box.',
    higherIsBetter: true,
    params: [
      ROTATION_PARAM,
      {
        kind: 'choice',
        key: 'boxShape',
        label: 'Box shape',
        options: [
          { value: 'rectangle', label: 'Rectangle' },
          { value: 'square', label: 'Square' },
        ],
        default: 'rectangle',
      },
    ],
  },
  {
    id: 'border-vs-square',
    name: 'Border length vs. ideal square',
    description:
      '|4·√area − border length| / (4·√area). 0 = border as long as a square of equal area.',
    higherIsBetter: false,
    params: [],
  },
  {
    id: 'bbox-border-vs-square',
    name: 'Bounding box perimeter vs. ideal square',
    description: '|4·√area − (2·width + 2·height)| / (4·√area).',
    higherIsBetter: false,
    params: [ROTATION_PARAM],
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

/**
 * Compute a metric for every state.
 *
 * STUB: returns seeded random scores (deterministic per metric + context) until
 * real geometry is wired in.
 */
export function computeMetric(
  id: MetricId,
  boundaries: readonly StateBoundary[],
  ctx: ComputeContext,
): MetricResult[] {
  const seedKey = JSON.stringify([id, ctx.projection, Object.entries(ctx.params).sort()])
  const rand = seededRandom(hashString(seedKey))
  return boundaries.map(({ state }) => ({
    state,
    score: rand(),
    details: {},
  }))
}
