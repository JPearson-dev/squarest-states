import { describe, expect, it } from 'vitest'
import { readState, writeState } from '../urlState'
import {
  exactArea,
  exactLength,
  formatArea,
  formatBox,
  formatLength,
  formatScore,
  summarize,
  summaryMapLegend,
} from '../format'
import { METRICS } from '@/lib'

describe('URL state', () => {
  it('uses defaults for an empty query, and writes nothing for defaults', () => {
    const s = readState(new URLSearchParams())
    expect(s.metricId).toBe('aspect-ratio')
    expect(s.projection).toBe('ellipsoid')
    expect(writeState(s).toString()).toBe('')
  })

  it('round-trips options by their public names, with metric and projection from the path', () => {
    const q = new URLSearchParams(
      'orientation=any-angle&shape=square&standard-parallel=state-centroid&state=ut',
    )
    const s = readState(q, { metricId: 'bbox-fill', projection: 'equirectangular' })
    expect(s).toMatchObject({
      metricId: 'bbox-fill',
      projection: 'equirectangular',
      params: { orientation: 'rotated', boxShape: 'square' },
      projectionParams: { standardParallel: 'centroid' },
      selected: 'UT',
    })
    expect(writeState(s).toString()).toBe(
      'shape=square&orientation=any-angle&standard-parallel=state-centroid&state=UT',
    )
    expect(
      readState(writeState(s), { metricId: 'bbox-fill', projection: 'equirectangular' }),
    ).toEqual(s)
  })

  it('reads only public names: not the code’s keys, renamed values, or metric in the query', () => {
    const s = readState(
      new URLSearchParams('metric=bbox-fill&boxShape=square&orientation=rotated&box=widest-both'),
    )
    expect(s).toEqual(readState(new URLSearchParams()))
  })

  it('leaves out options not in effect: 3D-only box types on flat maps, hidden options', () => {
    const s = readState(new URLSearchParams('box=trapezoid&shape=square'), {
      metricId: 'bbox-fill',
    })
    // In 3D the trapezoid applies, and the box shape (square or rectangle) is hidden for it.
    expect(writeState(s).get('box')).toBe('trapezoid')
    expect(writeState(s).has('shape')).toBe(false)
    // On a flat map the trapezoid counts as the bounding box, the default, and the shape is shown.
    const flat = writeState({ ...s, projection: 'local' })
    expect(flat.has('box')).toBe(false)
    expect(flat.get('shape')).toBe('square')
  })

  it('writes renamed values by their public names', () => {
    const s = readState(new URLSearchParams('box=widest-tallest&score=long-crossing'))
    expect(s.params.boxType).toBe('widest-both')
    expect(writeState(s).get('box')).toBe('widest-tallest')
    const d = readState(new URLSearchParams('score=long-crossing'), { metricId: 'diagonal-test' })
    expect(d.params.diagonalScore).toBe('longCrossing')
    expect(writeState(d).toString()).toBe('score=long-crossing')
  })

  it('ignores unknown and invalid values', () => {
    const s = readState(new URLSearchParams('metric=nope&projection=bad&shape=circle&state=ZZ'))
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

describe('formatScore', () => {
  it('shows ratios to 3 decimals, or 4 in details', () => {
    expect(formatScore(0.91944, {})).toBe('0.919')
    expect(formatScore(0.91944, {}, 'detail')).toBe('0.9194')
  })

  it('shows shares as percents with as many digits after the point, less two', () => {
    expect(formatScore(0.73519, { percent: true })).toBe('73.5%')
    expect(formatScore(0.73519, { percent: true }, 'detail')).toBe('73.52%')
  })

  it('uses a percent for fill only', () => {
    expect(METRICS.filter((m) => m.percent).map((m) => m.id)).toEqual(['bbox-fill'])
  })
})

describe('summaryMapLegend', () => {
  const box = { boxWidth: 1, boxHeight: 2, area: 3 }
  it('names just the marked quantities', () => {
    expect(summaryMapLegend(box, new Set(['boxWidth', 'boxHeight', 'area']))).toBe(
      'Box width, box height and area are measured on this flat map, not on the globe.',
    )
    expect(summaryMapLegend(box, new Set(['boxWidth']))).toBe(
      'Box width is measured on this flat map, not on the globe.',
    )
    expect(
      summaryMapLegend({ longLine: 1, shortLine: 1 }, new Set(['longLine', 'shortLine'])),
    ).toBe('Line lengths are measured on this flat map, not on the globe.')
    expect(summaryMapLegend({ perimeter: 1, area: 2 }, new Set(['perimeter', 'area']))).toBe(
      'Border length and area are measured on this flat map, not on the globe.',
    )
  })

  it('is empty when nothing shown is marked', () => {
    expect(summaryMapLegend(box, new Set())).toBe('')
    expect(summaryMapLegend({ area: 1 }, new Set(['boxWidth']))).toBe('')
  })
})
