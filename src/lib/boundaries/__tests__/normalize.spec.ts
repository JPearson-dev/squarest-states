import { describe, expect, it } from 'vitest'
import type { MultiPolygon, Polygon } from 'geojson'
import {
  densify,
  longitudeRange,
  rewindForD3,
  toMultiPolygon,
  unwrapLongitudes,
} from '../normalize'

const ccwSquare = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
  [0, 0],
]
const mp = (...polys: number[][][][]): MultiPolygon => ({
  type: 'MultiPolygon',
  coordinates: polys,
})

describe('toMultiPolygon', () => {
  it('wraps a Polygon', () => {
    const p: Polygon = { type: 'Polygon', coordinates: [ccwSquare] }
    expect(toMultiPolygon(p)).toEqual(mp([ccwSquare]))
  })
})

describe('unwrapLongitudes', () => {
  it('leaves ordinary shapes alone', () => {
    const g = mp([ccwSquare])
    expect(unwrapLongitudes(g)).toBe(g)
  })

  it('shifts eastern parts of an antimeridian-straddling shape west by 360°', () => {
    const west = [
      [-170, 50],
      [-169, 50],
      [-169, 51],
      [-170, 50],
    ]
    const east = [
      [179, 52],
      [179.5, 52],
      [179.5, 52.5],
      [179, 52],
    ]
    const out = unwrapLongitudes(mp([west], [east]))
    expect(longitudeRange(out)).toEqual([-181, -169])
  })
})

describe('densify', () => {
  it('splits long edges into steps no larger than maxStep', () => {
    const out = densify(mp([ccwSquare]), 0.25)
    const ring = out.coordinates[0]![0]!
    expect(ring).toHaveLength(17) // 4 edges × 4 steps + closing point
    for (let i = 0; i < ring.length - 1; i++) {
      const [x0, y0] = ring[i]!
      const [x1, y1] = ring[i + 1]!
      expect(Math.max(Math.abs(x1! - x0!), Math.abs(y1! - y0!))).toBeLessThanOrEqual(0.25 + 1e-12)
    }
    expect(ring[0]).toEqual(ring[ring.length - 1])
  })

  it('keeps short edges unchanged', () => {
    expect(densify(mp([ccwSquare]), 2)).toEqual(mp([ccwSquare]))
  })
})

describe('rewindForD3', () => {
  it('makes exterior rings clockwise and holes counter-clockwise', () => {
    const outerCcw = [
      [0, 0],
      [4, 0],
      [4, 4],
      [0, 4],
      [0, 0],
    ]
    const holeCw = [
      [1, 1],
      [1, 2],
      [2, 2],
      [2, 1],
      [1, 1],
    ]
    const out = rewindForD3(mp([outerCcw, holeCw]))
    expect(out.coordinates[0]![0]).toEqual([...outerCcw].reverse())
    expect(out.coordinates[0]![1]).toEqual([...holeCw].reverse())
  })
})
