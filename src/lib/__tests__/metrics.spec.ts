import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  CALCULATION_MAX_SEGMENT_DEGREES,
  parseBoundaries,
  type BoundaryTopology,
} from '../boundaries/parse'
import { densify, rewindForD3 } from '../boundaries/normalize'
import { BOUNDARY_SOURCE } from '../boundaries/source'
import { MeasureCache } from '../measure'
import { METRICS, computeMetric, defaultParams } from '../metrics'
import { globeLengths } from '../globeLengths'
import { rank, unavailable } from '../ranking'
import type { ComputeContext, MetricId, ProjectionId, StateBoundary } from '../types'

/** A synthetic "state" that's a lat/long box, small and near the equator so it's nearly square. */
const box = (code: string, lonSpan: number, latSpan: number): StateBoundary => ({
  state: { code, name: code },
  geometry: rewindForD3(
    densify(
      {
        type: 'MultiPolygon',
        coordinates: [
          [
            [
              [0, 0],
              [lonSpan, 0],
              [lonSpan, latSpan],
              [0, latSpan],
              [0, 0],
            ],
          ],
        ],
      },
      0.01,
    ),
  ),
  landArea: 0,
  waterArea: 0,
})

const ctx = (projection: ProjectionId, params = {}, projectionParams = {}): ComputeContext => ({
  projection,
  params,
  projectionParams,
})
const scoreOf = (id: MetricId, b: StateBoundary, c: ComputeContext) => {
  const [r] = computeMetric(id, [b], c)
  if (r!.score === null) throw new Error(r!.unavailable)
  return r!.score
}
const PROJECTION_IDS = ['geodesic', 'local', 'albers', 'mercator', 'equirectangular'] as const

describe('metrics on synthetic shapes', () => {
  const square = box('SQ', 0.5, 0.5)
  const wide = box('WD', 1, 0.5)

  it.each(['geodesic', 'local', 'mercator'] as const)(
    'a small square scores as square in %s',
    (p) => {
      expect(scoreOf('aspect-ratio', square, ctx(p))).toBeCloseTo(1, 2)
      expect(scoreOf('bbox-fill', square, ctx(p))).toBeCloseTo(1, 2)
      expect(scoreOf('border-vs-square', square, ctx(p))).toBeCloseTo(0, 2)
      expect(scoreOf('bbox-border-vs-square', square, ctx(p))).toBeCloseTo(0, 2)
    },
  )

  it('a 2:1 rectangle has aspect 0.5 and fills half of its square box', () => {
    expect(scoreOf('aspect-ratio', wide, ctx('local'))).toBeCloseTo(0.5, 2)
    expect(scoreOf('bbox-fill', wide, ctx('local'))).toBeCloseTo(1, 2)
    expect(scoreOf('bbox-fill', wide, ctx('local', { boxShape: 'square' }))).toBeCloseTo(0.5, 2)
    // Border 6 vs ideal 4√2 ≈ 5.657
    expect(scoreOf('border-vs-square', wide, ctx('local'))).toBeCloseTo(6 / (4 * Math.SQRT2) - 1, 2)
  })

  it('reports rotated boxes as unavailable in 3D', () => {
    const [r] = computeMetric('aspect-ratio', [square], ctx('geodesic', { orientation: 'rotated' }))
    expect(r!.score).toBeNull()
    expect(r!.unavailable).toMatch(/3D/)
  })
})

