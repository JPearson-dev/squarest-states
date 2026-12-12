/**
 * A one-line legend for what kind of line each side of a box is on the globe, e.g. "N–S sides:
 * meridians (geodesics) · E–W sides: parallels (constant latitude)", with the terms defined in
 * hover tips.
 */
import type { SideKind, SideTypes } from '@/lib'
import type { NotePart } from './boxNote'

const DEFINITIONS = {
  geodesic:
    'The shortest path between two points on the globe. On a sphere it’s an arc of a great circle, a circle as wide as the globe itself.',
  meridian:
    'A line of constant longitude, running north–south from pole to pole. Every meridian is a geodesic.',
  parallel:
    'A line of constant latitude: a circle around the pole. Except for the equator it isn’t a geodesic; the shortest path between two points on it bows toward the pole.',
  poleCircle:
    'Like a parallel, but around the box’s moved pole: every point on it is the same distance from that pole. It isn’t a geodesic.',
  rhumb:
    'A line of constant compass bearing, which Mercator maps draw straight. Except along a meridian or the equator, it isn’t a geodesic.',
  curve:
    'Straight on this map, but on the globe neither a geodesic nor a line of constant latitude or bearing.',
}

const tip = (text: string, title: string): NotePart => ({ text, title, prose: true })

/** How each kind is described, singular or plural. */
function describe(kind: SideKind, plural: boolean): NotePart[] {
  const s = (one: string, many: string) => (plural ? many : one)
  switch (kind) {
    case 'meridian':
      return [
        tip(s('meridian', 'meridians'), DEFINITIONS.meridian),
        { text: ' (' },
        tip(s('a geodesic', 'geodesics'), DEFINITIONS.geodesic),
        { text: ')' },
      ]
    case 'geodesic':
      return [tip(s('a geodesic', 'geodesics'), DEFINITIONS.geodesic)]
    case 'pole-meridian':
      return [
        tip(s('a geodesic', 'geodesics'), DEFINITIONS.geodesic),
        { text: ' through the moved pole' },
      ]
    case 'parallel':
      return [
        tip(s('a parallel', 'parallels'), DEFINITIONS.parallel),
        { text: ' (constant latitude)' },
      ]
    case 'pole-circle':
      return [
        tip(
          s('a circle around the moved pole', 'circles around the moved pole'),
          DEFINITIONS.poleCircle,
        ),
      ]
    case 'rhumb':
      return [
        tip(s('a rhumb line', 'rhumb lines'), DEFINITIONS.rhumb),
        { text: ' (constant bearing)' },
      ]
    case 'curve':
      return [tip(s('a curve', 'curves'), DEFINITIONS.curve)]
  }
}

/**
 * The legend's parts. Sides of the same kind are grouped, north–south ones first; a group is named by direction when all
 * its sides run the same way ("N–S sides"), else "All sides" or by count. When some sides aren't
 * geodesics, it ends by saying what the thin lines beside them are.
 */
export function sideLegend({ sides, geodesics }: SideTypes): NotePart[] {
  const groups = new Map<SideKind, SideTypes['sides']>()
  for (const side of sides) groups.set(side.kind, [...(groups.get(side.kind) ?? []), side])
  const parts: NotePart[] = []
  // North–south sides first, as maps are usually described.
  const order = [...groups].sort(
    ([, a], [, b]) => +(a[0]!.direction !== 'ns') - +(b[0]!.direction !== 'ns'),
  )
  for (const [kind, group] of order) {
    const plural = group.length > 1
    const directions = new Set(group.map((g) => g.direction))
    const who =
      group.length === sides.length
        ? 'All sides'
        : directions.size === 1
          ? `${group[0]!.direction === 'ns' ? 'N–S' : 'E–W'} ${plural ? 'sides' : 'side'}`
          : `${group.length} sides`
    if (parts.length) parts.push({ text: ' · ' })
    parts.push({ text: `${who}: ` }, ...describe(kind, plural))
  }
  parts.push({ text: '.' })
  if (geodesics.length)
    parts.push({
      text:
        geodesics.length > 1
          ? ' Thin lines show the geodesic between the ends of each side that isn’t one.'
          : ' A thin line shows the geodesic between the ends of the side that isn’t one.',
    })
  return parts
}
