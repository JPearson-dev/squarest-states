import { geoArea, geoDistance } from 'd3-geo'
import { describe, expect, it } from 'vitest'
import { greatCircleBox, type GreatCircleSides } from '../greatCircleBoxes'
import { latLongBox } from '../latLongBox'
import { add, cross, eastNorth, normalize, toLonLat, toVec, turned, type Vec } from '../sphere'

const RAD = Math.PI / 180
const center: [number, number] = [-100, 40]

/**
 * Points along a polygon drawn in the gnomonic projection at `c` (x axis turned `θ` from east
 * toward north), so its sides are great circles, plus a point inside.
 */
function gnomonicPolygon(c: [number, number], θ: number, corners: [number, number][]) {
  const c0 = toVec(c)
  const f = turned(c0, eastNorth(c0)[0], θ)
  const n = cross(f.c, f.e)
  const at = (u: number, v: number) => toLonLat(normalize(add(add(f.c, f.e, u), n, v)), c[0])
  const pts: [number, number][] = []
  corners.forEach(([u0, v0], i) => {
    const [u1, v1] = corners[(i + 1) % corners.length]!
    for (let k = 0; k < 40; k++) pts.push(at(u0 + ((u1 - u0) * k) / 40, v0 + ((v1 - v0) * k) / 40))
  })
  const mid = corners.reduce(([a, b], [u, v]) => [a + u / 4, b + v / 4], [0, 0])
  pts.push(at(mid[0], mid[1]))
  return { pts, ring: [...corners.map(([u, v]) => at(u, v)), at(...corners[0]!)] }
}

/** Area of a closed [lon, lat] ring whichever way it's wound. */
const ringArea = (ring: [number, number][]) => {
  const a = geoArea({ type: 'Polygon', coordinates: [ring] })
  return Math.min(a, 4 * Math.PI - a)
}

const t = (deg: number) => Math.tan(deg * RAD)

describe('greatCircleBox', () => {
  // `equal`: pairs of corners whose angles match; `right`: corners at 90°.
  const cases: {
    sides: GreatCircleSides
    corners: [number, number][]
    equal: [number, number][]
    right: number[]
  }[] = [
    // Centered rectangle, 8° × 3°.
    {
      sides: 'rectangle',
      corners: [
        [-t(4), -t(1.5)],
        [t(4), -t(1.5)],
        [t(4), t(1.5)],
        [-t(4), t(1.5)],
      ],
      equal: [
        [0, 1],
        [0, 2],
        [0, 3],
      ],
      right: [],
    },
    // Saccheri: base along the x axis through the center, top 3° up.
    {
      sides: 'saccheri',
      corners: [
        [-t(4), 0],
        [t(4), 0],
        [t(4), t(3)],
        [-t(4), t(3)],
      ],
      equal: [
        [0, 1],
        [2, 3],
      ],
      right: [0, 1],
    },
    // Centered parallelogram, leaning.
    {
      sides: 'parallelogram',
      corners: [
        [-0.06, -0.03],
        [0.04, -0.03],
        [0.06, 0.03],
        [-0.04, 0.03],
      ],
      equal: [
        [0, 2],
        [1, 3],
      ],
      right: [],
    },
    // Isosceles trapezoid about the y axis, wider at the bottom.
    {
      sides: 'trapezoid',
      corners: [
        [-0.07, -0.03],
        [0.07, -0.03],
        [0.03, 0.03],
        [-0.03, 0.03],
      ],
      equal: [
        [0, 1],
        [2, 3],
      ],
      right: [],
    },
  ]

  it.each(cases)('recovers a known $sides', ({ sides, corners, equal, right }) => {
    const { pts, ring } = gnomonicPolygon(center, 25 * RAD, corners)
    const b = greatCircleBox(pts, [-99, 40.5], { sides, rotated: true })
    expect(b.area / ringArea(ring)).toBeCloseTo(1, 4)
    expect(ringArea(b.ring) / b.area).toBeCloseTo(1, 6)
    const deg = b.angles.map((a) => a / RAD)
    // Every great-circle quadrilateral's angles add up to 360° plus its area.
    expect(deg.reduce((s, a) => s + a, 0)).toBeCloseTo(360 + b.area / RAD, 6)
    for (const [i, j] of equal) expect(deg[j]).toBeCloseTo(deg[i]!, 3)
    for (const i of right) expect(deg[i]).toBeCloseTo(90, 3)
  })

  it("puts a trapezoid's center where its bimedians cross", () => {
    const { pts } = gnomonicPolygon(center, 25 * RAD, cases[2]!.corners)
    const b = greatCircleBox(pts, [-99, 40.5], { sides: 'trapezoid', rotated: true })
    const c = b.corners.map(toVec)
    const mid = (i: number) => normalize(add(c[i]!, c[(i + 1) % 4]!))
    const c0 = toVec(b.center)
    // On the great circle through each pair of opposite sides' midpoints.
    for (const [i, j] of [
      [3, 1],
      [0, 2],
    ] as const) {
      const n = normalize(cross(mid(i), mid(j)))
      expect(Math.abs(c0[0] * n[0] + c0[1] * n[1] + c0[2] * n[2])).toBeLessThan(1e-9)
    }
  })

  it('measures a rectangle along its lines of symmetry, width closer to east–west', () => {
    const { pts } = gnomonicPolygon(center, 60 * RAD, cases[0]!.corners)
    const b = greatCircleBox(pts, center, { sides: 'rectangle', rotated: true })
    // Its 8° axis is turned 60° from east, so the 3° one is the width.
    expect(b.width / RAD).toBeCloseTo(3, 3)
    expect(b.height / RAD).toBeCloseTo(8, 3)
    expect(geoDistance(b.center, center) / RAD).toBeLessThan(1e-4)
    // Sides are shorter than the lines through the middle.
    expect(b.lengths[b.widthAlongFirst ? 0 : 1]! / b.width).toBeLessThan(1)
  })

  it('keeps aligned boxes symmetric about a meridian', () => {
    const { pts } = gnomonicPolygon(center, 25 * RAD, cases[0]!.corners)
    for (const sides of ['rectangle', 'trapezoid', 'saccheri'] as const) {
      const b = greatCircleBox(pts, center, { sides, rotated: false })
      const [c0, c1, c2, c3] = b.corners as [
        [number, number],
        [number, number],
        [number, number],
        [number, number],
      ]
      // Mirror pairs across the meridian: same latitude, longitudes equally far either side.
      expect(c1[1]).toBeCloseTo(c0[1], 6)
      expect(c2[1]).toBeCloseTo(c3[1], 6)
      expect(c0[0] + c1[0]).toBeCloseTo(c2[0] + c3[0], 6)
    }
    // A turned shape needs a bigger aligned box than a rotated one.
    const rotated = greatCircleBox(pts, center, { sides: 'rectangle', rotated: true })
    const aligned = greatCircleBox(pts, center, { sides: 'rectangle', rotated: false })
    expect(aligned.area).toBeGreaterThan(rotated.area * 1.2)
  })

  it('makes squares with equal width and height', () => {
    const { pts } = gnomonicPolygon(center, 45 * RAD, [
      [-t(2), -t(2)],
      [t(2), -t(2)],
      [t(2), t(2)],
      [-t(2), t(2)],
    ])
    const s = greatCircleBox(pts, center, { sides: 'rectangle', rotated: true, square: true })
    expect(s.width).toBeCloseTo(s.height, 9)
    expect(s.width / RAD).toBeCloseTo(4, 3)
  })
})

