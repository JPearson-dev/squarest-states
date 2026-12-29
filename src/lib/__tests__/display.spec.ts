import { describe, expect, it } from 'vitest'
import type { MultiPolygon } from 'geojson'
import { computeMetric } from '../metrics'
import { drawContext, drawState, formatAngle, gapLobes, locatorView, thin } from '../display'
import type { NationalMap } from '../display'
import { geoArea } from 'd3-geo'
import { rewindForD3 } from '../boundaries/normalize'
import type { ProjectionId, StateBoundary } from '../types'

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

describe('corner angle labels', () => {
  /** A thin strip running northeast, so its smallest box is turned. */
  const strip: MultiPolygon = rewindForD3({
    type: 'MultiPolygon',
    coordinates: [
      [
        [
          [-100, 40],
          [-99.6, 39.8],
          [-96, 42.4],
          [-96.4, 42.6],
          [-100, 40],
        ],
      ],
    ],
  })
  const diagonal: StateBoundary = { ...boundary, geometry: strip }
  const labelsFor = (
    projection: 'mercator' | 'equirectangular' | 'geodesic',
    params: Record<string, string>,
    shape = boundary,
  ) => {
    const ctx = { projection, projectionParams: {}, params }
    const [r] = computeMetric('bbox-fill', [shape], ctx)
    return drawState(shape.geometry, r!, projection, {}, { angles: true }).angles!.labels
  }

  it('gives right angles where the map keeps angles (Mercator)', () => {
    const labels = labelsFor('mercator', { orientation: 'rotated' }, diagonal)
    expect(labels.map((l) => l.text)).toEqual(['90.0°', '90.0°', '90.0°', '90.0°'])
  })

  it("shows how a turned box's right angles land on the globe in raw lat/long", () => {
    const labels = labelsFor('equirectangular', { orientation: 'rotated' }, diagonal)
    const angles = labels.map((l) => parseFloat(l.precise))
    // Longitude is stretched relative to latitude on the globe, so the corners open and close.
    expect(Math.min(...angles)).toBeLessThan(85)
    expect(Math.max(...angles)).toBeGreaterThan(95)
  })

  it("uses a 3D box's own angles", () => {
    expect(labelsFor('geodesic', {}).map((l) => l.text)).toEqual([
      '90.0°',
      '90.0°',
      '90.0°',
      '90.0°',
    ])
    const ctx = {
      projection: 'geodesic' as const,
      projectionParams: {},
      params: { boxType: 'rectangle' },
    }
    const [r] = computeMetric('bbox-fill', [boundary], ctx)
    const labels = drawState(geometry, r!, 'geodesic', {}, { angles: true }).angles!.labels
    const box = r!.box!
    expect(box.kind === 'spherical' && box.angles.map(formatAngle)).toEqual(
      labels.map((l) => l.text),
    )
  })

  it('places labels inside the box, and only when asked', () => {
    const ctx = { projection: 'mercator' as const, projectionParams: {}, params: {} }
    const [r] = computeMetric('bbox-fill', [boundary], ctx)
    const d = drawState(geometry, r!, 'mercator', {}, { angles: true })
    const xs = numbers(d.box!).filter((_, i) => i % 2 === 0)
    const ys = numbers(d.box!).filter((_, i) => i % 2 === 1)
    for (const l of d.angles!.labels) {
      expect(l.x).toBeGreaterThan(Math.min(...xs))
      expect(l.x).toBeLessThan(Math.max(...xs))
      expect(l.y).toBeGreaterThan(Math.min(...ys))
      expect(l.y).toBeLessThan(Math.max(...ys))
    }
    expect(drawState(geometry, r!, 'mercator', {}).angles).toBeUndefined()
  })

  it('marks each angle: right-angle marks, or arcs with ticks shared by equal angles', () => {
    const ctx = { projection: 'geodesic' as const, projectionParams: {}, params: {} }
    const [r] = computeMetric('bbox-fill', [boundary], ctx)
    const right = drawState(geometry, r!, 'geodesic', {}, { angles: true }).angles!.marks
    // Lat/long box: four right-angle marks, no arcs.
    expect(right.match(/M/g)).toHaveLength(4)
    expect(right).not.toContain('A')

    const trapezoid = { ...ctx, params: { boxType: 'trapezoid', orientation: 'rotated' } }
    const [t] = computeMetric('bbox-fill', [diagonal], trapezoid)
    const box = t!.box!
    const angles = box.kind === 'spherical' ? box.angles : []
    const marks = drawState(strip, t!, 'geodesic', {}, { angles: true }).angles!.marks
    // Two pairs of equal angles: four arcs, one tick on each of the first pair, two on the second.
    expect(new Set(angles.map((a) => a.toFixed(2))).size).toBe(2)
    expect(marks.match(/A/g)).toHaveLength(4)
    expect(marks.match(/M/g)).toHaveLength(4 + 2 * 1 + 2 * 2)
  })

  it('draws a lat/long box reaching its own pole as a wedge with one corner there', () => {
    const ring: [number, number][] = []
    for (let lon = -110; lon <= -90; lon += 2) ring.push([lon, 90])
    for (let lat = 88; lat >= 76; lat -= 2) ring.push([-90, lat])
    for (let lon = -90; lon >= -110; lon -= 2) ring.push([lon, 75])
    for (let lat = 77; lat <= 89; lat += 2) ring.push([-110, lat])
    ring.push(ring[0]!)
    const result = {
      center: [-100, 82] as [number, number],
      box: {
        kind: 'lonlat' as const,
        ring,
        corners: [
          [-110, 90],
          [-90, 90],
          [-90, 75],
          [-110, 75],
        ] as [number, number][],
      },
    }
    const d = drawState(geometry, result, 'geodesic', {}, { angles: true })
    // The wedge's tip spans the box's 20° of longitude.
    expect(d.angles!.labels.map((l) => l.text).sort()).toEqual(['20.0°', '90.0°', '90.0°'])
    // Its tooltip explains why two right-angle corners show as one.
    const tip = d.angles!.labels.find((l) => l.text === '20.0°')!
    expect(tip).toMatchObject({ precise: '20.000°', merged: true })
    expect(d.angles!.labels.find((l) => l.text === '90.0°')!.merged).toBe(false)
  })

  it('shows a hundredth of a degree within 0.1° of 90°, unless it rounds to 90°', () => {
    expect(formatAngle(92.31)).toBe('92.3°')
    expect(formatAngle(90.02)).toBe('90.02°')
    expect(formatAngle(90.001)).toBe('90.0°')
    expect(formatAngle(89.95)).toBe('89.95°')
    expect(formatAngle(90.12)).toBe('90.1°')
    expect(formatAngle(89.97)).toBe('89.97°')
  })
})

