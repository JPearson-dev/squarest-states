import { describe, expect, it } from 'vitest'
import { METRICS, computeMetric, defaultParams } from '../metrics'
import { STATES } from '../states'
import type { StateBoundary } from '../types'

const boundaries: StateBoundary[] = STATES.map((state) => ({
  state,
  geometry: { type: 'MultiPolygon', coordinates: [] },
  landArea: 0,
  waterArea: 0,
}))

describe('computeMetric (stub)', () => {
  it('returns one result per state for every metric', () => {
    for (const m of METRICS) {
      const out = computeMetric(m.id, boundaries, {
        projection: 'mercator',
        params: defaultParams(m),
      })
      expect(out).toHaveLength(STATES.length)
    }
  })

  it('is deterministic for identical inputs', () => {
    const ctx = { projection: 'geodesic' as const, params: { allowRotation: true } }
    expect(computeMetric('aspect-ratio', boundaries, ctx)).toEqual(
      computeMetric('aspect-ratio', boundaries, ctx),
    )
  })
})
