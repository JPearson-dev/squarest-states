/**
 * Explanations of areas, for projections whose areas aren't true (see `areaKind`): a "map area"
 * is the state's size on a world map drawn in the projection, converted to ground units at the
 * map's scale at the equator, so it's larger than the real area, increasingly so further north.
 */
import {
  DEFAULT_BOUNDARY,
  isRotated,
  mapQuantities,
  type BoundaryId,
  type MetricResult,
  type ParamValues,
  type ProjectionId,
  type ResultDetails,
} from '@/lib'

/** The result's quantities that are map values (see `mapQuantities`). */
export function mapValuesOf(
  r: Pick<MetricResult, 'box'>,
  projection: ProjectionId,
  params: ParamValues,
): ReadonlySet<keyof ResultDetails> {
  const box = r.box
  if (box?.kind === 'band' && box.flat) {
    // The widest row is a map length in every flat projection: even equirectangular centered on
    // the state's latitude is only true to scale along that latitude, not the row's.
    const keys = new Set(mapQuantities(projection, params, Math.abs(box.angle) > 1e-9))
    keys.add('boxWidth')
    return keys
  }
  const rotated = box?.kind === 'planar' && isRotated(box.corners)
  return mapQuantities(projection, params, rotated)
}

/** How much larger than the globe area a result's map area is, if both are known. */
export const mapAreaFactor = (r: Pick<MetricResult, 'details' | 'groundArea'>) =>
  r.details.area && r.groundArea ? r.details.area / r.groundArea : undefined

/** Which values are map values, in words: Mercator stretches all lengths, raw lat/long widths. */
const mapValueWords = (projection: ProjectionId) =>
  projection === 'mercator'
    ? { subject: 'Lengths and areas', rest: '' }
    : {
        subject: 'Widths and areas',
        rest: ' North–south lengths are true, and so are box heights unless the box is rotated.',
      }

/**
 * One sentence above the ranking list, split where the map icon goes, so the sentence defines it:
 * "… are map values (icon), enlarged by …".
 */
export function mapValuesBanner(
  projection: ProjectionId,
  projectionName: string,
): { lead: string; rest: string } {
  const { subject, rest } = mapValueWords(projection)
  return {
    lead: `${subject} in the ${projectionName} projection are map values`,
    rest: `, enlarged by the projection; they aren't the states' real sizes.${rest}`,
  }
}

/**
 * Sidebar explanation, with the range of area factors over all ranked states (it depends only on
 * the projection, not on the metric or how many states are shown): "1.1× (Hawaii) to 5.4×
 * (Alaska)". Shorter and lossier than the detail view's.
 */
export function mapAreaSummary(results: readonly MetricResult[], projection: ProjectionId): string {
  const factors = results
    .map((r) => ({ name: r.state.name, f: mapAreaFactor(r) }))
    .filter((x): x is { name: string; f: number } => x.f !== undefined)
    .sort((a, b) => a.f - b.f)
  const lo = factors[0]
  const hi = factors[factors.length - 1]
  const { subject, rest } = mapValueWords(projection)
  return (
    `${subject} in this projection are map values, not real ones: a state's size on a world ` +
    `map drawn this way, read at the scale of the map's equator.${rest}` +
    (lo && hi && lo !== hi
      ? ` Areas come out ${lo.f.toFixed(1)}× (${lo.name}) to ${hi.f.toFixed(1)}× (${hi.name}) ` +
        `the real area${projection === 'mercator' ? ', lengths by about the square root of that' : ', widths by the same factor'}.`
      : '')
  )
}

/** How the calculated area compares with the Census figures, by boundary set. */
const OFFICIAL_COMPARISON: Record<BoundaryId, string> = {
  land:
    'includes inland lakes but mostly not coastal or Great Lakes water, so it is usually between ' +
    'the Census land area and land-plus-water area (both are in its tooltip)',
  lakes:
    "includes inland lakes and the state's part of the Great Lakes but mostly not coastal water, " +
    'so it is usually between the Census land area and land-plus-water area (both are in its ' +
    'tooltip)',
  water:
    "includes the state's water out to its boundary at sea and in the Great Lakes, so it is close " +
    'to the Census land-plus-water area (both Census figures are in its tooltip)',
  mainland:
    "is only the state's mainland, with its inland lakes, so without islands it can be below the " +
    'Census land area (both Census figures are in its tooltip)',
}

/** Detail view sentences about the state's area, measured with `boundary`. */
export function areaNote(
  r: Pick<MetricResult, 'details' | 'groundArea' | 'officialArea'>,
  kind: 'ground' | 'near-ground' | 'map',
  boundary: BoundaryId = DEFAULT_BOUNDARY,
): string {
  if (r.details.area === undefined) return ''
  const f = mapAreaFactor(r)
  const map =
    kind === 'map'
      ? "The map area is the state's size on a world map in this projection, read at the scale " +
        "of the map's equator, so it isn't the state's real area" +
        (f ? `: it's ${f.toFixed(2)}× the area on the globe. ` : '. ')
      : ''
  const official = r.officialArea
    ? `The calculated area${kind === 'map' ? ' on the globe' : ''} ` +
      `${OFFICIAL_COMPARISON[boundary]}.`
    : ''
  return map + official
}
