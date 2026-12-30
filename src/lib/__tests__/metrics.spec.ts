import { geoDistance } from 'd3-geo'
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
import {
  METRICS,
  availableOptions,
  carryParams,
  computeMetric,
  defaultParams,
  getMetric,
  optionLabel,
  paramLabel,
} from '../metrics'
import { globeLengths } from '../globeLengths'
import { rank, unavailable } from '../ranking'
import type { ComputeContext, MetricId, ProjectionId, ResultBox, StateBoundary } from '../types'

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

  it('finds rotated boxes in 3D', () => {
    const rot = ctx('geodesic', { orientation: 'rotated', boxType: 'rectangle' })
    expect(scoreOf('bbox-fill', square, rot)).toBeCloseTo(1, 3)
    expect(scoreOf('aspect-ratio', wide, rot)).toBeCloseTo(0.5, 2)
    const [r] = computeMetric('bbox-fill', [square], rot)
    expect(r!.box?.kind).toBe('spherical')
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

  it("keeps square lat/long boxes on their own side of a moved pole (Massachusetts' folded)", () => {
    const ma = boundaries.filter((b) => b.state.code === 'MA')
    const square = { boxType: 'bounds', orientation: 'rotated', boxShape: 'square' }
    const [r] = computeMetric('bbox-fill', ma, ctx('geodesic', square), cache)
    const box = r!.box as Extract<ResultBox, { kind: 'lonlat' }>
    expect(box.pole).toBeDefined()
    expect(box.pole!.latRange[1]).toBeLessThanOrEqual(90)
  })

  it('never turns a flat widest box to a larger one than aligned, measured on the full outline', () => {
    for (const boxType of ['widest', 'widest-both']) {
      const run = (orientation: string) =>
        computeMetric('aspect-ratio', boundaries, ctx('mercator', { boxType, orientation }), cache)
      const [aligned, turned] = [run('aligned'), run('rotated')]
      turned.forEach((r, i) => {
        const [a, t] = [aligned[i]!.details, r.details]
        expect(t.boxWidth! * t.boxHeight!).toBeLessThanOrEqual(
          a.boxWidth! * a.boxHeight! * (1 + 1e-12),
        )
      })
    }
  }, 30000)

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
    // Well under a second alone, but the first metric in each projection projects every state,
    // and files run in parallel.
    { timeout: 30000 },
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
    expect(Math.abs(g.boxWidth!.along / geo!.details.boxWidth! - 1)).toBeLessThan(0.001)
    // A parallel isn't a great circle, so the straight distance is shorter.
    expect(g.boxWidth!.straight).toBeLessThan(g.boxWidth!.along)
    // Its height is a meridian, true in both senses.
    expect(Math.abs(g.boxHeight!.along / eq!.details.boxHeight! - 1)).toBeLessThan(0.001)
    // Local: map lengths are within about 1% of the globe for a mid-sized state.
    const [loc] = computeMetric('aspect-ratio', [co], ctx('local'), cache)
    const l = globeLengths(loc!, 'local', {})!
    expect(Math.abs(l.boxWidth!.along / loc!.details.boxWidth! - 1)).toBeLessThan(0.01)
    expect(globeLengths(geo!, 'geodesic', {})).toBeUndefined()
  })

  it("maps a flat widest box's measured lines back onto the globe", () => {
    const local = (boxType: string) =>
      computeMetric('aspect-ratio', [co], ctx('local', { boxType }), cache)[0]!
    const band = local('widest')
    const g = globeLengths(band, 'local', {})!
    expect(g.lines).toBe('measured')
    expect(Math.abs(g.boxWidth!.along / band.details.boxWidth! - 1)).toBeLessThan(0.01)
    expect(g.boxWidth!.straight).toBeLessThanOrEqual(g.boxWidth!.along)
    // The band's height is its extent, not a line; the variant without a box has a column.
    expect(g.boxHeight).toBeUndefined()
    const both = local('widest-both')
    const h = globeLengths(both, 'local', {})!.boxHeight!
    expect(Math.abs(h.along / both.details.boxHeight! - 1)).toBeLessThan(0.01)
    // 3D: the widest parallel, and the great circle between its ends, a little shorter.
    const ak = boundaries.find((b) => b.state.code === 'AK')!
    const [geo] = computeMetric('aspect-ratio', [ak], ctx('geodesic', { boxType: 'widest' }), cache)
    const w = globeLengths(geo!, 'geodesic', {})!.boxWidth!
    expect(Math.abs(w.along / geo!.details.boxWidth! - 1)).toBeLessThan(1e-4)
    expect(w.straight / w.along).toBeGreaterThan(0.95)
    expect(w.straight / w.along).toBeLessThan(0.999)
  })

  it('gives rotated 3D boxes nearly the same scores as rotated local ones', () => {
    for (const boxShape of ['rectangle', 'square']) {
      const params = { orientation: 'rotated', boxShape }
      const geo = computeMetric(
        'bbox-fill',
        boundaries,
        ctx('geodesic', { ...params, boxType: 'rectangle' }),
        cache,
      )
      const local = computeMetric('bbox-fill', boundaries, ctx('local', params), cache)
      // Within 0.2%, except Hawaii's long, thin box (1.4%) and Alaska's square (0.8%).
      const loose = new Set(['HI', 'AK'])
      const off = geo.filter((r, i) => {
        const err = Math.abs(r.score! / local[i]!.score! - 1)
        return err > (loose.has(r.state.code) ? 0.02 : 0.002)
      })
      expect(off.map((r) => r.state.code)).toEqual([])
      const co = geo.find((r) => r.state.code === 'CO')!
      const coLocal = local.find((r) => r.state.code === 'CO')!
      expect(co.details.boxWidth! / coLocal.details.boxWidth!).toBeCloseTo(1, 2)
    }
  })

  it(
    'nests the 3D box types: looser shapes and rotation never fit worse',
    { timeout: 60000 },
    () => {
      const fill = (boxType: string, orientation: string) =>
        computeMetric(
          'bbox-fill',
          boundaries,
          ctx('geodesic', { boxType, orientation }),
          cache,
        ).map((r) => r.score!)
      const sides = ['bounds', 'rectangle', 'parallelogram', 'trapezoid', 'saccheri']
      const scores = Object.fromEntries(
        sides.flatMap((s) => ['aligned', 'rotated'].map((o) => [`${s} ${o}`, fill(s, o)])),
      )
      const worse = (a: string, b: string) =>
        boundaries.filter((_, i) => scores[a]![i]! < scores[b]![i]! - 1e-6).map((b) => b.state.code)
      for (const o of ['aligned', 'rotated']) {
        // A rectangle is a parallelogram and a trapezoid; so is a Saccheri quadrilateral a trapezoid.
        expect(worse(`parallelogram ${o}`, `rectangle ${o}`)).toEqual([])
        expect(worse(`trapezoid ${o}`, `rectangle ${o}`)).toEqual([])
        expect(worse(`trapezoid ${o}`, `saccheri ${o}`)).toEqual([])
      }
      for (const s of sides) expect(worse(`${s} rotated`, `${s} aligned`)).toEqual([])
      for (const v of Object.values(scores)) expect(v.every((x) => x > 0 && x <= 1)).toBe(true)
      // Colorado follows lat/long lines, so they fit it best, and a moved pole barely helps.
      const co = boundaries.findIndex((b) => b.state.code === 'CO')
      expect(scores['bounds aligned']![co]).toBeGreaterThan(0.995)
      expect(scores['bounds aligned']![co]).toBeGreaterThan(scores['trapezoid rotated']![co]!)
    },
  )

  it(
    'measures widest-at-one-latitude boxes on the globe and on flat maps',
    { timeout: 60000 },
    () => {
      // Colorado's widest parallel is its southern edge (37°N), wider than its middle (39°N).
      const [geo] = computeMetric(
        'aspect-ratio',
        [co],
        ctx('geodesic', { boxType: 'widest' }),
        cache,
      )
      const [bounds] = computeMetric('aspect-ratio', [co], ctx('geodesic'), cache)
      const ratio = Math.cos((37 * Math.PI) / 180) / Math.cos((39 * Math.PI) / 180)
      expect(geo!.details.boxWidth! / bounds!.details.boxWidth!).toBeCloseTo(ratio, 2)
      expect(geo!.details.boxHeight).toBeCloseTo(bounds!.details.boxHeight!, -2)
      expect(geo!.box?.kind).toBe('band')
      for (const projection of ['geodesic', 'local', 'mercator'] as const)
        for (const orientation of ['aligned', 'rotated']) {
          const fill = computeMetric(
            'bbox-fill',
            boundaries,
            ctx(projection, { boxType: 'widest', orientation }),
            cache,
          )
          // The band holds the whole state, so fill never passes 1.
          expect(fill.every((r) => r.score! > 0 && r.score! <= 1 + 1e-9)).toBe(true)
        }
      // Longest at one meridian is never more than the full latitude span.
      const both = computeMetric(
        'aspect-ratio',
        boundaries,
        ctx('geodesic', { boxType: 'widest-both' }),
        cache,
      )
      const full = computeMetric(
        'aspect-ratio',
        boundaries,
        ctx('geodesic', { boxType: 'widest' }),
        cache,
      )
      both.forEach((r, i) => {
        expect(r.details.boxHeight!).toBeLessThanOrEqual(full[i]!.details.boxHeight! * (1 + 1e-9))
        expect(r.details.boxWidth).toBeCloseTo(full[i]!.details.boxWidth!, 0)
      })
    },
  )

  it(
    'turns 3D widest boxes around a pole 90° from the centroid, never doing worse than aligned',
    { timeout: 60000 },
    () => {
      const run = (orientation: string) =>
        computeMetric(
          'bbox-fill',
          boundaries,
          ctx('geodesic', { boxType: 'widest', orientation }),
          cache,
        )
      const aligned = run('aligned')
      const turned = run('rotated')
      turned.forEach((r, i) => expect(r.score!).toBeGreaterThanOrEqual(aligned[i]!.score! - 1e-12))
      // Some states do better with turned rows; their box names the moved pole, 90° from the centroid.
      // Colorado keeps the real parallels, and its box says turning was tried.
      const co = turned.find((r) => r.state.code === 'CO')!.box
      expect(co?.kind === 'band' && co.rotated && !co.pole).toBe(true)
      const coAligned = aligned.find((r) => r.state.code === 'CO')!.box
      expect(coAligned?.kind === 'band' && coAligned.rotated).toBeFalsy()
      const moved = turned.filter((r) => r.box?.kind === 'band' && r.box.pole)
      expect(moved.length).toBeGreaterThan(0)
      for (const r of moved) {
        if (r.box?.kind !== 'band' || !r.box.pole) continue
        const d = geoDistance(r.box.pole, r.center!) * (180 / Math.PI)
        expect(d).toBeCloseTo(90, 6)
      }
    },
  )

  it('scores the diagonal test by its parts, each 0 to 1, averaged by default', () => {
    const run = (diagonalScore?: string) =>
      computeMetric(
        'diagonal-test',
        boundaries,
        ctx('geodesic', diagonalScore ? { diagonalScore } : {}),
        cache,
      )
    const avg = run()
    for (const r of avg) {
      const d = r.details
      for (const v of [d.diagonalLengths!, d.longCrossing!, d.shortCrossing!]) {
        expect(v).toBeGreaterThanOrEqual(0)
        expect(v).toBeLessThanOrEqual(1)
      }
      expect(r.score).toBeCloseTo((d.diagonalLengths! + d.longCrossing! + d.shortCrossing!) / 3)
      expect(d.shortLine!).toBeLessThanOrEqual(d.longLine! * (1 + 1e-9))
      expect(r.box?.kind).toBe('lines')
    }
    const byPart = run('longCrossing')
    byPart.forEach((r, i) => expect(r.score).toBe(avg[i]!.details.longCrossing))
    // Each result says which detail it ranks by, rather than leaving it to be guessed by value.
    expect(avg.every((r) => r.ranked === 'diagonalAverage')).toBe(true)
    expect(byPart.every((r) => r.ranked === 'longCrossing')).toBe(true)
    expect(run('lengths')[0]!.ranked).toBe('diagonalLengths')
    // New Mexico's lines are nearly a square's diagonals.
    const nm = avg.find((r) => r.state.code === 'NM')!
    expect(nm.score!).toBeGreaterThan(0.9)
  })

  it('includes a drawable box for flat projections', () => {
    const [r] = computeMetric('aspect-ratio', [co], ctx('albers'), cache)
    expect(r!.box?.kind === 'planar' && r!.box.corners).toHaveLength(4)
    expect(r!.center).toHaveLength(2)
  })

  describe('on the ellipsoid', () => {
    const states = ['AK', 'HI', 'CO', 'FL'].map((c) => boundaries.find((b) => b.state.code === c)!)
    const on = (projection: ProjectionId, b: StateBoundary) => cache.get(b, projection, {})

    it('measures areas 0.3% smaller (Hawaii) to 0.6% larger (Alaska) than the sphere', () => {
      const ratio = (code: string) => {
        const b = states.find((s) => s.state.code === code)!
        return on('ellipsoid', b).area / on('geodesic', b).area
      }
      expect(ratio('AK')).toBeCloseTo(1.0063, 3)
      expect(ratio('HI')).toBeCloseTo(0.9971, 3)
      // Colorado's land area is 268,4xx km² in the Census figures; its outline has a few lakes.
      expect(on('ellipsoid', co).area / co.landArea).toBeGreaterThan(1)
      expect(on('ellipsoid', co).area / co.landArea).toBeLessThan(1.006)
    })

    it('keeps every box within 1% of the sphere’s, and the same shape', () => {
      const specs = [
        { type: 'bounds', rotated: false, square: false },
        { type: 'bounds', rotated: false, square: true },
        { type: 'widest', rotated: false, square: false },
        { type: 'widest-both', rotated: false, square: false },
        { type: 'rectangle', rotated: true, square: false },
        { type: 'saccheri', rotated: false, square: false },
      ] as const
      for (const b of states)
        for (const spec of specs) {
          const e = on('ellipsoid', b).box(spec)
          const g = on('geodesic', b).box(spec)
          if ('unavailable' in e || 'unavailable' in g) throw new Error('unavailable')
          // Widest-and-tallest has no box, so no area or perimeter on either.
          const keys = (['width', 'height', 'area', 'perimeter'] as const).filter(
            (k) => g[k] !== undefined,
          )
          expect(keys.every((k) => e[k] !== undefined)).toBe(true)
          for (const k of keys) expect(Math.abs(e[k]! / g[k]! - 1)).toBeLessThan(0.01)
          expect(e.shape.kind).toBe(g.shape.kind)
        }
    })

    it('squares lat/long boxes with its own lengths', () => {
      for (const b of states) {
        const sq = on('ellipsoid', b).box({ type: 'bounds', rotated: false, square: true })
        if ('unavailable' in sq) throw new Error('unavailable')
        expect(sq.width / sq.height).toBeCloseTo(1, 9)
      }
    })

    it('keeps lat/long and widest boxes aligned, as a moved pole has no counterpart there', () => {
      const e = on('ellipsoid', co)
      expect(e.box({ type: 'bounds', rotated: true, square: false })).toBe(
        e.box({ type: 'bounds', rotated: false, square: false }),
      )
      const aspect = getMetric('aspect-ratio')
      const orientation = aspect.params.find((p) => p.key === 'orientation')!
      if (orientation.kind !== 'choice') throw new Error('choice expected')
      const at = (projection: ProjectionId, boxType: string) =>
        availableOptions(orientation, { projection, values: { boxType } }).map((o) => o.value)
      expect(at('ellipsoid', 'bounds')).toEqual(['aligned'])
      expect(at('ellipsoid', 'widest')).toEqual(['aligned'])
      expect(at('ellipsoid', 'rectangle')).toEqual(['aligned', 'rotated'])
      expect(at('geodesic', 'bounds')).toEqual(['aligned', 'rotated'])
    })

    it('names great-circle types by geodesics there, saying they were found on the sphere', () => {
      const boxType = getMetric('aspect-ratio').params.find((p) => p.key === 'boxType')!
      if (boxType.kind !== 'choice') throw new Error('choice expected')
      const rect = boxType.options.find((o) => o.value === 'rectangle')!
      const at = (projection: ProjectionId) => ({ projection, values: {} })
      expect(optionLabel(rect, at('ellipsoid'))).toBe('Geodesics, four equal angles')
      expect(optionLabel(rect, at('geodesic'))).toBe('Great circles, four equal angles')
      const hint = (p: ProjectionId) => (typeof rect.hint === 'function' ? rect.hint(at(p)) : '')
      expect(hint('ellipsoid')).toContain('Found as this shape on the sphere')
      expect(hint('geodesic')).toContain('A spherical rectangle')
    })

    it('measures great-circle boxes’ corners and the diagonal lines on the ellipsoid', () => {
      const e = on('ellipsoid', co).box({ type: 'rectangle', rotated: true, square: false })
      if ('unavailable' in e || e.shape.kind !== 'spherical') throw new Error('spherical expected')
      // Still nearly four equal angles a little over 90°, summing to more than 360°.
      for (const a of e.shape.angles) expect(a).toBeCloseTo(90, 0)
      expect(e.shape.angles.reduce((s, a) => s + a, 0)).toBeGreaterThan(360)
      expect(e.perimeter).toBeCloseTo(
        e.shape.lengths.reduce((s, l) => s + l, 0),
        6,
      )
      const d = on('ellipsoid', co).diagonals()
      const g = on('geodesic', co).diagonals()
      expect(d.crossOnLong).toBe(g.crossOnLong)
      expect(Math.abs(d.long / g.long - 1)).toBeLessThan(0.005)
    })
  })
})

