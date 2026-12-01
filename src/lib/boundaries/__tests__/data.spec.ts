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
import { CALCULATION_MAX_SEGMENT_DEGREES, parseBoundaries, type BoundaryTopology } from '../parse'
import { BOUNDARY_SOURCE } from '../source'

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
