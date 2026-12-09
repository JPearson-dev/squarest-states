/**
 * Where a result's box width and height were measured, for the detail view. Widths of the same
 * state differ a lot between projections (Alaska: 1,750–3,980 mi) because each measures along a
 * different line or at a different scale, so the note names the line and the scale there.
 */
import type { MetricResult, ParamValues, ProjectionId } from '@/lib'
import { exactLength, formatLength, type Units } from './format'

const RAD = Math.PI / 180

/** d3's geoAlbers: standard parallels 29.5°N and 45.5°N, central meridian 96°W. */
const ALBERS_N = (Math.sin(29.5 * RAD) + Math.sin(45.5 * RAD)) / 2
const ALBERS_C = Math.cos(29.5 * RAD) ** 2 + 2 * ALBERS_N * Math.sin(29.5 * RAD)
const ALBERS_MERIDIAN = -96

/**
 * A run of note text; `title` is extra detail for a hover tip, which is a value (a number or
 * coordinate) unless `prose`.
 */
export type NotePart = { text: string; title?: string; prose?: boolean }

// Text with tips is written into the sentences as `OPEN text SPLIT title CLOSE` (PROSE in place
// of SPLIT for a prose tip), so the sentences
// can stay plain template strings, and split into parts at the end. Private-use characters, which
// never occur in the note's own text.
const OPEN = '\uE000'
const SPLIT = '\uE001'
const CLOSE = '\uE002'
const PROSE = '\uE003'
const mark = (text: string, title: string) => OPEN + text + SPLIT + title + CLOSE
const define = (text: string, title: string) => OPEN + text + PROSE + title + CLOSE
const CENTROID = define('centroid', 'The center of its area, computed on the globe')

/** Degrees, minutes and seconds, e.g. 61°18′22″. */
export function dms(degrees: number): string {
  const totalSeconds = Math.round(Math.abs(degrees) * 3600)
  const d = Math.floor(totalSeconds / 3600)
  const m = Math.floor((totalSeconds % 3600) / 60)
  const sec = totalSeconds % 60
  return `${d}°${String(m).padStart(2, '0')}′${String(sec).padStart(2, '0')}″`
}

/** A coordinate shown to 0.1°, with the hover tip showing it wasn't rounded beyond that. */
function coordinate(v: number, positive: string, negative: string): string {
  const hemi = v < 0 ? negative : positive
  const shown = `${Math.abs(v).toFixed(1)}°${hemi}`
  return mark(shown, `${dms(v)}${hemi} (${Math.abs(v).toFixed(4)}°${hemi})`)
}
const lat = (v: number) => coordinate(v, 'N', 'S')
/** Longitude, wrapped into −180…180 (Alaska's are unwrapped past −180). */
const lon = (v: number) => coordinate(((((v + 180) % 360) + 360) % 360) - 180, 'E', 'W')

function toParts(note: string): NotePart[] {
  const parts: NotePart[] = []
  for (const chunk of note.split(OPEN)) {
    const [marked, rest] = chunk.includes(CLOSE) ? chunk.split(CLOSE) : [undefined, chunk]
    if (marked !== undefined) {
      const prose = marked.includes(PROSE)
      const [text, title] = marked.split(prose ? PROSE : SPLIT) as [string, string]
      parts.push(prose ? { text, title, prose } : { text, title })
    }
    if (rest) parts.push({ text: rest })
  }
  return parts
}
const percent = (factor: number) => `${Math.abs(Math.round((factor - 1) * 100))}%`
const times = (factor: number) => `${factor.toFixed(1)}×`

/** True when the planar box's sides aren't along the map axes (a rotated box). */
export function isRotated(corners: readonly [number, number][]): boolean {
  const [a, b] = corners as [[number, number], [number, number]]
  const dx = Math.abs(b[0] - a[0])
  const dy = Math.abs(b[1] - a[1])
  return Math.min(dx, dy) > 1e-9 * Math.max(dx, dy)
}

/**
 * The note as text runs; coordinates and lengths carry a more exact value as a hover tip
 * (coordinates in degrees, minutes and seconds, and decimal degrees).
 */
export function boxNote(
  result: Pick<MetricResult, 'box' | 'center' | 'details'>,
  projection: ProjectionId,
  params: ParamValues,
  units: Units,
): NotePart[] {
  return toParts(boxNoteText(result, projection, params, units))
}

