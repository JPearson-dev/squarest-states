import { describe, expect, it } from 'vitest'
import { diagonalParts, planarDiagonals, sphericalDiagonals } from '../diagonals'
import type { Point } from '../planar'

const close = (ring: Point[]): Point[] => [...ring, ring[0]!]

describe('planarDiagonals', () => {
  it('gives a square equal diagonals crossing at both midpoints: 1 on every part', () => {
    const square = close([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ])
    const d = planarDiagonals([square])
    expect(d.long).toBeCloseTo(Math.SQRT2)
    expect(d.short).toBeCloseTo(Math.SQRT2)
    const parts = diagonalParts(d)
    expect(parts.lengths).toBeCloseTo(1)
    expect(parts.longCrossing).toBeCloseTo(1)
    expect(parts.shortCrossing).toBeCloseTo(1)
  })

  it("scores a kite's crossing on the long line, which isn't at its midpoint", () => {
    // Long line (0, −3)–(0, 3); the short line is the widest row, y = 1, from −2 to 2.
    const kite = close([
      [0, 3],
      [-2, 1],
      [0, -3],
      [2, 1],
    ])
    const d = planarDiagonals([kite])
    expect(d.long).toBeCloseTo(6)
    expect(d.short).toBeCloseTo(4)
    const parts = diagonalParts(d)
    expect(parts.lengths).toBeCloseTo(4 / 6)
    // 1 from the middle of a 6-long line: 1 − 2 × 1/6.
    expect(parts.longCrossing).toBeCloseTo(2 / 3)
    expect(parts.shortCrossing).toBeCloseTo(1)
    // The short line runs at right angles to the long one.
    const [[a, b], [c, e]] = d.lines as [[Point, Point], [Point, Point]]
    const dot = (b[0] - a[0]) * (e[0] - c[0]) + (b[1] - a[1]) * (e[1] - c[1])
    expect(dot).toBeCloseTo(0)
  })

  it('scores 0 for the crossing on the short line when it stops before the long one', () => {
    // A chevron: the farthest points are its feet, (−10, 0) and (10, 0); its longest line at
    // right angles to that is at the apex, from y = 8 to 10, which never reaches y = 0.
    const chevron = close([
      [-10, 0],
      [-9, 0],
      [0, 8],
      [9, 0],
      [10, 0],
      [0, 10],
    ])
    const d = planarDiagonals([chevron])
    expect(d.long).toBeCloseTo(20)
    expect(d.short).toBeCloseTo(2)
    expect(d.crossOnShort < 0 || d.crossOnShort > 1).toBe(true)
    expect(diagonalParts(d).shortCrossing).toBe(0)
  })
})

describe('sphericalDiagonals', () => {
  it('matches the flat result for a small square, with geodesic lengths', () => {
    // 1° × 1° at the equator: nearly flat, so nearly a square's diagonals.
    const square: [number, number][] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 0],
    ]
    const d = sphericalDiagonals([square], square.slice(0, 4), 0.5)
    const RAD = Math.PI / 180
    expect(d.long / RAD).toBeCloseTo(Math.SQRT2, 3)
    expect(d.short / d.long).toBeCloseTo(1, 3)
    const parts = diagonalParts(d)
    expect(parts.longCrossing).toBeCloseTo(1, 2)
    expect(parts.shortCrossing).toBeCloseTo(1, 2)
    // Densified [lon, lat] polylines from corner to corner.
    expect(d.lines[0]).toHaveLength(33)
  })
})
