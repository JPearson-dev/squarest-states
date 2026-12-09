import { describe, expect, it } from 'vitest'
import type { MultiPolygon } from 'geojson'
import {
  axisAlignedBox,
  convexHull,
  minAreaRect,
  minSquare,
  planarArea,
  planarPerimeter,
  sphericalPerimeter,
  type Point,
  type PlanarShape,
} from '..'

const rect = (w: number, h: number): Point[] => [
  [0, 0],
  [w, 0],
  [w, h],
  [0, h],
  [0, 0],
]
const rotate = (pts: Point[], a: number): Point[] =>
  pts.map(([x, y]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)])

const lShape: Point[] = [
  [0, 0],
  [2, 0],
  [2, 1],
  [1, 1],
  [1, 2],
  [0, 2],
  [0, 0],
]

describe('planarArea / planarPerimeter', () => {
  it('measures a unit square', () => {
    expect(planarArea([[rect(1, 1)]])).toBeCloseTo(1)
    expect(planarPerimeter([[rect(1, 1)]])).toBeCloseTo(4)
  })

  it('ignores ring orientation', () => {
    expect(planarArea([[[...rect(2, 1)].reverse()]])).toBeCloseTo(2)
  })

  it('subtracts holes from area but counts them in perimeter', () => {
    const hole: Point[] = [
      [1, 1],
      [2, 1],
      [2, 2],
      [1, 2],
      [1, 1],
    ]
    const shape: PlanarShape = [[rect(3, 3), hole]]
    expect(planarArea(shape)).toBeCloseTo(8)
    expect(planarPerimeter(shape)).toBeCloseTo(16)
  })

  it('sums the parts of a multi-part shape', () => {
    expect(planarArea([[rect(1, 1)], [rect(2, 1)]])).toBeCloseTo(3)
  })

  it('measures an L-shape', () => {
    expect(planarArea([[lShape]])).toBeCloseTo(3)
    expect(planarPerimeter([[lShape]])).toBeCloseTo(8)
  })
})

describe('convexHull', () => {
  it('drops the L-shape notch', () => {
    expect(convexHull(lShape)).toHaveLength(5)
  })
})

describe('bounding boxes', () => {
  it('axis-aligned box of a rectangle', () => {
    const b = axisAlignedBox(rect(2, 1))
    expect([b.width, b.height]).toEqual([2, 1])
  })

  it('finds a rotated square as 1×1 rather than its √2 axis-aligned box', () => {
    const pts = rotate(rect(1, 1), Math.PI / 4)
    expect(axisAlignedBox(pts).width).toBeCloseTo(Math.SQRT2)
    const b = minAreaRect(pts)
    expect(b.width * b.height).toBeCloseTo(1)
  })

  it('recovers a rotated rectangle', () => {
    const b = minAreaRect(rotate(rect(3, 1), 0.3))
    expect([Math.max(b.width, b.height), Math.min(b.width, b.height)]).toEqual([
      expect.closeTo(3),
      expect.closeTo(1),
    ])
  })

  it('takes the side closer to the x axis as the width', () => {
    // Long side turned 1.2 rad (≈ 69°) from x: the short side is nearer, at 1.2 − π/2.
    const b = minAreaRect(rotate(rect(3, 1), 1.2))
    expect(b.width).toBeCloseTo(1)
    expect(b.height).toBeCloseTo(3)
    expect(b.angle).toBeCloseTo(1.2 - Math.PI / 2)
    expect(minAreaRect(rotate(rect(3, 1), 0.3)).angle).toBeCloseTo(0.3)
  })

  it('smallest square of a 2×1 rectangle has side 2', () => {
    expect(minSquare(rect(2, 1)).width).toBeCloseTo(2)
  })

  it('smallest square of a thin diagonal bar is found where width = height', () => {
    // A 4 × 0.1 bar: aligned, the square needs side 4; turned 45°, (4 + 0.1)/√2 ≈ 2.899.
    const s = minSquare(rect(4, 0.1))
    expect(s.width).toBeCloseTo(4.1 / Math.SQRT2, 6)
    expect(s.width).toBe(s.height)
  })

  it('square corners enclose the shape', () => {
    const s = minSquare(lShape)
    const xs = s.corners.map((c) => c[0])
    expect(Math.min(...xs)).toBeLessThanOrEqual(0 + 1e-9)
  })
})

describe('sphericalPerimeter', () => {
  it('counts every edge of a ring, including the closing one', () => {
    // A 1° × 1° box at the equator with no densifying: four edges of ≈ 111 km each.
    const g: MultiPolygon = {
      type: 'MultiPolygon',
      coordinates: [
        [
          [
            [0, 0],
            [0, 1],
            [1, 1],
            [1, 0],
            [0, 0],
          ],
        ],
      ],
    }
    expect(sphericalPerimeter(g) / 1000).toBeCloseTo(4 * 111.2, 0)
  })
})