describe('box option names', () => {
  /** The shown options' names for a metric, projection and box sides. */
  const names = (id: MetricId, projection: ProjectionId, boxType = 'bounds') => {
    const ctx = { projection, values: { boxType } }
    return getMetric(id)
      .params.filter((p) => p.visible?.(ctx) ?? true)
      .map((p) => paramLabel(p, ctx))
  }

  it('calls a lone box control "Box shape"', () => {
    expect(names('bbox-fill', 'local', 'widest')).toEqual(['Box shape', 'Box orientation'])
    expect(names('bbox-fill', 'geodesic', 'trapezoid')).toEqual(['Box shape', 'Box orientation'])
    expect(names('aspect-ratio', 'geodesic')).toEqual(['Box shape', 'Box orientation'])
    expect(names('aspect-ratio', 'local')).toEqual(['Box shape', 'Box orientation'])
  })

  it('hides the box type where it has one option, and proportions for widest boxes', () => {
    // Box perimeter offers no widest type, so on flat maps only the bounding box is left.
    expect(names('bbox-border-vs-square', 'local')).toEqual(['Box orientation'])
    expect(names('aspect-ratio', 'geodesic', 'widest-both')).toEqual([
      'Box shape',
      'Box orientation',
    ])
    expect(names('bbox-fill', 'geodesic', 'widest')).toEqual(['Box shape', 'Box orientation'])
  })

  it('says "Box type" and "Box proportions" when both are shown', () => {
    for (const projection of ['geodesic', 'local'] as const)
      expect(names('bbox-fill', projection)).toEqual([
        'Box type',
        'Box proportions',
        'Box orientation',
      ])
  })

  it('offers each metric the box types it can use', () => {
    const offered = (id: MetricId, projection: ProjectionId) => {
      const p = getMetric(id).params.find((d) => d.key === 'boxType')!
      return p.kind === 'choice'
        ? availableOptions(p, { projection, values: {} }).map((o) => o.value)
        : []
    }
    expect(offered('aspect-ratio', 'mercator')).toEqual(['bounds', 'widest', 'widest-both'])
    expect(offered('bbox-fill', 'mercator')).toEqual(['bounds', 'widest'])
    expect(offered('bbox-border-vs-square', 'geodesic')).not.toContain('widest')
    expect(offered('bbox-fill', 'geodesic')).toContain('saccheri')
  })

  it('warns about turned widest boxes for aspect ratio only', () => {
    const hint = (id: MetricId, boxType: string, orientation: string) => {
      const p = getMetric(id).params.find((d) => d.key === 'boxType')!
      const ctx = { projection: 'geodesic' as const, values: { boxType, orientation } }
      const h = p.kind === 'choice' ? p.options.find((o) => o.value === boxType)?.hint : undefined
      return typeof h === 'function' ? h(ctx) : (h ?? '')
    }
    const warned = (s: string) => s.includes('sensitive to outline detail')
    expect(warned(hint('aspect-ratio', 'widest', 'rotated'))).toBe(true)
    expect(warned(hint('aspect-ratio', 'widest-both', 'rotated'))).toBe(true)
    expect(warned(hint('aspect-ratio', 'widest', 'aligned'))).toBe(false)
    expect(warned(hint('bbox-fill', 'widest', 'rotated'))).toBe(false)
  })
})

