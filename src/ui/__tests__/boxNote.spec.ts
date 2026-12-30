import { describe, expect, it } from 'vitest'
import type { MultiPolygon } from 'geojson'
import { computeMetric } from '@/lib'
import { rewindForD3 } from '@/lib/boundaries/normalize'
import { bandLineTips, boxNote as boxNoteParts, compassSide, dms } from '../boxNote'

/** The note's text, joined. */
const boxNote = (...args: Parameters<typeof boxNoteParts>) =>
  boxNoteParts(...args)
    .map((p) => p.text)
    .join('')

const lonlat = (south: number, north: number) => ({
  kind: 'lonlat' as const,
  ring: [
    [-10, north],
    [10, north],
    [10, south],
    [-10, south],
    [-10, north],
  ] as [number, number][],
  corners: [] as [number, number][],
})
const planar = (corners: [number, number][]) => ({ kind: 'planar' as const, corners })
const axisBox = planar([
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
])

describe('boxNote', () => {
  it('names the middle parallel in 3D and the widths along the box edges', () => {
    const note = boxNote(
      { box: lonlat(50, 70), center: [0, 60], details: { boxWidth: 1000e3, boxHeight: 1 } },
      'geodesic',
      {},
      'metric',
    )
    expect(note).toContain('along 60.0°N')
    // Scales with cos(latitude): cos 50° / cos 60° ≈ 1.286, cos 70° / cos 60° ≈ 0.684.
    expect(note).toContain('(50.0°N) is 1,286 km long')
    expect(note).toContain('(70.0°N) is 684 km.')
  })

  it('describes a 3D rectangle: its equal angles, center and sides', () => {
    const box = {
      kind: 'spherical' as const,
      sides: 'rectangle' as const,
      ring: [],
      corners: [],
      center: [-105.5, 39] as [number, number],
      angles: [90.0987, 90.0987, 90.0987, 90.0987],
      lengths: [450e3, 620e3, 450e3, 620e3],
      widthAlongFirst: true,
    }
    const parts = boxNoteParts(
      { box, center: [-105.5, 39], details: { boxWidth: 452e3, boxHeight: 623e3 } },
      'geodesic',
      { orientation: 'rotated', boxType: 'rectangle' },
      'metric',
    )
    const note = parts.map((p) => p.text).join('')
    expect(note).toContain('four equal angles of 90.1°')
    expect(note).toContain('center (39.0°N 105.5°W)')
    expect(note).toContain('450 km along the width and 620 km along the height')
    expect(parts.find((p) => p.text === '90.1°')?.title).toBe('90.099°')
  })

  it('lists an ellipsoid box’s own angles and sides rather than calling them equal', () => {
    const box = {
      kind: 'spherical' as const,
      sides: 'rectangle' as const,
      ring: [],
      corners: [],
      center: [-82, 28] as [number, number],
      angles: [90.12, 90.61, 90.13, 90.6],
      lengths: [450e3, 620e3, 451e3, 619e3],
      widthAlongFirst: true,
    }
    const note = boxNote(
      { box, center: [-82, 28], details: { boxWidth: 452e3, boxHeight: 623e3 } },
      'ellipsoid',
      { orientation: 'rotated', boxType: 'rectangle' },
      'metric',
    )
    expect(note).toContain("The box's sides are geodesics")
    expect(note).toContain('found on the sphere as a rectangle')
    expect(note).toContain('angles are 90.1°, 90.6°, 90.1° and 90.6°')
    expect(note).toContain('sides 450 km, 620 km, 451 km and 619 km')
    expect(note).not.toContain('four equal angles of')
  })

  it('names the moved pole of a rotated lat/long box', () => {
    const box = {
      kind: 'lonlat' as const,
      ring: [] as [number, number][],
      corners: [] as [number, number][],
      pole: {
        at: [-86.3, 40.2] as [number, number],
        latRange: [84, 88] as [number, number],
        swapped: false,
      },
    }
    const note = boxNote(
      { box, center: [-89, 40], details: { boxWidth: 300e3, boxHeight: 600e3 } },
      'geodesic',
      {},
      'metric',
    )
    expect(note).toContain('a pole moved to 40.2°N 86.3°W')
    // 2° and 6° from the pole.
    expect(note).toContain('curving around it 222 km and 667 km away')
  })

  it('gives the Albers scale and tilt at the center', () => {
    const note = boxNote(
      { box: axisBox, center: [-152.4, 63.9], details: { boxWidth: 1, boxHeight: 1 } },
      'albers',
      {},
      'us',
    )
    expect(note).toMatch(/stretched by about 18%/)
    expect(note).toMatch(/turned about 34° from north/)
  })

  it('leaves out the Albers tilt near 96°W and says when the box is rotated', () => {
    const rotated = planar([
      [0, 0],
      [1, 1],
      [0, 2],
      [-1, 1],
    ])
    const note = boxNote(
      { box: rotated, center: [-98, 39], details: { boxWidth: 1, boxHeight: 1 } },
      'albers',
      {},
      'us',
    )
    expect(note).toContain("rotated box's sides")
    expect(note).not.toContain('turned')
  })

  it('gives the stretch for raw lat/long and is empty without a box', () => {
    const r = { box: axisBox, center: [0, 60] as [number, number], details: { boxWidth: 1 } }
    expect(boxNote(r, 'equirectangular', {}, 'us')).toContain('appear 2.0× their ground length')
    expect(boxNote({ details: {} }, 'local', {}, 'us')).toBe('')
  })

  it('gives coordinates a hover tip with their unrounded value', () => {
    const parts = boxNoteParts(
      { box: lonlat(51.2167, 71.3953), center: [0, 60], details: { boxWidth: 3e6, boxHeight: 1 } },
      'geodesic',
      {},
      'us',
    )
    expect(parts.find((p) => p.text === '61.3°N')?.title).toBe('61°18′22″N (61.3060°N)')
    // Three latitudes and the two edge widths.
    expect(parts.filter((p) => p.title)).toHaveLength(5)
    expect(parts.find((p) => p.text.endsWith(' mi'))?.title).toMatch(/^[\d,]+\.\d+ mi$/)
  })

  it('defines centroid in a prose tip', () => {
    const parts = boxNoteParts(
      { box: axisBox, center: [-105.5, 39], details: { boxWidth: 1, boxHeight: 1 } },
      'local',
      {},
      'us',
    )
    const centroid = parts.find((p) => p.text === 'centroid')
    expect(centroid).toMatchObject({
      prose: true,
      title: expect.stringMatching(/center of its area/),
    })
    expect(parts.find((p) => p.text === '39.0°N')?.prose).toBeUndefined()
  })

  it('carries rounding through minutes and seconds', () => {
    expect(dms(59.99999)).toBe('60°00′00″')
    expect(dms(-0.5)).toBe('0°30′00″')
  })
})