describe('latLongBox', () => {
  /** A lat/long box around pole P (lon, lat), spanning the given ranges around it, as one ring. */
  function boxAround(pole: [number, number], lon: [number, number], lat: [number, number]) {
    const P = toVec(pole)
    const c = toVec(center)
    const b1 = normalize(add(c, P, -(c[0] * P[0] + c[1] * P[1] + c[2] * P[2])))
    const b2 = cross(P, b1)
    const at = (λ: number, φ: number): [number, number] => {
      const [l, f] = [λ * RAD, φ * RAD]
      const v: Vec = add(
        add(add([0, 0, 0], b1, Math.cos(f) * Math.cos(l)), b2, Math.cos(f) * Math.sin(l)),
        P,
        Math.sin(f),
      )
      return toLonLat(v, center[0])
    }
    const ring: [number, number][] = []
    for (let i = 0; i <= 40; i++) ring.push(at(lon[0] + ((lon[1] - lon[0]) * i) / 40, lat[1]))
    for (let i = 0; i <= 40; i++) ring.push(at(lon[1] - ((lon[1] - lon[0]) * i) / 40, lat[0]))
    ring.push(ring[0]!)
    const area = (lon[1] - lon[0]) * RAD * (Math.sin(lat[1] * RAD) - Math.sin(lat[0] * RAD))
    const mid = at((lon[0] + lon[1]) / 2, (lat[0] + lat[1]) / 2)
    return { ring, area, mid }
  }

  it('is the ordinary lat/long box around the real pole', () => {
    const ring: [number, number][] = [
      [-109, 37],
      [-102, 37],
      [-102, 41],
      [-109, 41],
      [-109, 37],
    ]
    const b = latLongBox([ring], [-105.5, 39], { rotated: false })
    expect(b.truePole).toBe(true)
    expect(b.height / RAD).toBeCloseTo(4, 9)
    expect(b.width / RAD).toBeCloseTo(7 * Math.cos(39 * RAD), 9)
    expect(b.area).toBeCloseTo(7 * RAD * (Math.sin(41 * RAD) - Math.sin(37 * RAD)), 12)
  })

  it('finds the pole of a box drawn around another one', () => {
    const { ring, area, mid } = boxAround([-40, 10], [-6, 6], [20, 26])
    const b = latLongBox([ring], mid, { rotated: true })
    expect(b.truePole).toBe(false)
    expect(b.area / area).toBeLessThan(1 + 1e-3)
    // The real pole needs a much bigger box.
    expect(latLongBox([ring], mid, { rotated: false }).area).toBeGreaterThan(area * 1.2)
  })
})
