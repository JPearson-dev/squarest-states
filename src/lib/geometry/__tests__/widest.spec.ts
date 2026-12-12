import { describe, expect, it } from 'vitest'
import { planarArea, type Point } from '../planar'
import { rotatedWidestBox, widestBox } from '../widest'

const close = (ring: Point[]): Point[] => [...ring, ring[0]!]
/** Whether every point of `ring` is inside `band` (or within `eps` of its edge), by row. */
function inside(band: Point[], ring: Point[], eps = 1e-9) {
  return ring.every(([x, y]) => {
    const xs: number[] = []
    for (let i = 0; i + 1 < band.length; i++) {
      const [x0, y0] = band[i]!
      const [x1, y1] = band[i + 1]!
      if (y < Math.min(y0, y1) - eps || y > Math.max(y0, y1) + eps || y0 === y1) continue
      xs.push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0))
    }
    return xs.length >= 2 && x >= Math.min(...xs) - eps && x <= Math.max(...xs) + eps
  })
}

describe('widestBox', () => {
  // An L: 4 wide along the bottom (y 0–1), 1 wide above it up to y = 3.
  const L = close([
    [0, 0],
    [4, 0],
    [4, 1],
    [1, 1],
    [1, 3],
    [0, 3],
  ])

  it('takes the widest row as width and the full extent as height', () => {
    const b = widestBox([L])
    expect(b.width).toBeCloseTo(4)
    expect(b.height).toBeCloseTo(3)
    expect(b.lines[0]![0]![0]).toBeCloseTo(0)
    expect(b.lines[0]![1]![0]).toBeCloseTo(4)
  })

  it('centers a band that wide on every row, so it holds the shape and its area is width × height', () => {
    const b = widestBox([L], { samples: 600 })
    expect(inside(b.ring!, L, 1e-2)).toBe(true)
    expect(planarArea([[b.ring!]])).toBeCloseTo(b.width * b.height, 1)
  })

  it('follows a slanted shape, where a straight box of that width would cut it off', () => {
    // Each row is 2 wide, shifted right by 1 per unit up: a rectangle 2 wide would miss its ends.
    const slant = close([
      [0, 0],
      [2, 0],
      [5, 3],
      [3, 3],
    ])
    const b = widestBox([slant], { samples: 300 })
    expect(b.width).toBeCloseTo(2)
    expect(b.height).toBeCloseTo(3)
    // Within half a sampled step: the top and bottom edges take the nearest sampled row's middle.
    expect(inside(b.ring!, slant, (0.5 * 3) / 300 + 1e-9)).toBe(true)
  })

  it('measures across gaps, between the outermost land in a row', () => {
    const left = close([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ])
    const right = close([
      [5, 0.5],
      [6, 0.5],
      [6, 2],
      [5, 2],
    ])
    expect(widestBox([left, right]).width).toBeCloseTo(6)
  })

  it('takes the longest column as height for `both`, with no band', () => {
    const b = widestBox([L], { both: true })
    expect(b.width).toBeCloseTo(4)
    expect(b.height).toBeCloseTo(3)
    expect(b.ring).toBeUndefined()
    expect(b.lines).toHaveLength(2)
    // A diagonal strip: no single column spans its full height.
    const strip = close([
      [0, 0],
      [1, 0],
      [4, 3],
      [3, 3],
    ])
    expect(widestBox([strip], { both: true }).height).toBeCloseTo(1)
    expect(widestBox([strip]).height).toBeCloseTo(3)
  })

  it('scales row widths, e.g. by cos latitude in 3D', () => {
    // Wider in degrees at the top, but the top row is scaled down more.
    const trapezoid = close([
      [0, 0],
      [2, 0],
      [2.5, 1],
      [-0.5, 1],
    ])
    expect(widestBox([trapezoid], { scale: (v) => (v > 0.5 ? 0.5 : 1) }).width).toBeCloseTo(2)
  })
})

describe('rotatedWidestBox', () => {
  it('turns the rows to the smallest band, never larger than unturned', () => {
    // A long thin strip at 30°: unturned, its widest row is long and its band huge.
    const c = Math.cos(Math.PI / 6)
    const s = Math.sin(Math.PI / 6)
    const strip = close(
      (
        [
          [0, 0],
          [10, 0],
          [10, 1],
          [0, 1],
        ] as Point[]
      ).map(([x, y]) => [x * c - y * s, x * s + y * c] as Point),
    )
    const turned = rotatedWidestBox([strip], false)
    const flat = widestBox([strip])
    expect(turned.width * turned.height).toBeLessThan(flat.width * flat.height)
    expect(turned.width * turned.height).toBeCloseTo(10, 1)
  })
})