describe('bandLineTips', () => {
  const band = (flat: boolean, both: boolean) => ({
    kind: 'band' as const,
    type: both ? ('widest-both' as const) : ('widest' as const),
    flat,
    lines: [
      [
        [-109, 37],
        [-102, 37],
      ],
      ...(both
        ? [
            [
              [-200, 30],
              [-200, 40],
            ],
          ]
        : []),
    ] as [number, number][][],
    angle: 0,
  })
  const details = { boxWidth: 600_000, boxHeight: 450_000 }

  it('gives the length and parallel (and meridian) in 3D', () => {
    expect(bandLineTips({ box: band(false, false), details }, 'metric')).toEqual([
      'Widest at one latitude: 600 km along 37.0°N',
    ])
    const [, column] = bandLineTips({ box: band(false, true), details }, 'metric')
    expect(column).toBe('Tallest at one longitude: 450 km along 160.0°E')
  })

  it('gives map lengths on flat maps, and nothing for other boxes', () => {
    expect(bandLineTips({ box: band(true, true), details }, 'metric')).toEqual([
      'Widest row: 600 km on this map',
      'Tallest column: 450 km on this map',
    ])
    expect(bandLineTips({ box: axisBox, details }, 'metric')).toEqual([])
  })

  it("adds the lines' lengths on the globe on flat maps, when given", () => {
    const globe = {
      lines: 'measured' as const,
      boxWidth: { along: 598_000, straight: 597_000 },
      boxHeight: { along: 451_000, straight: 451_000 },
    }
    expect(bandLineTips({ box: band(true, true), details }, 'metric', globe)).toEqual([
      'Widest row: 600 km on this map\nOn the globe: 598 km along its curve, 597 km straight (great circle)',
      'Tallest column: 450 km on this map\nOn the globe: 451 km, also straight (great circle)',
    ])
  })
})

describe('boxNote for 3D widest boxes', () => {
  const details = { boxWidth: 600_000, boxHeight: 450_000 }
  const row: [number, number][] = [
    [-109, 37],
    [-102, 37],
  ]
  const band = (pole?: [number, number], rotated = true) => ({
    kind: 'band' as const,
    type: 'widest' as const,
    flat: false,
    lines: [row],
    angle: pole ? (24.6 * Math.PI) / 180 : 0,
    ...(pole && { pole }),
    rotated,
  })

  it('names the moved pole and how far the rows are turned', () => {
    const note = boxNote({ box: band([141.2, 53]), details }, 'geodesic', {}, 'metric')
    expect(note).toContain('pole moved to 53.0°N 141.2°E')
    expect(note).toContain('turned 24.6° from east–west at its centroid (rising toward the east)')
  })

  it('says when turning did no better than the real parallels', () => {
    const turned = boxNote({ box: band(), details }, 'geodesic', {}, 'metric')
    expect(turned).toContain('did no better here')
    expect(
      boxNote({ box: band(undefined, false), details }, 'geodesic', {}, 'metric'),
    ).not.toContain('did no better')
  })

  it("says so in the widest row's tip too", () => {
    const [tip] = bandLineTips({ box: band(), details }, 'metric')
    expect(tip).toBe(
      'Widest at one latitude: 600 km along 37.0°N\nTurned rows did no better, so this follows a real parallel',
    )
    const [aligned] = bandLineTips({ box: band(undefined, false), details }, 'metric')
    expect(aligned).toBe('Widest at one latitude: 600 km along 37.0°N')
  })
})

