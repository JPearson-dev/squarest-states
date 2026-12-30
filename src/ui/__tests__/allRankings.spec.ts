import { describe, expect, it } from 'vitest'
import { KEY_RANKINGS, rankingHref } from '../keyMetrics'
import {
  TABLE_VIEWS,
  briefHint,
  inFullTable,
  inSummaries,
  tableGroups,
  tableRankings,
} from '../allRankings'
import { readHref } from './readHref'

const view = (id: string) => TABLE_VIEWS.find((v) => v.id === id)!
const all = (id: string) => tableRankings(tableGroups(view(id)))

describe('inFullTable', () => {
  it('keeps the fragile options but not the surprising box types', () => {
    expect(inFullTable('diagonal-test', 'local', { diagonalScore: 'longCrossing' })).toBe(true)
    expect(
      inFullTable('aspect-ratio', 'albers', { boxType: 'widest', orientation: 'rotated' }),
    ).toBe(true)
    expect(
      inFullTable('aspect-ratio', 'geodesic', { boxType: 'bounds', orientation: 'rotated' }),
    ).toBe(false)
    expect(
      inFullTable('bbox-fill', 'geodesic', { boxType: 'trapezoid', orientation: 'aligned' }),
    ).toBe(false)
  })
})

describe('inSummaries', () => {
  it('leaves out what DECISIONS.md keeps out of summaries', () => {
    // A lat/long box at any angle moves the pole; the one-line-of-symmetry type.
    expect(
      inSummaries('aspect-ratio', 'geodesic', { boxType: 'bounds', orientation: 'rotated' }),
    ).toBe(false)
    expect(
      inSummaries('bbox-fill', 'geodesic', { boxType: 'trapezoid', orientation: 'aligned' }),
    ).toBe(false)
    // Aspect ratio with a widest box turned; fill with the same box stays.
    expect(
      inSummaries('aspect-ratio', 'albers', { boxType: 'widest', orientation: 'rotated' }),
    ).toBe(false)
    expect(
      inSummaries('aspect-ratio', 'albers', { boxType: 'widest-both', orientation: 'rotated' }),
    ).toBe(false)
    expect(inSummaries('bbox-fill', 'albers', { boxType: 'widest', orientation: 'rotated' })).toBe(
      true,
    )
    // The diagonal test by one crossing part; lengths alone stays.
    expect(inSummaries('diagonal-test', 'local', { diagonalScore: 'longCrossing' })).toBe(false)
    expect(inSummaries('diagonal-test', 'local', { diagonalScore: 'shortCrossing' })).toBe(false)
    expect(inSummaries('diagonal-test', 'local', { diagonalScore: 'lengths' })).toBe(true)
  })

  it('keeps a flat bounding box at any angle, whose pole stays put', () => {
    expect(
      inSummaries('aspect-ratio', 'albers', { boxType: 'bounds', orientation: 'rotated' }),
    ).toBe(true)
  })
})

