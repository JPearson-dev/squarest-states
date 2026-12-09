import { geoArea, geoDistance } from 'd3-geo'
import { describe, expect, it } from 'vitest'
import { minSphericalRect, rectArea } from '../sphericalRect'

const RAD = Math.PI / 180

/**
 * Points of a known spherical rectangle: gnomonic half-sides `u`, `v` around [lon, lat] `c`, its
 * width axis turned `angle` from east toward south. Edges are sampled densely, plus a point inside.
 */
function rectPoints(c: [number, number], angle: number, u: number, v: number): [number, number][] {
  const [λ, φ] = [c[0] * RAD, c[1] * RAD]
  const C = [Math.cos(φ) * Math.cos(λ), Math.cos(φ) * Math.sin(λ), Math.sin(φ)]
  const E = [-Math.sin(λ), Math.cos(λ), 0]
  const N = [-Math.sin(φ) * Math.cos(λ), -Math.sin(φ) * Math.sin(λ), Math.cos(φ)]
  const e = E.map((x, i) => x * Math.cos(angle) - N[i]! * Math.sin(angle))
  const n = E.map((x, i) => x * Math.sin(angle) + N[i]! * Math.cos(angle))
  const at = (x: number, y: number): [number, number] => {
    const p = C.map((k, i) => k + x * e[i]! + y * n[i]!)
    const l = Math.hypot(...p)
    return [Math.atan2(p[1]!, p[0]!) / RAD, Math.asin(p[2]! / l) / RAD]
  }
  const pts: [number, number][] = [at(0.1 * u, -0.2 * v)]
  for (let i = 0; i <= 50; i++) {
    const t = -1 + (2 * i) / 50
    pts.push(at(t * u, -v), at(t * u, v), at(-u, t * v), at(u, t * v))
  }
  return pts
}

describe('minSphericalRect', () => {
  const center: [number, number] = [-100, 40]
  const u = Math.tan(4 * RAD)
  const v = Math.tan(1.5 * RAD)
  const r = minSphericalRect(rectPoints(center, 30 * RAD, u, v), [-99, 40.5])

  it('recovers a known spherical rectangle', () => {
    expect(r.width / RAD).toBeCloseTo(8, 3)
    expect(r.height / RAD).toBeCloseTo(3, 3)
    expect(r.angle / RAD).toBeCloseTo(30, 2)
    expect(geoDistance(r.center, center) / RAD).toBeLessThan(1e-4)
  })

  it('has four equal angles over 90°, set by its area', () => {
    expect(r.area).toBeCloseTo(rectArea(u, v), 9)
    expect(r.cornerAngle).toBeCloseTo(Math.PI / 2 + r.area / 4, 12)
    expect(r.cornerAngle).toBeGreaterThan(Math.PI / 2)
    // The ring is wound either way; d3 reads the wrong winding as the rest of the sphere.
    const ringArea = geoArea({ type: 'Polygon', coordinates: [r.ring] })
    expect(Math.min(ringArea, 4 * Math.PI - ringArea)).toBeCloseTo(r.area, 7)
  })

  it('has sides shorter than its middle lines', () => {
    expect(r.widthSide).toBeLessThan(r.width)
    expect(r.heightSide).toBeLessThan(r.height)
    expect(r.widthSide).toBeGreaterThan(r.width * 0.99)
  })

  it('reports the same box whichever axis is longer', () => {
    const turned = minSphericalRect(rectPoints(center, 120 * RAD, u, v), center)
    expect(turned.width / RAD).toBeCloseTo(3, 3)
    expect(turned.height / RAD).toBeCloseTo(8, 3)
    expect(turned.angle / RAD).toBeCloseTo(30, 2)
  })

  it('takes the side closer to east–west as the width', () => {
    const steep = minSphericalRect(rectPoints(center, 60 * RAD, u, v), center)
    expect(steep.width / RAD).toBeCloseTo(3, 3)
    expect(steep.height / RAD).toBeCloseTo(8, 3)
    expect(steep.angle / RAD).toBeCloseTo(-30, 2)
  })

  it('finds a square around a diamond', () => {
    // A small square turned 45°: the best square is turned with it.
    const diamond = rectPoints(center, 45 * RAD, Math.tan(2 * RAD), Math.tan(2 * RAD))
    const s = minSphericalRect(diamond, center, true)
    expect(s.width).toBeCloseTo(s.height, 12)
    expect(s.width / RAD).toBeCloseTo(4, 3)
    expect(s.area).toBeCloseTo(rectArea(Math.tan(2 * RAD), Math.tan(2 * RAD)), 9)
  })
})