describe('the diagonal test', () => {
  const details = { longLine: 800_000, shortLine: 600_000 }
  const lines = (crossOnShort: number, flat = false) => ({
    kind: 'lines' as const,
    flat,
    crossOnLong: 0.6,
    crossOnShort,
    lines: [
      [
        [-100, 30],
        [-92, 36],
      ],
      [
        [-98, 36],
        [-94, 31],
      ],
    ] as [number, number][][],
  })

  it('describes both lines and where they cross', () => {
    const note = boxNote({ box: lines(0.5), details }, 'geodesic', {}, 'metric')
    expect(note).toContain('two farthest points: 800 km')
    expect(note).toContain('crosses the long one 10% of its length from its midpoint')
    expect(note).toContain('The long line crosses the short one at its midpoint.')
  })

  it("says when the short line doesn't reach the long one, in the note and the tip", () => {
    expect(boxNote({ box: lines(1.4), details }, 'geodesic', {}, 'metric')).toContain(
      'stops before reaching the long one',
    )
    const [long, short] = bandLineTips({ box: lines(1.4, true), details }, 'metric')
    expect(long).toBe('Long line: 800 km on this map, between the two farthest points')
    expect(short).toContain('Stops before reaching the long line')
  })
})

describe('compassSide', () => {
  it('names the side by the direction from the center to its midpoint', () => {
    const c: [number, number] = [-100, 40]
    expect(compassSide(c, [-101, 39], [-99, 39])).toBe('south')
    expect(compassSide(c, [-101, 41], [-99, 41])).toBe('north')
    // A base facing west: its corners' latitudes straddle the center's.
    expect(compassSide(c, [-102, 39.2], [-102, 40.9])).toBe('west')
    expect(compassSide(c, [-98, 40.9], [-98, 39.2])).toBe('east')
  })
})

describe('boxNote for great-circle boxes, from real measurements', () => {
  const poly = (c: [number, number][]): MultiPolygon =>
    rewindForD3({ type: 'MultiPolygon', coordinates: [[[...c, c[0]!]]] })
  /** Narrow at the south, wide at the north; and the same upside down. */
  const narrowSouth = poly([
    [-100.25, 40],
    [-99.75, 40],
    [-99, 42],
    [-101, 42],
  ])
  const narrowNorth = poly([
    [-101, 40],
    [-99, 40],
    [-99.75, 42],
    [-100.25, 42],
  ])
  /** Leaning east as it goes north. */
  const lean = poly([
    [-100, 40],
    [-98, 40],
    [-97, 41.5],
    [-99, 41.5],
  ])
  const noteFor = (geometry: MultiPolygon, boxType: string) => {
    const state = { state: { code: 'XX', name: 'Test' }, geometry, landArea: 0, waterArea: 0 }
    const ctx = { projection: 'geodesic' as const, projectionParams: {}, params: { boxType } }
    const [r] = computeMetric('bbox-fill', [state], ctx)
    expect(r!.box?.kind === 'spherical' && r!.box.sides).toBe(boxType)
    return boxNote(r!, 'geodesic', { boxType }, 'metric')
  }
  const num = (s: string) => Number(s.replace(/,/g, ''))

  it('gives a parallelogram its pairs of equal sides and angles', () => {
    const note = noteFor(lean, 'parallelogram')
    const m = note.match(/opposite angles \(([\d.]+)° and ([\d.]+)°\)/)!
    // Leaning: one pair obtuse, the other acute, adding to a little over 180° on the globe.
    expect(num(m[1]!)).toBeGreaterThan(100)
    expect(num(m[2]!)).toBeLessThan(80)
    expect(num(m[1]!) + num(m[2]!)).toBeGreaterThanOrEqual(180)
    expect(note).toMatch(/opposite sides are equal \([\d.,]+ km and [\d.,]+ km\)/)
  })

  it("puts a trapezoid's obtuse angles at the ends of its shorter base", () => {
    for (const shape of [narrowSouth, narrowNorth]) {
      const note = noteFor(shape, 'trapezoid')
      const m = note.match(
        /one is ([\d.,]+) km long with angles of ([\d.]+)° at its ends, the other ([\d.,]+) km with angles of ([\d.]+)°/,
      )!
      const [a, aAngle, b, bAngle] = [m[1], m[2], m[3], m[4]].map((s) => num(s!))
      expect(a! < b!).toBe(aAngle! > 90)
      expect(b! < a!).toBe(bAngle! > 90)
      expect(note).toMatch(/Its legs are [\d.,]+ km each/)
    }
  })

  it("names the side a Saccheri quadrilateral's base is on", () => {
    expect(noteFor(narrowSouth, 'saccheri')).toContain('its base, on the north side')
    expect(noteFor(narrowNorth, 'saccheri')).toContain('its base, on the south side')
  })
})
