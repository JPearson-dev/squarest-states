import type { BoundaryId } from '../types'

/** Metadata about the committed boundary files. Keep in sync with scripts/build-boundaries.mjs. */
export const BOUNDARY_SOURCE = {
  name: 'US Census Bureau cartographic boundary files',
  year: 2024,
  url: 'https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html',
  license: 'Public domain (US federal government work)',
  /** Used for calculations. */
  calculation: { scale: '1:500,000', detailMeters: 250, path: 'data/states-500k.topo.json' },
  /**
   * Used only for drawing the list's small outlines: the calculation data simplified, keeping every
   * island. The detail view draws the calculation data itself.
   */
  display: {
    description: 'simplified from the same data (every island kept)',
    path: 'data/states-display.topo.json',
  },
  /** Where the water boundaries come from (`BOUNDARY_SETS`: water and lakes). */
  water: {
    name: 'US Census Bureau TIGER/Line state boundaries',
    url: 'https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html',
  },
} as const

export interface BoundarySet {
  id: BoundaryId
  name: string
  description: string
  /** Its files under the site's base: for calculations, and simplified for drawing. */
  calculationPath: string
  displayPath: string
  /** Keeps only each state's mainland (see `mainlandOnly`) from those files. */
  mainland?: boolean
}

/**
 * The outlines states can be measured with, from the most water to the least. Land borders are the
 * default. The water sets add each state's water out to its TIGER/Line boundary, with the land
 * file's coastline; built by scripts/build-boundaries.mjs.
 */
export const BOUNDARY_SETS: readonly BoundarySet[] = [
  {
    id: 'water',
    name: 'Land and state waters',
    description:
      "Out to the state's full boundary: the sea out to 3 nautical miles (9 for Texas and Florida's Gulf coast), and its part of the Great Lakes, to the Canadian border.",
    calculationPath: 'data/states-water-500k.topo.json',
    displayPath: 'data/states-water-display.topo.json',
  },
  {
    id: 'lakes',
    name: 'Land and Great Lakes',
    description:
      "Land borders plus the state's part of the Great Lakes, to the Canadian border. No sea.",
    calculationPath: 'data/states-lakes-500k.topo.json',
    displayPath: 'data/states-lakes-display.topo.json',
  },
  {
    id: 'land',
    name: 'Land borders',
    description:
      'Clipped at the coastline, sea and Great Lakes left out. Lakes, rivers and some bays inside the coastline are included.',
    calculationPath: BOUNDARY_SOURCE.calculation.path,
    displayPath: BOUNDARY_SOURCE.display.path,
  },
  {
    id: 'mainland',
    name: 'Mainland only',
    description:
      "Land borders, keeping only each state's largest piece of land, so islands are left out. Michigan keeps both peninsulas and Hawaii its eight main islands.",
    calculationPath: BOUNDARY_SOURCE.calculation.path,
    displayPath: BOUNDARY_SOURCE.display.path,
    mainland: true,
  },
]

export const DEFAULT_BOUNDARY: BoundaryId = 'land'

export function getBoundarySet(id: BoundaryId = DEFAULT_BOUNDARY): BoundarySet {
  const b = BOUNDARY_SETS.find((b) => b.id === id)
  if (!b) throw new Error(`Unknown boundary set: ${id}`)
  return b
}
