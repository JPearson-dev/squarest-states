/**
 * Where a result's box width and height were measured, for the detail view. Widths of the same
 * state differ a lot between projections (Alaska: 1,750–3,980 mi) because each measures along a
 * different line or at a different scale, so the note names the line and the scale there.
 */
import {
  EARTH_RADIUS_M,
  parallelLength,
  albersDistortion,
  isRotated,
  type GlobeLength,
  type GlobeLengths,
  type MetricResult,
  type ParamValues,
  type ProjectionId,
} from '@/lib'
import { exactLength, formatLength, type Units } from './format'

const RAD = Math.PI / 180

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

/**
 * Which side of a box a side is on, by compass: the direction from the box's center to the side's
 * midpoint (initial great-circle bearing), to the nearest of north, east, south and west. Points
 * are [lon, lat] degrees.
 */
export function compassSide(
  center: [number, number],
  a: [number, number],
  b: [number, number],
): 'north' | 'east' | 'south' | 'west' {
  const vec = ([λ, φ]: [number, number]) => {
    const [l, p] = [λ * RAD, φ * RAD]
    return [Math.cos(p) * Math.cos(l), Math.cos(p) * Math.sin(l), Math.sin(p)]
  }
  const [va, vb] = [vec(a), vec(b)]
  const [x, y, z] = [va[0]! + vb[0]!, va[1]! + vb[1]!, va[2]! + vb[2]!]
  const [λ2, φ2] = [Math.atan2(y, x), Math.atan2(z, Math.hypot(x, y))]
  const [λ1, φ1] = [center[0] * RAD, center[1] * RAD]
  const bearing = Math.atan2(
    Math.sin(λ2 - λ1) * Math.cos(φ2),
    Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(λ2 - λ1),
  )
  const sides = ['north', 'east', 'south', 'west'] as const
  return sides[(Math.round(bearing / (Math.PI / 2)) + 4) % 4]!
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
  if (box?.kind === 'lines') return diagonalNote(box, details, units)
  if (!box || details.boxWidth === undefined) return ''

  const length = (m: number) => mark(formatLength(m, units), exactLength(m, units))
  const angle = (deg: number) => mark(`${deg.toFixed(1)}°`, `${deg.toFixed(3)}°`)

  if (box.kind === 'lonlat' && box.pole) {
    const [λ, φ] = box.pole.at
    const [near, far] = box.pole.latRange
      .map((l) => (90 - l) * RAD * EARTH_RADIUS_M)
      .sort((a, b) => a - b) as [number, number]
    const spans = box.pole.swapped
      ? `Box width is the span between those parallels, measured along one of the pole's meridians, ` +
        `which run closer to east–west here; box height is the span between the meridians, ` +
        `measured along the parallel halfway between the other two sides.`
      : `Box width is the span between those meridians, measured along the parallel halfway ` +
        `between the other two sides; box height is the span between the parallels, measured ` +
        `along a meridian.`
    return (
      `The box follows latitude and longitude lines drawn around a pole moved to ` +
      `${lat(φ)} ${lon(λ)}, where the box's area is smallest. Two sides are that pole's ` +
      `meridians, great circles through it; the other two are its parallels, curving around it ` +
      `${length(near)} and ${length(far)} away. All four corners are right angles. ${spans}`
    )
  }

  if (box.kind === 'lonlat') {
    const lats = box.ring.map(([, φ]) => φ)
    const south = Math.min(...lats)
    const north = Math.max(...lats)
    const mid = (south + north) / 2
    // Parallels shrink with cos latitude on the sphere; on the ellipsoid, with its own lengths.
    const along = (φ: number) =>
      projection === 'ellipsoid' ? parallelLength(φ, 1) : Math.cos(φ * RAD)
    const at = (φ: number) => {
      const width = (details.boxWidth! * along(φ)) / along(mid)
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
    const { angles: a, lengths: l } = box
    const center = `${lat(φ)} ${lon(λ)}`
    const bimedians =
      'Box width and height are measured along the lines joining the midpoints of opposite sides.'
    const opening =
      `The box's sides are ${projection === 'ellipsoid' ? 'geodesics' : 'great-circle arcs'}, ` +
      "the shortest paths on the globe; a four-sided shape like that can't have four right " +
      'angles there. '
    if (projection === 'ellipsoid') {
      const found = {
        rectangle: 'a rectangle, with four equal angles and two lines of symmetry',
        parallelogram: 'a parallelogram, symmetric through its center',
        trapezoid: 'an isosceles trapezoid, symmetric about a line through its center',
        saccheri: 'a Saccheri quadrilateral, with right angles along its base',
      }[box.sides]
      const list = (xs: string[]) => `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`
      return (
        opening +
        `This one was found on the sphere as ${found}, then measured on the ellipsoid between ` +
        `the same corners, where angles and sides that are equal on the sphere can differ ` +
        `slightly. Going around the box, its angles are ${list(a.map(angle))} and its sides ` +
        `${list(l.map(length))}. ${bimedians}`
      )
    }
    switch (box.sides) {
      case 'rectangle': {
        const [along, across] = box.widthAlongFirst ? [l[0]!, l[1]!] : [l[1]!, l[0]!]
        return (
          opening +
          `This one has four equal angles of ${angle(a[0]!)}, the closest it can get to a ` +
          `rectangle, and two lines of symmetry crossing at right angles at its center ` +
          `(${center}). Box width and height are measured along those lines; its sides are ` +
          `slightly shorter: ${length(along)} along the width and ${length(across)} along the ` +
          `height.`
        )
      }
      case 'parallelogram':
        return (
          opening +
          `This one is a spherical parallelogram, symmetric through its center (${center}): ` +
          `opposite sides are equal (${length(l[0]!)} and ${length(l[1]!)}) and so are opposite ` +
          `angles (${angle(a[0]!)} and ${angle(a[1]!)}). ${bimedians}`
        )
      case 'trapezoid':
        return (
          opening +
          `This one is an isosceles trapezoid, symmetric about a great circle through its center ` +
          `(${center}). Its two bases cross that line at right angles: one is ` +
          `${length(l[0]!)} long with angles of ${angle(a[0]!)} at its ends, the other ` +
          `${length(l[2]!)} with angles of ${angle(a[2]!)}. Its legs are ${length(l[1]!)} each. ` +
          bimedians
        )
      case 'saccheri': {
        const baseSide = compassSide(box.center, box.corners[0]!, box.corners[1]!)
        return (
          opening +
          `This one is a Saccheri quadrilateral: its base, on the ${baseSide} side ` +
          `(${length(l[0]!)}), meets both legs (${length(l[1]!)} each) at right angles, and the ` +
          `opposite side (${length(l[2]!)}) meets them at equal angles of ${angle(a[2]!)}. It's ` +
          `symmetric about the great circle through its center (${center}) that crosses the base ` +
          `at right angles. ${bimedians}`
        )
      }
      default:
        return opening.trim()
    }
  }

  if (box.kind === 'band') {
    const width = details.boxWidth
    const height = details.boxHeight ?? 0
    const [rowStart, rowEnd] = [box.lines[0]![0]!, box.lines[0]![box.lines[0]!.length - 1]!]
    const column = box.lines[1]
    if (!box.flat && box.pole) {
      const [pλ, pφ] = box.pole
      const at = ([λ, φ]: [number, number]) => `${lat(φ)} ${lon(λ)}`
      const t = box.angle / RAD
      const turn =
        Math.abs(t) < 0.05
          ? 'running east–west at its centroid'
          : `turned ${angle(Math.abs(t))} from east–west at its centroid (${t > 0 ? 'rising' : 'falling'} toward the east)`
      const rows =
        `Rows follow the parallels of a pole moved to ${at([pλ, pφ])}, 90° from the state's ` +
        `${CENTROID}, so they run nearly straight across it, ${turn}: the direction where ` +
        `${box.type === 'widest' ? 'the box is smallest' : 'width × height is smallest'}.`
      const widthText =
        `${box.type === 'widest' ? 'Box width' : 'Width'} is the widest distance along one of ` +
        `those rows between the state's outermost land: ${length(width)}, from ${at(rowStart)} ` +
        `to ${at(rowEnd)} (the solid line).`
      if (box.type === 'widest' || !column)
        return (
          `${rows} ${widthText} Box height is the state's full span across the rows, along that ` +
          `pole's meridians. The box is a band that wide, as straight as it can be while holding ` +
          `the whole state; on the globe its area is exactly width × height.`
        )
      return (
        `${rows} ${widthText} Height is the longest distance along one of that pole's meridians ` +
        `between the state's outermost land: ${length(height)}, from ${at(column[0]!)} to ` +
        `${at(column[column.length - 1]!)}. There's no box: width × height can be less than the ` +
        `state's area, so only the two lines are drawn.`
      )
    }
    if (!box.flat) {
      const [λ0, φ] = rowStart
      const [λ1] = rowEnd
      const kept = box.rotated
        ? 'Rows turned around a pole moved 90° from the centroid did no better here, so they ' +
          'follow the real parallels. '
        : ''
      const widthText =
        kept +
        `${box.type === 'widest' ? 'Box width' : 'Width'} is the widest distance along a single ` +
        `parallel between the state's outermost land: ${length(width)} along ${lat(φ)}, from ` +
        `${lon(Math.min(λ0, λ1))} to ${lon(Math.max(λ0, λ1))} (the solid line).`
      if (box.type === 'widest' || !column)
        return (
          `${widthText} Box height is the state's full latitude span, measured along a meridian. ` +
          `The box is a band that wide, as straight as it can be while holding the whole state ` +
          `(it moves sideways only where the land makes it); on the globe its area is exactly ` +
          `width × height.`
        )
      const [λ, φa] = column[0]!
      const [, φb] = column[column.length - 1]!
      return (
        `${widthText} Height is the longest distance along a single meridian between the ` +
        `state's outermost land: ${length(height)} along ${lon(λ)}, from ${lat(Math.min(φa, φb))} ` +
        `to ${lat(Math.max(φa, φb))}. There's no box: width × height can be less than the ` +
        `state's area, so only the two lines are drawn.`
      )
    }
    const turned = Math.abs(box.angle) > 1e-9
    const degrees = Math.abs(((((box.angle / RAD + 90) % 180) + 180) % 180) - 90)
    const rows = turned
      ? `a row turned ${degrees.toFixed(1)}° from the map's horizontal`
      : "the map's horizontal"
    const caveat =
      'On a flat map this is a visual comparison: no flat projection keeps lengths true along ' +
      'every row. The 3D views measure it along real parallels.'
    if (box.type === 'widest' || !column)
      return (
        `Box width is the widest straight line across this map between the state's outermost ` +
        `land, along ${rows} (the solid line); box height is the state's full extent at right ` +
        `angles to it. The box is a band that wide, as straight as it can be while holding the ` +
        `whole state. ${caveat}`
      )
    return (
      `Width is the widest straight line across this map between the state's outermost land, ` +
      `along ${rows}; height is the longest at right angles to it, down a single column (the ` +
      `two solid lines). There's no box: width × height can be less than the state's area. ` +
      caveat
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
        (units === 'us'
          ? '0.3% at 600 mi, 1.2% at 1,200 mi'
          : '0.3% at 1,000 km, 1.2% at 2,000 km') +
        `), so a wide or curved state's box can differ from its lat/long span.`
      )
    case 'albers': {
      const { scale: k, tilt } = albersDistortion([λ, φ])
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

/** Where the diagonal test's lines run and cross, for the detail view. */
function diagonalNote(
  box: Extract<NonNullable<MetricResult['box']>, { kind: 'lines' }>,
  details: MetricResult['details'],
  units: Units,
): string {
  const length = (m: number | undefined) =>
    m === undefined ? '' : mark(formatLength(m, units), exactLength(m, units))
  const [long, short] = box.lines as [[number, number][], [number, number][]]
  const ends = (l: [number, number][]) => [l[0]!, l[l.length - 1]!] as const
  const where = (l: [number, number][]) => {
    if (box.flat) return ''
    const [a, b] = ends(l)
    return ` from ${lat(a[1])} ${lon(a[0])} to ${lat(b[1])} ${lon(b[0])}`
  }
  const line = box.flat ? 'straight line across this map' : 'geodesic'
  // Distance of a crossing from the line's midpoint, as a share of its length.
  const offset = (t: number) => `${Math.round(Math.abs(t - 0.5) * 100)}%`
  const onLong =
    Math.abs(box.crossOnLong - 0.5) < 0.005
      ? 'at its midpoint'
      : `${offset(box.crossOnLong)} of its length from its midpoint`
  const reaches = box.crossOnShort >= 0 && box.crossOnShort <= 1
  const onShort = !reaches
    ? 'The short line stops before reaching the long one, so that part scores 0.'
    : Math.abs(box.crossOnShort - 0.5) < 0.005
      ? 'The long line crosses the short one at its midpoint.'
      : `The long line crosses the short one ${offset(box.crossOnShort)} of its length from its midpoint.`
  return (
    `The long line is the ${box.flat ? line : 'geodesic (shortest path on the globe)'} between the state's two farthest points: ` +
    `${length(details.longLine)}${where(long)}. The short line is the longest ${line} at right ` +
    `angles to it, between the state's outermost land: ${length(details.shortLine)}${where(short)} ` +
    `(the two solid lines). In a square they would be equal and each would cross the other at ` +
    `its midpoint. Here the short line crosses the long one ${onLong}. ${onShort} There's no ` +
    `box: the state can stick out past the kite the lines make.` +
    (box.flat
      ? ' On a flat map these are map lengths and directions; the 3D views measure them on the globe.'
      : '')
  )
}

/**
 * Hover tips for a widest box's measured lines, in the order of `box.lines` (the widest row, then
 * for the variant without a box the longest column). Empty for other boxes.
 */
export function bandLineTips(
  result: Pick<MetricResult, 'box' | 'details'>,
  units: Units,
  /** On flat maps, the lines' lengths on the globe (`globeLengths`). */
  globe?: GlobeLengths,
): string[] {
  const { box, details } = result
  const onGlobe = (l: GlobeLength | undefined) => {
    if (!l) return ''
    const [along, straight] = [formatLength(l.along, units), formatLength(l.straight, units)]
    // Equal when shown (lines near the middle of the local map, which are near great circles).
    return along === straight
      ? `\nOn the globe: ${along}, also straight (great circle)`
      : `\nOn the globe: ${along} along its curve, ${straight} straight (great circle)`
  }
  if (box?.kind === 'lines') {
    const long = details.longLine === undefined ? '' : formatLength(details.longLine, units)
    const short = details.shortLine === undefined ? '' : formatLength(details.shortLine, units)
    const map = box.flat ? ' on this map' : ''
    const reaches = box.crossOnShort >= 0 && box.crossOnShort <= 1
    return [
      `Long line: ${long}${map}, between the two farthest points${onGlobe(globe?.longLine)}`,
      `Short line: ${short}${map}, the longest at right angles${onGlobe(globe?.shortLine)}` +
        (reaches ? '' : '\nStops before reaching the long line'),
    ]
  }
  if (box?.kind !== 'band' || details.boxWidth === undefined) return []
  const plain = (v: number, positive: string, negative: string) =>
    `${Math.abs(v).toFixed(1)}°${v < 0 ? negative : positive}`
  const wrap = (λ: number) => ((((λ + 180) % 360) + 360) % 360) - 180
  const width = formatLength(details.boxWidth, units)
  const height = formatLength(details.boxHeight ?? 0, units)
  const column = box.lines[1]
  if (box.flat)
    return [
      `Widest row: ${width} on this map${onGlobe(globe?.boxWidth)}`,
      ...(column ? [`Tallest column: ${height} on this map${onGlobe(globe?.boxHeight)}`] : []),
    ]
  const φ = box.lines[0]![0]![1]
  // Left out where it rounds the same: rows near a moved pole's equator are nearly great circles.
  const straight = globe?.boxWidth && formatLength(globe.boxWidth.straight, units)
  const chord = straight && straight !== width ? `\nGreat circle between its ends: ${straight}` : ''
  if (box.pole) {
    const t = box.angle / RAD
    const turn = Math.abs(t) < 0.05 ? '' : `, rows turned ${Math.abs(t).toFixed(1)}° from east–west`
    return [`Widest row: ${width}${turn}${chord}`, ...(column ? [`Tallest column: ${height}`] : [])]
  }
  // Turned rows that did no better: say so where someone looks for more on the line.
  const kept = box.rotated ? '\nTurned rows did no better, so this follows a real parallel' : ''
  return [
    `Widest at one latitude: ${width} along ${plain(φ, 'N', 'S')}${chord}${kept}`,
    ...(column
      ? [`Tallest at one longitude: ${height} along ${plain(wrap(column[0]![0]), 'E', 'W')}`]
      : []),
  ]
}
