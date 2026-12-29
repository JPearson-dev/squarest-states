import type { MultiPolygon, Polygon } from 'geojson'
import { feature } from 'topojson-client'
import type { GeometryCollection, Topology } from 'topojson-specification'
import { STATES } from '../states'
import type { StateBoundary } from '../types'
import { densify, rewindForD3, toMultiPolygon, unwrapLongitudes } from './normalize'
import { mainlandOnly } from './mainland'
import type { BoundarySet } from './source'

interface CensusProperties {
  STUSPS: string
  NAME: string
  ALAND: number
  AWATER: number
}

export type BoundaryTopology = Topology<{ states: GeometryCollection<CensusProperties> }>

export interface ParseOptions {
  /** Max edge length in degrees before densifying; omit to skip (e.g. for display outlines). */
  maxSegmentDegrees?: number
}

/** Default edge length for calculation data; see `densify`. */
export const CALCULATION_MAX_SEGMENT_DEGREES = 0.05

/**
 * Turn the committed TopoJSON into one normalized `StateBoundary` per state, in `STATES` order.
 * Throws if any of the 50 states is missing or duplicated, or if an unknown feature appears.
 */
export function parseBoundaries(
  topology: BoundaryTopology,
  options: ParseOptions = {},
): StateBoundary[] {
  const collection = feature(topology, topology.objects.states)
  const byCode = new Map<string, StateBoundary>()
  const known = new Map(STATES.map((s) => [s.code, s]))

  for (const f of collection.features) {
    const { STUSPS, ALAND, AWATER } = f.properties
    const state = known.get(STUSPS)
    if (!state) throw new Error(`Unexpected feature in boundary data: ${STUSPS}`)
    if (byCode.has(STUSPS)) throw new Error(`Duplicate feature in boundary data: ${STUSPS}`)
    if (f.geometry?.type !== 'Polygon' && f.geometry?.type !== 'MultiPolygon')
      throw new Error(`Unexpected geometry for ${STUSPS}: ${f.geometry?.type}`)

    let geometry: MultiPolygon = unwrapLongitudes(
      toMultiPolygon(f.geometry as Polygon | MultiPolygon),
    )
    if (options.maxSegmentDegrees) geometry = densify(geometry, options.maxSegmentDegrees)
    geometry = rewindForD3(geometry)

    byCode.set(STUSPS, { state, geometry, landArea: ALAND, waterArea: AWATER })
  }

  const missing = STATES.filter((s) => !byCode.has(s.code)).map((s) => s.code)
  if (missing.length) throw new Error(`Boundary data is missing: ${missing.join(', ')}`)
  return STATES.map((s) => byCode.get(s.code)!)
}

/** A boundary set's states from its file (`calculationPath` or `displayPath`), parsed. */
export function parseBoundarySet(
  set: BoundarySet,
  topology: BoundaryTopology,
  options: ParseOptions = {},
): StateBoundary[] {
  const boundaries = parseBoundaries(topology, options)
  return set.mainland ? mainlandOnly(boundaries) : boundaries
}
