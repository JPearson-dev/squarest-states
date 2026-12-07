import { describe, expect, it } from 'vitest'
import type { MultiPolygon } from 'geojson'
import { computeMetric } from '../metrics'
import { drawState } from '../display'
import { rewindForD3 } from '../boundaries/normalize'
import type { StateBoundary } from '../types'

/** A 2° × 1° lat/long box at 40°N, as a d3-oriented MultiPolygon. */
const geometry: MultiPolygon = rewindForD3({
  type: 'MultiPolygon',
  coordinates: [
    [
      [
        [-100, 40],
        [-98, 40],
        [-98, 41],
        [-100, 41],
        [-100, 40],
      ],
    ],
  ],
})
const boundary: StateBoundary = {
  state: { code: 'XX', name: 'Test' },
  geometry,
  landArea: 0,
  waterArea: 0,
}

const numbers = (d: string) => d.match(/-?[\d.]+(e-?\d+)?/g)!.map(Number)

describe('drawState', () => {
  it('draws the outline and a box that encloses it in a flat projection', () => {
    const ctx = { projection: 'local' as const, projectionParams: {}, params: {} }
    const [r] = computeMetric('bbox-fill', [boundary], ctx)
    const d = drawState(geometry, r!, 'local', {})
    expect(d.outline).toMatch(/^M.*Z$/)
    expect(d.box).toMatch(/^M.*Z$/)
    const [x, y, w, h] = d.viewBox.split(' ').map(Number) as [number, number, number, number]
    const inView = (v: number[]) =>
      v.every((n, i) => (i % 2 ? n >= y && n <= y + h : n >= x && n <= x + w))
    expect(inView(numbers(d.outline))).toBe(true)
    expect(inView(numbers(d.box!))).toBe(true)
  })

  it('draws the 3D lat/long box in the local projection', () => {
    const ctx = { projection: 'geodesic' as const, projectionParams: {}, params: {} }
    const [r] = computeMetric('aspect-ratio', [boundary], ctx)
    expect(r!.box?.kind).toBe('lonlat')
    const d = drawState(geometry, r!, 'geodesic', {})
    // The box is the state itself here, densified along the parallels.
    expect(numbers(d.box!).length).toBeGreaterThan(10)
  })

  it('draws an outline without a box for metrics that have none', () => {
    const ctx = { projection: 'albers' as const, projectionParams: {}, params: {} }
    const [r] = computeMetric('border-vs-square', [boundary], ctx)
    const d = drawState(geometry, r!, 'albers', {})
    expect(d.box).toBeUndefined()
    expect(d.outline).toMatch(/^M/)
  })
})
