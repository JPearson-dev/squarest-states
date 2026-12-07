import type { ProjectionOptions } from './geometry'
import type { ParamValues, Projection, ProjectionId } from './types'

/** Ordered roughly from "truest shape" to "most distorted". See DECISIONS.md for rationale. */
export const PROJECTIONS: readonly Projection[] = [
  {
    id: 'geodesic',
    name: '3D (geodesic)',
    description:
      'Measure on the globe itself, with no flattening. Width and height are measured along the central meridian and parallel.',
    equalArea: true,
    params: [],
  },
  {
    id: 'local',
    name: 'Local (per state)',
    description:
      'Lambert azimuthal equal-area centered on each state. Minimal distortion at state scale; the best flat approximation of true shape.',
    equalArea: true,
    params: [],
  },
  {
    id: 'albers',
    name: 'Albers (US map)',
    description:
      'Albers equal-area conic, the standard USGS/Census map of the US. Matches how most people picture the states.',
    equalArea: true,
    params: [],
  },
  {
    id: 'mercator',
    name: 'Mercator (web map)',
    description:
      'Conformal cylindrical projection used by web maps. Preserves local angles but inflates area toward the poles.',
    equalArea: false,
    params: [],
  },
  {
    id: 'equirectangular',
    name: 'Equirectangular (raw lat/long)',
    description:
      'Latitude and longitude used directly as y and x. Lat/long-defined borders stay straight; east-west distances are stretched unless the standard parallel is moved to the state.',
    equalArea: false,
    params: [
      {
        kind: 'choice',
        key: 'standardParallel',
        label: 'Standard parallel',
        options: [
          { value: 'equator', label: 'Equator (raw lat/long)' },
          { value: 'center', label: "State's center latitude" },
        ],
        default: 'equator',
      },
    ],
  },
]

export function getProjection(id: ProjectionId): Projection {
  const p = PROJECTIONS.find((p) => p.id === id)
  if (!p) throw new Error(`Unknown projection: ${id}`)
  return p
}

export function defaultProjectionParams(projection: Projection): ParamValues {
  return Object.fromEntries(projection.params.map((p) => [p.key, p.default]))
}

/** Translate a projection's UI params into geometry options. */
export function projectionOptions(id: ProjectionId, params: ParamValues): ProjectionOptions {
  return id === 'equirectangular' && params.standardParallel === 'center'
    ? { standardParallel: 'center' }
    : {}
}