function boxNoteText(
  result: Pick<MetricResult, 'box' | 'center' | 'details'>,
  projection: ProjectionId,
  params: ParamValues,
  units: Units,
): string {
  const { box, center, details } = result
  if (!box || details.boxWidth === undefined) return ''

  if (box.kind === 'lonlat') {
    const lats = box.ring.map(([, φ]) => φ)
    const south = Math.min(...lats)
    const north = Math.max(...lats)
    const mid = (south + north) / 2
    const at = (φ: number) => {
      const width = (details.boxWidth! * Math.cos(φ * RAD)) / Math.cos(mid * RAD)
      return mark(formatLength(width, units), exactLength(width, units))
    }
    return (
      `Box width is the longitude span measured along ${lat(mid)}, the parallel halfway between ` +
      `the box's northern and southern edges. Its southern edge (${lat(south)}) is ` +
      `${at(south)} long and its northern edge (${lat(north)}) is ${at(north)}. ` +
      `Box height is the latitude span, measured along a meridian.`
    )
  }

  if (box.kind === 'spherical') {
    const [λ, φ] = box.center
    const length = (m: number) => mark(formatLength(m, units), exactLength(m, units))
    const angle = mark(`${box.cornerAngle.toFixed(1)}°`, `${box.cornerAngle.toFixed(3)}°`)
    return (
      `The box's sides are great-circle arcs, the shortest paths on the globe. A four-sided ` +
      `shape like that can't have right angles on a sphere, so this one has four equal angles ` +
      `of ${angle}, the closest it can get to a rectangle. Box width and height are measured ` +
      `along its middle lines, which cross at right angles at its center (${lat(φ)} ${lon(λ)}). ` +
      `Its sides are slightly shorter: ${length(box.widthSide)} along the width and ` +
      `${length(box.heightSide)} along the height.`
    )
  }

  const rotated = isRotated(box.corners)
  const sides = rotated
    ? "Box width and height are the lengths of the rotated box's sides on this map"
    : 'Box width and height are straight-line lengths across this map, along its axes'
  if (!center) return `${sides}.`
  const [λ, φ] = center
  const secant = 1 / Math.cos(φ * RAD)

  switch (projection) {
    case 'local':
      return (
        `${sides}, which point east and north at the state's ${CENTROID} (${lat(φ)} ${lon(λ)}). ` +
        `The map is true to scale only at that point; elsewhere distances from it are slightly ` +
        `shortened and lengths around it slightly stretched (about ` +
        (units === 'us' ? '0.3% at 600 mi, 1.2% at 1,200 mi' : '0.3% at 1,000 km, 1.2% at 2,000 km') +
        `), so a wide or curved state's box can differ from its lat/long span.`
      )
    case 'albers': {
      // Scale along parallels; scale along meridians is its inverse (equal-area).
      const k = Math.sqrt(ALBERS_C - 2 * ALBERS_N * Math.sin(φ * RAD)) / Math.cos(φ * RAD)
      const tilt = Math.abs(ALBERS_N * (λ - ALBERS_MERIDIAN))
      const scale =
        Math.abs(k - 1) < 0.005
          ? 'nearly true to scale'
          : `east–west lengths are ${k > 1 ? 'stretched' : 'shrunk'} by about ${percent(k)} and north–south lengths ${k > 1 ? 'shrunk' : 'stretched'} to match`
      return (
        `${sides}. The US map is true to scale along 29.5°N and 45.5°N; at the state's ${CENTROID} ` +
        `(${lat(φ)}) ${scale}.` +
        (tilt >= 5 && !rotated
          ? ` Its axes are turned about ${tilt.toFixed(0)}° from north there, so the box follows the US map, not north.`
          : '')
      )
    }
    case 'mercator':
      return (
        `${sides}, at the equator's scale: at the state's ${CENTROID} (${lat(φ)}) lengths in every ` +
        `direction appear ${times(secant)} their ground length.`
      )
    case 'equirectangular': {
      if (params.standardParallel !== 'centroid')
        return (
          `${sides}. North–south lengths are true; east–west lengths are true only at the ` +
          `equator and appear ${times(secant)} their ground length at the state's ${CENTROID} (${lat(φ)}).` +
          (rotated
            ? ' The box is rotated, so its height runs partly east–west and is a map value too, ' +
              'not a north–south length.'
            : '')
        )
      // y is −latitude in radians here, so the box's middle parallel comes straight from it.
      const ys = box.corners.map(([, y]) => y)
      const mid = -((Math.min(...ys) + Math.max(...ys)) / 2) / RAD
      return (
        `${sides}, so width is the longitude span at the scale of ${lat(φ)}, the state's ${CENTROID}.` +
        (rotated || Math.abs(mid - φ) < 0.1
          ? ''
          : ` 3D measures it along ${lat(mid)} instead, halfway between the box's northern and ` +
            `southern edges, so the two widths differ.`)
      )
    }
    default:
      return `${sides}.`
  }
}
