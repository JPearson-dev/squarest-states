import { describe, expect, it } from 'vitest'
import {
  ellipsoidAngle,
  ellipsoidDistance,
  ellipsoidMidpoint,
  ellipsoidRingArea,
  latLongBoxArea,
  meridianHalfSpan,
  meridianLength,
  parallelLength,
  parallelSpan,
} from '../ellipsoid'

describe('WGS 84 measurements', () => {
  it('gives the textbook lengths of a degree', () => {
    // Latitude: 110,574 m at the equator, 111,694 m at the pole; longitude: 111,319 m at the
    // equator and 78,847 m at 45°.
    expect(meridianLength(-0.5, 0.5)).toBeCloseTo(110_574, -1)
    expect(meridianLength(89, 90)).toBeCloseTo(111_694, -1)
    expect(parallelLength(0, 1)).toBeCloseTo(111_319.5, 0)
    expect(parallelLength(45, 1)).toBeCloseTo(78_847, -1)
    expect(parallelSpan(45, parallelLength(45, 2.5))).toBeCloseTo(2.5, 12)
  })

  it('gives the ellipsoid’s whole surface, 510,065,622 km², from lat/long boxes', () => {
    expect(latLongBoxArea(-90, 90, 360) / 1e6).toBeCloseTo(510_065_622, -1)
    // A box's area matches a geodesic polygon densified along its parallels.
    const ring: [number, number][] = []
    for (let i = 0; i <= 200; i++) ring.push([-109 + (7 * i) / 200, 41])
    for (let i = 0; i <= 200; i++) ring.push([-102 - (7 * i) / 200, 37])
    ring.push(ring[0]!)
    expect(ellipsoidRingArea(ring) / latLongBoxArea(37, 41, 7)).toBeCloseTo(1, 5)
  })

  it('finds latitude spans for a meridian length', () => {
    const h = meridianHalfSpan(40, 500_000)
    expect(meridianLength(40 - h, 40 + h)).toBeCloseTo(500_000, 3)
  })

  it('measures geodesics, their midpoints and the angles between them', () => {
    const a: [number, number] = [-109, 37]
    const b: [number, number] = [-102, 41]
    const m = ellipsoidMidpoint(a, b)
    expect(ellipsoidDistance(a, m)).toBeCloseTo(ellipsoidDistance(a, b) / 2, 3)
    // North along a meridian and east along the geodesic leaving due east: a right angle.
    expect(ellipsoidAngle([-105, 41], [-105, 40], [-104.99, 40])).toBeCloseTo(90, 1)
  })
})
