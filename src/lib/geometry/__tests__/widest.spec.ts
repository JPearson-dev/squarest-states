import { describe, expect, it } from 'vitest'
import { planarArea, type Point } from '../planar'
import { rotatedWidestBox, tautString, widestBox } from '../widest'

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

  it('keeps a sliver at the bottom from swinging the band out, while still holding it', () => {
    // A 10 × 4 rectangle with a thin point below its right side: rows there hold under 10% of
    // the width, so they keep the rectangle's middle (5) instead of their own (about 8.5–9).
    const spiked = close([
      [0, 1],
      [8, 1],
      [9, 0],
      [9, 1],
      [10, 1],
      [10, 5],
      [0, 5],
    ])
    const b = widestBox([spiked], { samples: 400 })
    expect(Math.max(...b.ring!.map(([x]) => x))).toBeCloseTo(10)
    expect(inside(b.ring!, spiked, 1e-9)).toBe(true)
  })

  it('moves a sliver row only as far as needed to hold it', () => {
    // The point sticks out right of the rectangle, so the band must shift there to hold it.
    const spiked = close([
      [0, 1],
      [10, 1],
      [12, 0],
      [11, 1],
      [10, 1],
      [10, 5],
      [0, 5],
    ])
    const b = widestBox([spiked], { samples: 400 })
    expect(inside(b.ring!, spiked, 1e-2)).toBe(true)
    expect(Math.max(...b.ring!.map(([x]) => x))).toBeLessThan(12.1)
  })

  it('holds small islands between sampled rows, and runs straight past gaps', () => {
    const main = close([
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ])
    // A tiny island right of the main body, between two of 20 sampled rows (steps of 0.5).
    const island = close([
      [10.5, 5.05],
      [11, 5.05],
      [11, 5.2],
      [10.5, 5.2],
    ])
    const b = widestBox([main, island], { samples: 20 })
    expect(inside(b.ring!, island)).toBe(true)
    expect(inside(b.ring!, main)).toBe(true)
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

describe('tautString', () => {
  it('runs straight where every gate allows it, at any height spacing', () => {
    const vs = [0, 1, 1.5, 4, 5]
    const gates: [number, number][] = [
      [-1, 3],
      [0, 2],
      [1, 5],
      [-2, 1.5],
      [-9, 9],
    ]
    const xs = tautString(vs, gates)
    expect(new Set(xs).size).toBe(1)
    xs.forEach((x, k) => {
      expect(x).toBeGreaterThanOrEqual(gates[k]![0])
      expect(x).toBeLessThanOrEqual(gates[k]![1])
    })
  })

  it('bends only at gate ends, taking the shortest way around them', () => {
    // Must be at 0 at height 0 and at 10 at height 10, free in between except at height 5,
    // which must be at most 2: the line bends there, at the gate's end, in straight runs.
    const vs = [0, 2.5, 5, 7.5, 10]
    const gates: [number, number][] = [
      [0, 0],
      [-99, 99],
      [-99, 2],
      [-99, 99],
      [10, 10],
    ]
    const xs = tautString(vs, gates)
    xs.forEach((x, k) => expect(x).toBeCloseTo([0, 1, 2, 6, 10][k]!))
  })
})
