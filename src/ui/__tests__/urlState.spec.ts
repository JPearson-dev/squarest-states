import { describe, expect, it } from 'vitest'
import { readState, writeState } from '../urlState'
import { exactArea, exactLength, formatArea, formatBox, formatLength, summarize } from '../format'

describe('URL state', () => {
  it('uses defaults for an empty query, and writes nothing for defaults', () => {
    const s = readState(new URLSearchParams())
    expect(s.metricId).toBe('aspect-ratio')
    expect(s.projection).toBe('geodesic')
    expect(writeState(s).toString()).toBe('')
  })

  it('round-trips metric, projection and their options', () => {
    const q = new URLSearchParams(
      'metric=bbox-fill&orientation=rotated&boxShape=square&projection=equirectangular&standardParallel=centroid&show=all&units=us&state=ut',
    )
    const s = readState(q)
    expect(s).toMatchObject({
      metricId: 'bbox-fill',
      projection: 'equirectangular',
      params: { orientation: 'rotated', boxShape: 'square' },
      projectionParams: { standardParallel: 'centroid' },
      limit: 0,
      units: 'us',
      selected: 'UT',
    })
    expect(readState(writeState(s))).toEqual(s)
  })

  it('ignores unknown and invalid values', () => {
    const s = readState(
      new URLSearchParams('metric=nope&projection=bad&boxShape=circle&show=7&units=x&state=ZZ'),
    )
    expect(s).toEqual(readState(new URLSearchParams()))
  })
})

describe('formatting', () => {
  it('formats box size and area in either unit system', () => {
    expect(formatBox(600_000, 450_000, 'metric')).toBe('600 × 450 km')
    // Lengths: whole units or 3 significant figures, whichever is more precise. Areas: 3 figures.
    expect(formatLength(1609.344 * 1909.6, 'us')).toBe('1,910 mi')
    expect(formatLength(1609.344 * 1908.4, 'us')).toBe('1,908 mi')
    expect(formatLength(61_940, 'metric')).toBe('61.9 km')
    expect(formatArea(1609.344 ** 2 * 583_412, 'us')).toBe('583,000 mi²')
    expect(exactLength(61_943.7, 'metric')).toBe('61.94 km')
    expect(exactArea(1609.344 ** 2 * 583_412.4, 'us')).toBe('583,412 mi²')
    expect(summarize({ boxWidth: 1609.344 * 380, boxHeight: 1609.344 * 280 }, 'us')).toBe(
      '380 × 280 mi',
    )
    expect(summarize({ perimeter: 2_000_000, area: 1e11 }, 'metric')).toBe(
      'border 2,000 km · 100,000 km²',
    )
  })
})