describe('metrics on real states', () => {
  const boundaries = parseBoundaries(
    JSON.parse(
      readFileSync(join(process.cwd(), 'public', BOUNDARY_SOURCE.calculation.path), 'utf8'),
    ) as BoundaryTopology,
    { maxSegmentDegrees: CALCULATION_MAX_SEGMENT_DEGREES },
  )
  const cache = new MeasureCache()
  const co = boundaries.find((b) => b.state.code === 'CO')!

  it('equirectangular centered on the state keeps total area within 0.2% (Alaska 1.5%)', () => {
    const geo = computeMetric('bbox-fill', boundaries, ctx('geodesic'), cache)
    const centered = ctx('equirectangular', {}, { standardParallel: 'centroid' })
    const eq = computeMetric('bbox-fill', boundaries, centered, cache)
    const off = eq.filter((r, i) => {
      const err = Math.abs(r.details.area! / geo[i]!.details.area! - 1)
      return err > (r.state.code === 'AK' ? 0.015 : 0.002)
    })
    expect(off.map((r) => r.state.code)).toEqual([])
  })

  it.each(METRICS.flatMap((m) => PROJECTION_IDS.map((p) => [m.id, p] as const)))(
    '%s in %s scores all 50 states with finite numbers',
    (id, p) => {
      const params = defaultParams(METRICS.find((m) => m.id === id)!)
      const results = computeMetric(id, boundaries, ctx(p, params), cache)
      expect(unavailable(results)).toEqual([])
      expect(results.filter((r) => !Number.isFinite(r.score))).toEqual([])
    },
  )

  it('ranks Colorado and Wyoming in the top 5 for bounding box fill', () => {
    const ranked = rank(computeMetric('bbox-fill', boundaries, ctx('local'), cache), true)
    const top = ranked.slice(0, 5).map((r) => r.state.code)
    expect(top).toEqual(expect.arrayContaining(['CO', 'WY']))
  })

  it('gives Colorado an aspect ratio of ≈ 1/1.36 locally and ≈ 1/1.75 in raw lat/long', () => {
    expect(scoreOf('aspect-ratio', co, ctx('local'))).toBeCloseTo(1 / 1.36, 1)
    expect(scoreOf('aspect-ratio', co, ctx('equirectangular'))).toBeCloseTo(1 / 1.75, 1)
    const centered = ctx('equirectangular', {}, { standardParallel: 'centroid' })
    expect(scoreOf('aspect-ratio', co, centered)).toBeCloseTo(1 / 1.36, 1)
  })

  it('never lets a border beat a circle (ratio ≥ 0.886)', () => {
    const c = ctx('local', { scoring: 'ratio' })
    const results = computeMetric('border-vs-square', boundaries, c, cache)
    expect(results.filter((r) => r.score! < Math.sqrt(Math.PI) / 2 - 1e-3)).toEqual([])
  })

  it('maps flat boxes back onto the globe', () => {
    const ak = boundaries.find((b) => b.state.code === 'AK')!
    const [geo] = computeMetric('aspect-ratio', [ak], ctx('geodesic'), cache)
    // Raw lat/long: the box's middle line is the middle parallel, which 3D measures along.
    const [eq] = computeMetric('aspect-ratio', [ak], ctx('equirectangular'), cache)
    const g = globeLengths(eq!, 'equirectangular', {})!
    expect(Math.abs(g.boxWidth.along / geo!.details.boxWidth! - 1)).toBeLessThan(0.001)
    // A parallel isn't a great circle, so the straight distance is shorter.
    expect(g.boxWidth.straight).toBeLessThan(g.boxWidth.along)
    // Its height is a meridian, true in both senses.
    expect(Math.abs(g.boxHeight.along / eq!.details.boxHeight! - 1)).toBeLessThan(0.001)
    // Local: map lengths are within about 1% of the globe for a mid-sized state.
    const [loc] = computeMetric('aspect-ratio', [co], ctx('local'), cache)
    const l = globeLengths(loc!, 'local', {})!
    expect(Math.abs(l.boxWidth.along / loc!.details.boxWidth! - 1)).toBeLessThan(0.01)
    expect(globeLengths(geo!, 'geodesic', {})).toBeUndefined()
  })

  it('includes a drawable box for flat projections', () => {
    const [r] = computeMetric('aspect-ratio', [co], ctx('albers'), cache)
    expect(r!.box?.kind === 'planar' && r!.box.corners).toHaveLength(4)
    expect(r!.center).toHaveLength(2)
  })
})