describe('carryParams', () => {
  it('keeps shared options when the metric changes and defaults the rest', () => {
    const fill = { boxType: 'trapezoid', boxShape: 'square', orientation: 'rotated' }
    expect(carryParams(getMetric('aspect-ratio').params, fill)).toEqual({
      boxType: 'trapezoid',
      orientation: 'rotated',
    })
    expect(carryParams(getMetric('border-vs-square').params, fill)).toEqual({})
    expect(carryParams(getMetric('bbox-fill').params, { orientation: 'rotated' })).toEqual({
      ...defaultParams(getMetric('bbox-fill')),
      orientation: 'rotated',
    })
  })

  it('ignores values the new metric does not allow', () => {
    expect(carryParams(getMetric('aspect-ratio').params, { orientation: 'sideways' })).toEqual(
      defaultParams(getMetric('aspect-ratio')),
    )
  })
})

describe('carryParams with remembered values', () => {
  it('restores options after passing through a metric without them', () => {
    // What App keeps: every option's last value, including ones the current metric lacks.
    const last = { boxType: 'trapezoid', boxShape: 'square', orientation: 'rotated' }
    expect(carryParams(getMetric('border-vs-square').params, last)).toEqual({})
    expect(carryParams(getMetric('bbox-fill').params, last)).toEqual(last)
  })
})
