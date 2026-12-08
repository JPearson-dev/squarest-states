import { describe, expect, it } from 'vitest'
import type { MultiPolygon } from 'geojson'
import { computeMetric } from '../metrics'
import { drawContext, drawState, thin } from '../display'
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

  it('marks small isolated parts, but not small parts next to visible ones', () => {
    const square = (lon: number, lat: number, d: number) => [
      [
        [lon, lat],
        [lon + d, lat],
        [lon + d, lat + d],
        [lon, lat + d],
        [lon, lat],
      ],
    ]
    const shape = (...parts: ReturnType<typeof square>[]): MultiPolygon =>
      rewindForD3({ type: 'MultiPolygon', coordinates: parts })
    const none = { center: undefined, box: undefined }
    // The far islet makes up most of the drawing's extent, so it's marked.
    const far = drawState(shape(square(-100, 40, 2), square(-90, 40, 0.01)), none, 'local', {})
    expect(far.markers).toHaveLength(1)
    // An outlying islet that adds only a little to the extent isn't.
    const outlying = drawState(shape(square(-100, 40, 2), square(-97, 40, 0.01)), none, 'local', {})
    expect(outlying.markers).toHaveLength(0)
    // Unmarked tiny parts aren't drawn as dots.
    expect(outlying.tinyParts).toBe('')
    // The small part is repeated for drawing over the box; the large one isn't.
    expect(far.smallParts.match(/M/g)).toHaveLength(1)
    // It's also under 0.3% of the drawing, so it's listed as tiny (drawn as a dot).
    expect(far.tinyParts.match(/M/g)).toHaveLength(1)
    expect(drawState(shape(square(-100, 40, 2)), none, 'local', {}).tinyParts).toBe('')
    const near = drawState(shape(square(-100, 40, 2), square(-97.9, 40, 0.01)), none, 'local', {})
    expect(near.markers).toHaveLength(0)
  })

  it('adds latitude/longitude lines only when asked, labelled in degrees', () => {
    const none = { center: undefined, box: undefined }
    expect(drawState(geometry, none, 'local', {}).graticule).toBeUndefined()
    const g = drawState(geometry, none, 'albers', {}, { graticule: true }).graticule!
    // About 1.5° across, so lines every 0.25° (at most 8 across).
    expect(g.step).toBe(0.25)
    const texts = g.labels.map((l) => l.text)
    expect(texts).toContain('40°N')
    expect(texts).toContain('40.5°N')
    expect(texts.some((t) => /^\d+(\.\d+)?°W$/.test(t))).toBe(true)
  })

  it('wraps unwrapped longitudes past 180° back into east longitudes', () => {
    // Like Alaska's western Aleutians, stored as < −180°.
    const west: MultiPolygon = rewindForD3({
      type: 'MultiPolygon',
      coordinates: [
        [
          [
            [-183, 52],
            [-178, 52],
            [-178, 54],
            [-183, 54],
            [-183, 52],
          ],
        ],
      ],
    })
    const g = drawState(
      west,
      { center: undefined, box: undefined },
      'local',
      {},
      { graticule: true },
    ).graticule!
    const texts = g.labels.map((l) => l.text)
    expect(texts).toContain('177°E')
    expect(texts).toContain('180°')
    expect(texts).toContain('179°W')
  })
})

describe('thin', () => {
  it('drops points within the tolerance of the last kept point, keeping the ring closed', () => {
    const ring: [number, number][] = [
      [0, 0],
      [0.1, 0],
      [1, 0],
      [1, 0.05],
      [1, 1],
      [0, 1],
      [0, 0],
    ]
    expect(thin(ring, 0.5)).toEqual([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 0],
    ])
  })

  it('keeps rings that would collapse below a triangle whole', () => {
    const islet: [number, number][] = [
      [0, 0],
      [0.01, 0],
      [0.01, 0.01],
      [0, 0.01],
      [0, 0],
    ]
    expect(thin(islet, 1)).toEqual(islet)
  })

  it('thins dense outlines when drawState is given a detail level', () => {
    const dense: MultiPolygon = rewindForD3({
      type: 'MultiPolygon',
      coordinates: [
        [
          [
            ...Array.from({ length: 201 }, (_, i) => [-100 + i * 0.01, 40] as [number, number]),
            [-98, 41],
            [-100, 41],
            [-100, 40],
          ],
        ],
      ],
    })
    const points = (d: string) => d.match(/[ML]/g)!.length
    const r = { center: [-99, 40.5] as [number, number] }
    const full = drawState(dense, r, 'local', {})
    const thinned = drawState(dense, r, 'local', {}, { detail: 20 })
    expect(points(full.outline)).toBeGreaterThan(200)
    expect(points(thinned.outline)).toBeLessThan(40)
  })
})

describe('drawContext', () => {
  const square = (lon: number, lat: number, size: number): MultiPolygon =>
    rewindForD3({
      type: 'MultiPolygon',
      coordinates: [
        [
          [
            [lon, lat],
            [lon + size, lat],
            [lon + size, lat + size],
            [lon, lat + size],
            [lon, lat],
          ],
        ],
      ],
    })
  const outlines = new Map([
    ['CO', square(-109, 37, 7)],
    ['ME', square(-71, 43, 4)],
    ['RI', square(-71.8, 41.2, 0.6)],
    ['AK', square(-170, 55, 20)],
  ])
  const viewWidth = (d: { viewBox: string }) => Number(d.viewBox.split(' ')[2])
  const none = { center: undefined, box: undefined }

  it('leaves out Alaska and Hawaii unless one is selected', () => {
    const co = drawContext(outlines, 'CO', none, 'albers', {})!
    const ak = drawContext(outlines, 'AK', none, 'albers', {})!
    expect(viewWidth(ak)).toBeGreaterThan(viewWidth(co) * 1.5)
    expect(ak.active).toMatch(/^M/)
  })

  it('zooms in around a small state', () => {
    const co = drawContext(outlines, 'CO', none, 'albers', {})!
    const ri = drawContext(outlines, 'RI', none, 'albers', {})!
    expect(viewWidth(ri)).toBeLessThan(viewWidth(co) / 2)
    expect(drawContext(outlines, 'XX', none, 'albers', {})).toBeUndefined()
  })
})
