import { describe, expect, it } from 'vitest'
import { METRICS, computeMetric, defaultParams } from '../metrics'
import { STATES } from '../states'

describe('computeMetric (stub)', () => {
  it('returns one result per state for every metric', () => {
    for (const m of METRICS) {
      const out = computeMetric(m.id, { projection: 'mercator', params: defaultParams(m) })
      expect(out).toHaveLength(STATES.length)
    }
  })

  it('is deterministic for identical inputs', () => {
    const ctx = { projection: 'geodesic' as const, params: { allowRotation: true } }
    expect(computeMetric('aspect-ratio', ctx)).toEqual(computeMetric('aspect-ratio', ctx))
  })
})
