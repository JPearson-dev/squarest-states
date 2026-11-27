import type { Projection, ProjectionId } from './types'

export const PROJECTIONS: readonly Projection[] = [
  {
    id: 'geodesic',
    name: '3D (geodesic)',
    description: 'Measure distances and areas on the globe itself, with no flattening.',
  },
  {
    id: 'mercator',
    name: 'Mercator',
    description:
      'Conformal cylindrical projection; preserves angles but inflates area toward the poles.',
  },
]

export function getProjection(id: ProjectionId): Projection {
  const p = PROJECTIONS.find((p) => p.id === id)
  if (!p) throw new Error(`Unknown projection: ${id}`)
  return p
}