describe('tableGroups', () => {
  it('has unique keys that are each ranking’s own URL', () => {
    for (const v of TABLE_VIEWS) {
      const rankings = all(v.id)
      expect(new Set(rankings.map((k) => k.key)).size).toBe(rankings.length)
      for (const k of rankings) {
        expect(k.key).toBe(rankingHref(k))
        const s = readHref(k.key)
        expect([s.metricId, s.projection]).toEqual([k.metricId, k.projection])
        expect(s.projectionParams).toEqual(k.projectionParams)
      }
    }
  })

  it('includes every key ranking on the ellipsoid', () => {
    const keys = new Set(all('ellipsoid').map((k) => k.key))
    for (const k of KEY_RANKINGS) expect(keys.has(rankingHref(k))).toBe(true)
  })

  it('heads rows by the first option where there are more, and names a lone row by its metric', () => {
    const groups = tableGroups(view('albers'))
    const border = groups.find((g) => g.metric.id === 'border-vs-square')!
    expect(border.subgroups).toEqual([
      { heading: undefined, rows: [expect.objectContaining({ label: border.metric.name })] },
    ])
    const fill = groups.find((g) => g.metric.id === 'bbox-fill')!
    expect(fill.subgroups.map((s) => s.heading)).toEqual(['Bounding box', 'Widest at one latitude'])
    const box = fill.subgroups[0]!.rows
    expect(box.map((r) => r.label)).toContain('Square · Aligned to the map')
    expect(box.map((r) => r.ranking.detail)).toContain('Bounding box · Square · Aligned to the map')
    // Only one option shown: no subheading.
    const perimeter = groups.find((g) => g.metric.id === 'bbox-border-vs-square')!
    expect(perimeter.subgroups.map((s) => s.heading)).toEqual([undefined])
  })

  it('shows the diagonal test’s parts but not the surprising box types', () => {
    const geo = all('geodesic')
    expect(geo.filter((k) => k.metricId === 'diagonal-test')).toHaveLength(4)
    expect(geo.some((k) => k.params.boxType === 'trapezoid')).toBe(false)
    expect(
      geo.some(
        (k) =>
          k.params.boxType === 'bounds' &&
          k.params.orientation === 'rotated' &&
          k.metricId !== 'bbox-fill',
      ),
    ).toBe(false)
  })

  it('gives each boundary set its own rankings, land territory matching the key rankings', () => {
    const land = all('ellipsoid').map((k) => k.key)
    const lakes = tableRankings(tableGroups(view('ellipsoid'), 'lakes'))
    expect(lakes.every((k) => k.boundary === 'lakes' && k.key.includes('/no-oceans/'))).toBe(true)
    expect(lakes.some((k) => land.includes(k.key))).toBe(false)
    expect(tableRankings(tableGroups(view('ellipsoid'), 'land')).map((k) => k.key)).toEqual(land)
  })

  it('offers no turned lat/long or widest boxes on the ellipsoid, where the pole can’t move', () => {
    const ell = all('ellipsoid')
    const turned = (k: (typeof ell)[number]) =>
      k.params.orientation === 'rotated' &&
      (k.params.boxType === 'bounds' || String(k.params.boxType).startsWith('widest'))
    expect(ell.some(turned)).toBe(false)
    expect(all('geodesic').some(turned)).toBe(true)
    // Great-circle boxes still turn.
    expect(ell.some((k) => k.params.orientation === 'rotated')).toBe(true)
    expect(inFullTable('bbox-fill', 'ellipsoid', { boxType: 'trapezoid' })).toBe(false)
  })

  it('tells the two equirectangular views apart', () => {
    const a = all('equirectangular').map((k) => k.key)
    const b = all('equirectangular-centroid').map((k) => k.key)
    expect(a.some((k) => b.includes(k))).toBe(false)
  })
})

describe('briefHint', () => {
  it('keeps about a line, and warnings apart', () => {
    expect(
      briefHint(
        'Four right angles. Two sides are meridians; the other two curve along parallels. A third.',
      ),
    ).toEqual({
      brief: 'Four right angles. Two sides are meridians; the other two curve along parallels.',
      warnings: [],
    })
    expect(
      briefHint(
        'Width is the widest distance along one parallel, long enough to fill a line. More. Turned, this is sensitive to outline detail: a lot.',
      ),
    ).toEqual({
      brief: 'Width is the widest distance along one parallel, long enough to fill a line.',
      warnings: ['Turned, this is sensitive to outline detail: a lot.'],
    })
  })

  it('puts warnings after every option’s description in the preview', () => {
    const k = all('local').find(
      (k) =>
        k.detail === 'Widest at one latitude · Any angle (smallest area)' &&
        k.metricId === 'aspect-ratio',
    )!
    expect(k.about).toMatch(
      /smallest area on this map\. Turned to any angle, this ranking is sensitive/,
    )
  })
})