describe('side types', () => {
  const strip: MultiPolygon = rewindForD3({
    type: 'MultiPolygon',
    coordinates: [
      [
        [
          [-100, 40],
          [-99.6, 39.8],
          [-96, 42.4],
          [-96.4, 42.6],
          [-100, 40],
        ],
      ],
    ],
  })
  const diagonal: StateBoundary = { ...boundary, geometry: strip }
  const sidesFor = (
    projection: ProjectionId,
    params: Record<string, string> = {},
    shape: StateBoundary = boundary,
  ) => {
    const ctx = { projection, projectionParams: {}, params }
    const [r] = computeMetric('bbox-fill', [shape], ctx)
    return drawState(shape.geometry, r!, projection, {}, { sides: true }).sides!
  }
  const kinds = (s: ReturnType<typeof sidesFor>) => s.sides.map((x) => `${x.kind} ${x.direction}`)

  it('knows a 3D lat/long box has meridians and parallels, with geodesics beside the parallels', () => {
    const s = sidesFor('geodesic')
    expect(kinds(s)).toEqual(['parallel ew', 'meridian ns', 'parallel ew', 'meridian ns'])
    expect(s.geodesics).toHaveLength(2)
  })

  it('measures the gap between a parallel and its geodesic', () => {
    const s = sidesFor('geodesic')
    // The 41°N side, 2° of longitude: the geodesic bows toward the pole by about
    // Δλ²·sin φ·cos φ / 8, and the gap is about ⅔ of its length times that.
    const [dl, phi, R] = [(2 * Math.PI) / 180, (41 * Math.PI) / 180, 6371008.8]
    const bow = ((dl * dl) / 8) * Math.sin(phi) * Math.cos(phi)
    const expected = (2 / 3) * dl * Math.cos(phi) * bow * R * R
    const north = s.geodesics[0]!
    expect(north.area / expected).toBeCloseTo(1, 1)
    expect(north.mapArea).toBeUndefined()
    // Mercator's map area differs from the globe's.
    const m = sidesFor('mercator', { orientation: 'rotated' }, diagonal).geodesics[0]!
    expect(m.mapArea! / m.area).toBeGreaterThan(1.2)
  })

  it('knows great-circle boxes are all geodesics', () => {
    const s = sidesFor('geodesic', { boxType: 'rectangle' })
    expect(new Set(s.sides.map((x) => x.kind))).toEqual(new Set(['geodesic']))
    expect(s.geodesics).toHaveLength(0)
  })

  it("works out a flat map's straight sides on the globe", () => {
    // Mercator and raw lat/long draw meridians and parallels straight; Mercator's turned lines are
    // rhumb lines; the local projection's box sides are none of these.
    expect(kinds(sidesFor('mercator'))).toEqual([
      'parallel ew',
      'meridian ns',
      'parallel ew',
      'meridian ns',
    ])
    expect(kinds(sidesFor('equirectangular'))).toEqual([
      'parallel ew',
      'meridian ns',
      'parallel ew',
      'meridian ns',
    ])
    const turned = sidesFor('mercator', { orientation: 'rotated' }, diagonal)
    expect(new Set(turned.sides.map((x) => x.kind))).toEqual(new Set(['rhumb']))
    const local = sidesFor('local', { orientation: 'rotated' }, diagonal)
    expect(local.sides.filter((x) => x.kind === 'curve').length).toBeGreaterThan(0)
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

describe('gapLobes', () => {
  it('splits a side that crosses its geodesic into a lobe on each side', () => {
    // From (0, 0) to (10, 0), one degree north then one south of the equator.
    const side = Array.from({ length: 65 }, (_, k): [number, number] => [
      (10 * k) / 64,
      Math.sin((2 * Math.PI * k) / 64),
    ])
    const lobes = gapLobes(side)
    expect(lobes).toHaveLength(2)
    const areas = lobes.map((l) => {
      const a = geoArea({ type: 'Polygon', coordinates: [[...l, l[0]!]] })
      return Math.min(a, 4 * Math.PI - a)
    })
    // Equal lobes, each about 2/π of a 5° × 1° box; one ring would give their difference, 0.
    expect(areas[0]! / areas[1]!).toBeCloseTo(1, 3)
    expect(areas[0]! / (((5 * 1 * 2) / Math.PI) * (Math.PI / 180) ** 2)).toBeCloseTo(1, 2)
  })

  it('leaves a side that stays on one side whole', () => {
    const side = Array.from({ length: 33 }, (_, k): [number, number] => [
      (10 * k) / 32,
      Math.sin((Math.PI * k) / 32),
    ])
    expect(gapLobes(side)).toHaveLength(1)
  })
})

describe('boxes and their lines', () => {
  /** A thin strip running northeast. */
  const strip: StateBoundary = {
    ...boundary,
    geometry: rewindForD3({
      type: 'MultiPolygon',
      coordinates: [
        [
          [
            [-100, 40],
            [-99.6, 39.8],
            [-96, 42.4],
            [-96.4, 42.6],
            [-100, 40],
          ],
        ],
      ],
    }),
  }
  const draw = (projection: ProjectionId, params: Record<string, string>, shape = strip) => {
    const ctx = { projection, projectionParams: {}, params }
    const [r] = computeMetric('aspect-ratio', [shape], ctx)
    return {
      r: r!,
      d: drawState(shape.geometry, r!, projection, {}, { angles: true, sides: true }),
    }
  }

  it('draws a widest box as its band with the widest row as a line', () => {
    for (const projection of ['local', 'geodesic'] as const) {
      const { r, d } = draw(projection, { boxType: 'widest' })
      expect(r.box?.kind).toBe('band')
      expect(d.box).toMatch(/^M.*Z$/)
      expect(d.boxLines).toHaveLength(1)
      expect(numbers(d.boxLines![0]!.d).length).toBeGreaterThanOrEqual(4)
      // A band has no corners or straight sides to label.
      expect(d.angles).toBeUndefined()
      expect(d.sides).toBeUndefined()
    }
  })

  it('draws only the two lines when measuring the widest row and longest column', () => {
    const { d } = draw('local', { boxType: 'widest-both' })
    expect(d.box).toBeUndefined()
    expect(d.boxLines).toHaveLength(2)
  })

  it('draws a 3D widest box around a moved pole', () => {
    const { r, d } = draw('geodesic', { boxType: 'widest', orientation: 'rotated' })
    expect(r.box?.kind === 'band' && r.box.pole).toBeTruthy()
    expect(d.boxLines).toHaveLength(1)
  })

  it("names a moved pole's circles and meridians, with geodesics beside the circles", () => {
    const ctx = {
      projection: 'geodesic' as const,
      projectionParams: {},
      params: { orientation: 'rotated' },
    }
    const [r] = computeMetric('bbox-fill', [strip], ctx)
    expect(r!.box?.kind === 'lonlat' && r!.box.pole).toBeTruthy()
    const s = drawState(strip.geometry, r!, 'geodesic', {}, { sides: true }).sides!
    expect(s.sides.map((x) => x.kind)).toEqual([
      'pole-circle',
      'pole-meridian',
      'pole-circle',
      'pole-meridian',
    ])
    expect(s.geodesics).toHaveLength(2)
  })

  it('moves a corner label outside its corner where it would overlap another', () => {
    // A narrow triangle: its trapezoid's short base is too short for labels at both ends.
    const triangle: StateBoundary = {
      ...boundary,
      geometry: rewindForD3({
        type: 'MultiPolygon',
        coordinates: [
          [
            [
              [-100.005, 40],
              [-99.995, 40],
              [-99.5, 41],
              [-100.5, 41],
              [-100.005, 40],
            ],
          ],
        ],
      }),
    }
    const ctx = {
      projection: 'geodesic' as const,
      projectionParams: {},
      params: { boxType: 'trapezoid' },
    }
    const [r] = computeMetric('bbox-fill', [triangle], ctx)
    const d = drawState(triangle.geometry, r!, 'geodesic', {}, { angles: true })
    const { labels, fontSize } = d.angles!
    const rect = (l: (typeof labels)[number]) => {
      const w = l.text.length * fontSize * 0.6
      return { x0: l.x - w / 2, x1: l.x + w / 2, y0: l.y - fontSize / 2, y1: l.y + fontSize / 2 }
    }
    const overlap = (a: ReturnType<typeof rect>, b: ReturnType<typeof rect>) =>
      a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1
    labels.forEach((a, i) =>
      labels.slice(i + 1).forEach((b) => expect(overlap(rect(a), rect(b))).toBe(false)),
    )
    // One sits just outside its corner, beyond the short base: outside the box's extent.
    const v = numbers(d.box!)
    const [xs, ys] = [v.filter((_, i) => i % 2 === 0), v.filter((_, i) => i % 2 === 1)]
    const outside = (l: (typeof labels)[number]) =>
      l.x < Math.min(...xs) ||
      l.x > Math.max(...xs) ||
      l.y < Math.min(...ys) ||
      l.y > Math.max(...ys)
    expect(labels.filter(outside)).toHaveLength(1)
    // The view grows to fit it.
    const [vx, vy, vw, vh] = d.viewBox.split(' ').map(Number) as [number, number, number, number]
    for (const l of labels) {
      const { x0, x1, y0, y1 } = rect(l)
      expect(x0 >= vx && x1 <= vx + vw && y0 >= vy && y1 <= vy + vh).toBe(true)
    }
  })
})

describe('drawContext with a box', () => {
  it('draws the box and keeps it in view', () => {
    const ctx = { projection: 'albers' as const, projectionParams: {}, params: {} }
    const [r] = computeMetric('bbox-fill', [boundary], ctx)
    const c = drawContext(new Map([['XX', geometry]]), 'XX', r!, 'albers', {})!
    expect(c.box).toMatch(/^M.*Z$/)
    const [x, y, w, h] = c.viewBox.split(' ').map(Number) as [number, number, number, number]
    const v = numbers(c.box!)
    expect(v.every((n, i) => (i % 2 ? n >= y && n <= y + h : n >= x && n <= x + w))).toBe(true)
  })
})

describe('locatorView', () => {
  const map: NationalMap = {
    viewBox: '0 0 1000 600',
    extent: [0, 0, 1000, 600],
    states: [
      { code: 'BIG', d: '', bounds: [100, 100, 300, 250] },
      { code: 'SMALL', d: '', bounds: [500, 300, 510, 310] },
      { code: 'EDGE', d: '', bounds: [990, 590, 1000, 600] },
    ],
    hits: [],
    hitMargin: 0,
  }
  const box = (v: string) => v.split(' ').map(Number)

  it('shows the whole map for a state big enough to see', () => {
    expect(locatorView(map, 'BIG')).toEqual({ viewBox: '0 0 1000 600', zoomed: false })
  })

  it('zooms in around a small state, keeping the map’s proportions', () => {
    const v = locatorView(map, 'SMALL')
    expect(v.zoomed).toBe(true)
    const [x, y, w, h] = box(v.viewBox) as [number, number, number, number]
    expect(w / h).toBeCloseTo(1000 / 600, 2)
    expect(w).toBeCloseTo(1000 / 9, 0) // the 10-unit state drawn as if 90
    expect(x + w / 2).toBeCloseTo(505, 0)
    expect(y + h / 2).toBeCloseTo(305, 0)
  })

  it('stays within the map’s edges', () => {
    const [x, y, w, h] = box(locatorView(map, 'EDGE').viewBox) as [number, number, number, number]
    expect(x + w).toBeCloseTo(1000, 0)
    expect(y + h).toBeCloseTo(600, 0)
  })
})
