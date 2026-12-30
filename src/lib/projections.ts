import type { ProjectionOptions } from './geometry'
import type { ParamValues, Projection, ProjectionId, ResultDetails } from './types'

/** Ordered roughly from "truest shape" to "most distorted". See DECISIONS.md for rationale. */
export const PROJECTIONS: readonly Projection[] = [
  {
    id: 'ellipsoid',
    name: 'Ellipsoid (3D)',
    description:
      "Measure on the globe itself, as the WGS 84 ellipsoid: slightly flattened at the poles, the standard model for GPS and survey data (the Census Bureau's GRS 80 matches it to a fraction of a millimeter). Boxes can follow latitude and longitude lines or geodesics (shortest paths); the detail view says how each one's width and height are measured.",
    equalArea: true,
    params: [],
  },
  {
    id: 'geodesic',
    name: 'Sphere (3D)',
    description:
      "Measure on the globe as a sphere of Earth's mean radius (6,371 km), with no flattening. Simpler than the ellipsoid, and within 0.6% of it. Boxes can follow latitude and longitude lines or great circles; the detail view says how each one's width and height are measured.",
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
      'Latitude and longitude used directly as y and x. Lat/long-defined borders stay straight; east-west distances are stretched unless the standard parallel is moved to the state, which also makes each state’s total area nearly true.',
    equalArea: false,
    params: [
      {
        kind: 'choice',
        key: 'standardParallel',
        label: 'Standard parallel',
        options: [
          { value: 'equator', label: 'Equator (raw lat/long)' },
          { value: 'centroid', label: "State's centroid latitude" },
        ],
        default: 'equator',
      },
    ],
  },
]

/** Whether a projection measures on the globe (3D) rather than on a flat map. */
export const isGlobe = (id: ProjectionId) => id === 'ellipsoid' || id === 'geodesic'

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
  return id === 'equirectangular' && params.standardParallel === 'centroid'
    ? { standardParallel: 'centroid' }
    : {}
}

/**
 * What a projection's areas are: `ground` (true areas, as on the globe), `near-ground` (within
 * about 1%: equirectangular with the standard parallel at the state's centroid) or `map` (the
 * state's area on a world map in that projection, at the map's scale at the equator; larger than
 * the ground area, increasingly so away from the equator).
 */
export function areaKind(id: ProjectionId, params: ParamValues): 'ground' | 'near-ground' | 'map' {
  if (id === 'mercator') return 'map'
  if (id === 'equirectangular')
    return params.standardParallel === 'centroid' ? 'near-ground' : 'map'
  return 'ground'
}

/**
 * The quantities that are map values in a projection: measured on the flat map rather than along
 * a line on the globe. In 3D nothing is. Equal-area maps (local, Albers) keep true areas, but their
 * lengths are map lengths, usually within a few percent of the ground. Centred equirectangular
 * measures box width along the centroid's parallel and height along a meridian, both real lines,
 * unless the box is rotated; its borders are map lengths. Mercator and raw lat/long areas are map
 * areas too (see `areaKind`); raw lat/long box height is a true meridian length unless rotated.
 */
export function mapQuantities(
  id: ProjectionId,
  params: ParamValues,
  rotated = false,
): ReadonlySet<keyof ResultDetails> {
  if (isGlobe(id)) return new Set()
  const keys = new Set<keyof ResultDetails>([
    'perimeter',
    'boxWidth',
    'boxHeight',
    'boxPerimeter',
    // The diagonal test's lines run in any direction, so they're map lengths in every projection.
    'longLine',
    'shortLine',
  ])
  if (id === 'equirectangular' && !rotated) {
    keys.delete('boxHeight')
    if (params.standardParallel === 'centroid') keys.delete('boxWidth')
  }
  if (areaKind(id, params) === 'map') {
    keys.add('area')
    keys.add('idealPerimeter')
  }
  return keys
}

/**
 * How lengths and areas measured in a projection relate to the ground, for display. Empty for
 * projections where areas are true (lengths are near-true at state scale in those too).
 */
export function measurementNote(id: ProjectionId, params: ParamValues): string {
  if (id === 'mercator')
    return "Mercator isn't equal-area: it enlarges areas by about 1/cos²(latitude) (about 1.7× at 40°N), so lengths and areas are as they appear on that map, not on the ground."
  if (id === 'equirectangular' && params.standardParallel === 'centroid')
    return "With the standard parallel at the latitude of the state's centroid (the center of its area), east–west lengths are true along that latitude and stretched or shrunk away from it, but the errors north and south largely cancel: each state's total area is within 0.2% of true (Alaska 1.2%)."
  if (id === 'equirectangular')
    return 'With the equator as the standard parallel, east–west lengths and areas are enlarged by about 1/cos(latitude) (about 1.3× at 40°N), so they are as they appear on that map, not on the ground.'
  return ''
}
