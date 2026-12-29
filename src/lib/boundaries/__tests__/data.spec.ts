/**
 * Checks against the committed boundary files in public/data. If these fail after regenerating
 * the data, something about the source or the pipeline changed.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { geoArea } from 'd3-geo'
import { STATES } from '../../states'
import { countPositions, longitudeRange } from '../normalize'
import {
  CALCULATION_MAX_SEGMENT_DEGREES,
  parseBoundaries,
  parseBoundarySet,
  type BoundaryTopology,
} from '../parse'
import { BOUNDARY_SETS, BOUNDARY_SOURCE } from '../source'
import type { BoundaryId, StateBoundary } from '../../types'

const EARTH_RADIUS_M = 6_371_008.8

const load = (path: string): BoundaryTopology =>
  JSON.parse(readFileSync(join(process.cwd(), 'public', path), 'utf8'))

const calc = parseBoundaries(load(BOUNDARY_SOURCE.calculation.path), {
  maxSegmentDegrees: CALCULATION_MAX_SEGMENT_DEGREES,
})
const display = parseBoundaries(load(BOUNDARY_SOURCE.display.path))

describe.each([
  ['calculation', calc],
  ['display', display],
])('%s boundaries', (_, boundaries) => {
  it('contains exactly the 50 states in STATES order', () => {
    expect(boundaries.map((b) => b.state.code)).toEqual(STATES.map((s) => s.code))
  })

  it('has rings oriented for d3 (every state smaller than a hemisphere)', () => {
    const bad = boundaries
      .filter((b) => geoArea(b.geometry) >= 2 * Math.PI)
      .map((b) => b.state.code)
    expect(bad).toEqual([])
  })

  it('keeps every state within 180° of longitude', () => {
    const bad = boundaries
      .filter((b) => {
        const [min, max] = longitudeRange(b.geometry)
        return max - min >= 180
      })
      .map((b) => b.state.code)
    expect(bad).toEqual([])
  })
})

describe('calculation boundaries', () => {
  it('measure an area within 2% of Census land area, or between land and land + water', () => {
    // Cartographic files clip at the coastline but keep most inland water, so the measured area
    // lands between ALAND and ALAND + AWATER, give or take generalization.
    const bad = calc
      .map((b) => ({
        code: b.state.code,
        ratio: (geoArea(b.geometry) * EARTH_RADIUS_M ** 2) / b.landArea,
        max: 1 + b.waterArea / b.landArea,
      }))
      .filter(({ ratio, max }) => ratio < 0.98 || ratio > max * 1.02)
    expect(bad).toEqual([])
  })

  it('unwraps Alaska to one side of the antimeridian', () => {
    const ak = calc.find((b) => b.state.code === 'AK')!
    const [min, max] = longitudeRange(ak.geometry)
    expect(min).toBeLessThan(-180)
    expect(max).toBeLessThan(-129)
  })

  it('stays within the ~10⁶-point budget after densifying', () => {
    const total = calc.reduce((n, b) => n + countPositions(b.geometry), 0)
    expect(total).toBeLessThan(500_000)
  })
})

describe('boundary sets', () => {
  const sets = Object.fromEntries(
    BOUNDARY_SETS.map((set) => [set.id, parseBoundarySet(set, load(set.calculationPath))]),
  ) as Record<BoundaryId, StateBoundary[]>
  const km2 = (id: BoundaryId, code: string) =>
    (geoArea(sets[id].find((b) => b.state.code === code)!.geometry) * EARTH_RADIUS_M ** 2) / 1e6
  const parts = (id: BoundaryId, code: string) =>
    sets[id].find((b) => b.state.code === code)!.geometry.coordinates.length

  it('each has the 50 states, with rings oriented for d3', () => {
    for (const id of BOUNDARY_SETS.map((s) => s.id)) {
      expect(sets[id].map((b) => b.state.code)).toEqual(STATES.map((s) => s.code))
      expect(sets[id].filter((b) => geoArea(b.geometry) >= 2 * Math.PI)).toEqual([])
    }
  })

  it('adds the Great Lakes to the lakes set, and the sea too to the water set', () => {
    // Michigan: the Census's land plus water is 250,493 km².
    expect(km2('lakes', 'MI') / km2('land', 'MI')).toBeGreaterThan(1.6)
    expect(Math.abs(km2('lakes', 'MI') / 250_493 - 1)).toBeLessThan(0.01)
    expect(km2('water', 'MI')).toBeCloseTo(km2('lakes', 'MI'), -1)
    // Texas has no Great Lakes water, but 9 nautical miles of the Gulf.
    expect(km2('lakes', 'TX')).toBeCloseTo(km2('land', 'TX'), 0)
    expect(km2('water', 'TX') - km2('land', 'TX')).toBeGreaterThan(5_000)
    // An inland state without Great Lakes is the same in every set.
    for (const id of ['water', 'lakes'] as const)
      expect(km2(id, 'CO')).toBeCloseTo(km2('land', 'CO'), 0)
  })

  it('keeps each state’s largest piece for the mainland, and its exceptions', () => {
    expect(parts('land', 'RI')).toBeGreaterThan(1)
    expect(parts('mainland', 'RI')).toBe(1)
    expect(parts('mainland', 'AK')).toBe(1)
    expect(parts('mainland', 'MI')).toBe(2)
    expect(parts('mainland', 'HI')).toBe(8)
    // Long Island is joined to the rest of New York in the land file, so it stays.
    expect(km2('mainland', 'NY')).toBeGreaterThan(0.99 * km2('land', 'NY'))
  })
})
