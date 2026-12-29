import { describe, expect, it } from 'vitest'
import { areaKind, mapQuantities } from '@/lib'
import { areaNote, mapAreaSummary } from '../areaNote'
import { detailRows, summarize } from '../format'

const KM2 = 1e6
const official = { land: 140_000 * KM2, water: 10_000 * KM2 }

describe('areas', () => {
  it('classifies projections by what their areas mean', () => {
    expect(areaKind('geodesic', {})).toBe('ground')
    expect(areaKind('albers', {})).toBe('ground')
    expect(areaKind('mercator', {})).toBe('map')
    expect(areaKind('equirectangular', {})).toBe('map')
    expect(areaKind('equirectangular', { standardParallel: 'centroid' })).toBe('near-ground')
  })

  it('labels map areas in the list summary', () => {
    expect(summarize({ area: 300_000 * KM2 }, 'metric', new Set(['area']))).toBe(
      '300,000 km² (map)',
    )
    expect(summarize({ area: 300_000 * KM2 }, 'metric')).toBe('300,000 km²')
  })

  it('shows calculated and Census areas in the area tip', () => {
    const [row] = detailRows({ area: 145_000.4 * KM2 }, 'metric', { kind: 'ground', official })
    expect(row).toMatchObject({ label: 'Area', value: '145,000 km²' })
    expect(row!.exact).toBe(
      'Calculated: 145,000 km²\nCensus land: 140,000 km²\nCensus land + water: 150,000 km²',
    )
  })

  it('labels a map area and follows it with the area on the globe', () => {
    const rows = detailRows(
      { area: 290_000 * KM2, boxWidth: 1000e3, boxHeight: 500e3 },
      'metric',
      { kind: 'map', ground: 145_000 * KM2, official },
      mapQuantities('equirectangular', {}),
    )
    expect(rows.map((r) => [r.label, r.map])).toEqual([
      ['Box width', true],
      ['Box height', false],
      ['Area', true],
      ['Area on the globe', false],
    ])
    expect(rows[0]!.exact).toBe('1,000 km on the map')
    rows.splice(0, 2)
    expect(rows[0]).toMatchObject({
      map: true,
      exact: '290,000 km² on the map\n2.00× the area on the globe',
    })
    expect(rows[1]!.exact).toMatch(/^Calculated: 145,000 km²\nCensus land/)
  })

  it('says the ideal square is flat', () => {
    const [row] = detailRows({ idealPerimeter: 1200e3 }, 'metric')
    expect(row!.exact).toBe(
      "1,200 km\nA flat (2D) square with the state's area: $4\\sqrt{\\text{area}}$",
    )
    const [mapRow] = detailRows(
      { idealPerimeter: 1200e3 },
      'metric',
      undefined,
      new Set(['idealPerimeter']),
    )
    expect(mapRow!.exact).toBe(
      "1,200 km on the map\nA flat (2D) square with the state's area: $4\\sqrt{\\text{area}}$",
    )
  })

  it('lists map values per projection', () => {
    expect([...mapQuantities('mercator', {})]).toContain('boxHeight')
    expect([...mapQuantities('equirectangular', {})]).not.toContain('boxHeight')
    expect([...mapQuantities('equirectangular', {}, true)]).toContain('boxHeight')
    // Centred equirectangular measures box sides along real lines; its borders (and the diagonal
    // test's lines, which run in any direction) are map lengths.
    expect([...mapQuantities('equirectangular', { standardParallel: 'centroid' })].sort()).toEqual([
      'boxPerimeter',
      'longLine',
      'perimeter',
      'shortLine',
    ])
    // Equal-area maps: true areas, map lengths.
    expect([...mapQuantities('local', {})]).not.toContain('area')
    expect([...mapQuantities('albers', {})]).toContain('boxWidth')
    expect(mapQuantities('geodesic', {}).size).toBe(0)
  })

  it('summarizes the range of map-area factors', () => {
    const r = (name: string, area: number) => ({
      state: { code: name, name },
      score: 1,
      details: { area },
      groundArea: 1,
    })
    const results = [r('Hawaii', 1.14), r('Alaska', 5.41), r('Ohio', 1.72)]
    expect(mapAreaSummary(results, 'mercator')).toMatch(/^Lengths and areas/)
    expect(mapAreaSummary(results, 'mercator')).toMatch(/1\.1× \(Hawaii\) to 5\.4× \(Alaska\)/)
    expect(mapAreaSummary(results, 'equirectangular')).toMatch(
      /box heights unless the box is rotated/,
    )
    expect(mapAreaSummary([], 'mercator')).not.toMatch(/×/)
  })

  it('explains map areas in the detail view', () => {
    const note = areaNote({ details: { area: 2 }, groundArea: 1, officialArea: official }, 'map')
    expect(note).toMatch(/2\.00× the area on the globe/)
    expect(note).toMatch(/Census land area/)
    expect(areaNote({ details: {} }, 'ground')).toBe('')
  })

  it('compares the area with the Census figures to suit the boundaries', () => {
    const r = { details: { area: 2 }, groundArea: 2, officialArea: { land: 1, water: 1 } }
    expect(areaNote(r, 'ground')).toBe(areaNote(r, 'ground', 'land'))
    expect(areaNote(r, 'ground', 'land')).toMatch(/mostly not coastal or Great Lakes water/)
    expect(areaNote(r, 'ground', 'lakes')).toMatch(/part of the Great Lakes but mostly not coastal/)
    expect(areaNote(r, 'ground', 'water')).toMatch(/close to the Census land-plus-water area/)
    expect(areaNote(r, 'ground', 'mainland')).toMatch(/below the Census land area/)
  })
})

describe('diagonal test tips', () => {
  // Long 800 km, short 600 km; the short line crosses 40 km from the long line's midpoint.
  const d = {
    longLine: 800e3,
    shortLine: 600e3,
    diagonalLengths: 0.75,
    longCrossing: 0.9,
    shortCrossing: 0,
    diagonalAverage: 1.65 / 3,
  }
  const tip = (key: string, map?: Set<string>) =>
    detailRows(d, 'metric', undefined, map as never).find((r) => r.key === key)!.exact

  it('shows each part as a calculation with the lengths it comes from, typeset', () => {
    expect(tip('diagonalLengths')).toBe(
      '$0.750000 = \\dfrac{600\\text{ km}}{800\\text{ km}}$\nShort line ÷ long line',
    )
    expect(tip('longCrossing')).toBe(
      "$0.900000 = 1 - \\dfrac{2 \\times 40\\text{ km}}{800\\text{ km}}$\nThe short line crosses 40 km from the long line's midpoint; 800 km is the long line's full length",
    )
    expect(tip('shortCrossing')).toContain('stops before reaching the long line')
    expect(tip('diagonalAverage')).toBe(
      '$0.550000 = \\dfrac{0.750000 + 0.900000 + 0.000000}{3}$\nThe arithmetic mean of the three parts',
    )
  })

  it('keeps thousands separators from spacing out in the math', () => {
    const rows = detailRows({ ...d, longLine: 1_234_000, shortLine: 1_000_000 }, 'metric')
    expect(rows.find((r) => r.key === 'diagonalLengths')!.exact).toContain('1{,}234\\text{ km}')
  })

  it('says the lengths are on the map on flat maps', () => {
    expect(tip('diagonalLengths', new Set(['longLine', 'shortLine']))).toMatch(
      /\nLengths on the map$/,
    )
  })
})
