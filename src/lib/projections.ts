import type { Projection, ProjectionId } from './types'

/** Ordered roughly from "truest shape" to "most distorted". See DECISIONS.md for rationale. */
export const PROJECTIONS: readonly Projection[] = [
  {
    id: 'geodesic',
    name: '3D (geodesic)',
    description:
      'Measure on the globe itself, with no flattening. Width and height are measured along the central meridian and parallel.',
  },
  {
    id: 'local',
    name: 'Local (per state)',
    description:
      'Lambert azimuthal equal-area centered on each state. Minimal distortion at state scale; the best flat approximation of true shape.',
  },
  {
    id: 'albers',
    name: 'Albers (US map)',
    description:
      'Albers equal-area conic, the standard USGS/Census map of the US. Matches how most people picture the states.',
  },
  {
    id: 'mercator',
    name: 'Mercator (web map)',
    description:
      'Conformal cylindrical projection used by web maps. Preserves local angles but inflates area toward the poles.',
  },
  {
    id: 'equirectangular',
    name: 'Equirectangular (raw lat/long)',
    description:
      'Latitude and longitude used directly as y and x. Lat/long-defined borders stay straight, but east-west distances are stretched.',
  },
]

export function getProjection(id: ProjectionId): Projection {
  const p = PROJECTIONS.find((p) => p.id === id)
  if (!p) throw new Error(`Unknown projection: ${id}`)
  return p
}
