/** Sanity checks of the geometry on real states from the committed boundary data. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  CALCULATION_MAX_SEGMENT_DEGREES,
  parseBoundaries,
  type BoundaryTopology,
} from '../../boundaries/parse'
import { BOUNDARY_SOURCE } from '../../boundaries/source'
import {
  EARTH_RADIUS_M,
  axisAlignedBox,
  exteriorPoints,
  makeProjection,
  projectionCenter,
  planarArea,
  projectShape,
  sphericalArea,
  latLongBox,
  type FlatProjectionId,
} from '..'

const boundaries = parseBoundaries(
  JSON.parse(
    readFileSync(join(process.cwd(), 'public', BOUNDARY_SOURCE.calculation.path), 'utf8'),
  ) as BoundaryTopology,
  { maxSegmentDegrees: CALCULATION_MAX_SEGMENT_DEGREES },
)
const get = (code: string) => boundaries.find((b) => b.state.code === code)!

const aspect = (code: string, id: FlatProjectionId) => {
  const g = get(code).geometry
  const box = axisAlignedBox(
    exteriorPoints(projectShape(makeProjection(id, projectionCenter(g)), g)),
  )
  return box.width / box.height
}

describe('Colorado aspect ratio (≈ 7° × 4° at 39°N)', () => {
  it('is ≈ 1.36 where proportions are locally true', () => {
    expect(aspect('CO', 'local')).toBeCloseTo(1.36, 1)
    expect(aspect('CO', 'mercator')).toBeCloseTo(1.36, 1)
    const g = get('CO').geometry
    const { width, height } = latLongBox(
      g.coordinates.map((p) => p[0]! as [number, number][]),
      projectionCenter(g),
      { rotated: false },
    )
    expect(width / height).toBeCloseTo(1.36, 1)
  })

  it('is ≈ 1.75 in raw lat/long', () => {
    expect(aspect('CO', 'equirectangular')).toBeCloseTo(1.75, 1)
  })

  it('is ≈ 1.36 in equirectangular with the standard parallel at the state', () => {
    const g = get('CO').geometry
    const proj = makeProjection('equirectangular', projectionCenter(g), {
      standardParallel: 'centroid',
    })
    const box = axisAlignedBox(exteriorPoints(projectShape(proj, g)))
    expect(box.width / box.height).toBeCloseTo(1.36, 1)
  })
})

describe('equal-area projections', () => {
  it.each(['local', 'albers'] as const)('%s preserves every state’s area within 0.5%%', (id) => {
    const bad = boundaries
      .map((b) => {
        const flat = planarArea(
          projectShape(makeProjection(id, projectionCenter(b.geometry)), b.geometry),
        )
        return {
          code: b.state.code,
          ratio: (flat * EARTH_RADIUS_M ** 2) / sphericalArea(b.geometry),
        }
      })
      .filter(({ ratio }) => Math.abs(ratio - 1) > 0.005)
    expect(bad).toEqual([])
  })
})

describe('Alaska', () => {
  it.each(['local', 'albers', 'mercator', 'equirectangular'] as const)(
    'is not split by the antimeridian in %s',
    (id) => {
      const g = get('AK').geometry
      const box = axisAlignedBox(
        exteriorPoints(projectShape(makeProjection(id, projectionCenter(g)), g)),
      )
      // Alaska is ~58° of longitude wide; a cut would stretch it across the whole map (≥ π radii).
      expect(box.width).toBeLessThan(2)
    },
  )
})
