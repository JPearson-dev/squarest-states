/** Display formatting for measured quantities. */
import type { GlobeLengths, Metric, ResultDetails } from '@/lib'
import { texNumber } from './math'

export type Units = 'metric' | 'us'

const M_PER_MI = 1609.344
const fmt = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 3 })
const whole = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 })
const twoDecimals = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 })

const lengthIn = (meters: number, units: Units) =>
  units === 'us' ? { v: meters / M_PER_MI, unit: 'mi' } : { v: meters / 1000, unit: 'km' }
const areaIn = (m2: number, units: Units) =>
  units === 'us' ? { v: m2 / M_PER_MI ** 2, unit: 'mi²' } : { v: m2 / 1e6, unit: 'km²' }

/** Whole units or 3 significant figures, whichever is more precise (1,394 mi; 61.9 km). */
export function formatLength(meters: number, units: Units): string {
  const { v, unit } = lengthIn(meters, units)
  return `${(Math.abs(v) >= 100 ? whole : fmt).format(v)} ${unit}`
}

/** 3 significant figures (583,000 mi²). */
export function formatArea(m2: number, units: Units): string {
  const { v, unit } = areaIn(m2, units)
  return `${fmt.format(v)} ${unit}`
}

/** A length with more digits than shown, for hover tips: to 0.01 of the unit. */
export function exactLength(meters: number, units: Units): string {
  const { v, unit } = lengthIn(meters, units)
  return `${twoDecimals.format(v)} ${unit}`
}

/** An area with more digits than shown, for hover tips: whole units, or 0.01 below 100. */
export function exactArea(m2: number, units: Units): string {
  const { v, unit } = areaIn(m2, units)
  return `${(Math.abs(v) >= 100 ? whole : twoDecimals).format(v)} ${unit}`
}

/** Box size as "W × H unit". */
export function formatBox(width: number, height: number, units: Units): string {
  const [w, h] = [formatLength(width, units), formatLength(height, units)]
  const unit = w.split(' ')[1]
  return `${w.split(' ')[0]} × ${h.split(' ')[0]} ${unit}`
}

const NONE: ReadonlySet<keyof ResultDetails> = new Set()

/**
 * A metric's score for display: three decimals in lists (0.919), or one for a percent (73.5%), and
 * one more in a state's details (0.9194, 73.52%). Percent for metrics that are a share, like fill
 * (`Metric.percent`).
 */
export function formatScore(
  score: number,
  metric: Pick<Metric, 'percent'>,
  digits: 'list' | 'detail' = 'list',
): string {
  const decimals = digits === 'list' ? 3 : 4
  return metric.percent ? `${(score * 100).toFixed(decimals - 2)}%` : score.toFixed(decimals)
}

/**
 * Summary for a ranking row: box size and area, or border and area. `map` marks map values (see
 * `mapQuantities`), measured on the flat map rather than the globe; a box is marked if either
 * side is. Shown joined with " · ".
 */
export function summaryParts(
  d: ResultDetails,
  units: Units,
  map = NONE,
): { text: string; map: boolean }[] {
  const parts: { text: string; map: boolean }[] = []
  if (d.boxWidth !== undefined && d.boxHeight !== undefined)
    parts.push({
      text: formatBox(d.boxWidth, d.boxHeight, units),
      map: map.has('boxWidth') || map.has('boxHeight'),
    })
  else if (d.longLine !== undefined && d.shortLine !== undefined)
    parts.push({
      text: `lines ${formatBox(d.longLine, d.shortLine, units)}`,
      map: map.has('longLine') || map.has('shortLine'),
    })
  else if (d.perimeter !== undefined)
    parts.push({ text: `border ${formatLength(d.perimeter, units)}`, map: map.has('perimeter') })
  if (d.area !== undefined) parts.push({ text: formatArea(d.area, units), map: map.has('area') })
  return parts
}

/**
 * A legend for `summaryParts`' map marks, naming just the marked quantities: "Box width, box
 * height and area are measured on this flat map, not on the globe." Empty if none are marked.
 */
export function summaryMapLegend(d: ResultDetails, map = NONE): string {
  const names: string[] = []
  if (d.boxWidth !== undefined && d.boxHeight !== undefined) {
    if (map.has('boxWidth')) names.push('box width')
    if (map.has('boxHeight')) names.push('box height')
  } else if (d.longLine !== undefined && d.shortLine !== undefined) {
    if (map.has('longLine') || map.has('shortLine')) names.push('line lengths')
  } else if (d.perimeter !== undefined && map.has('perimeter')) names.push('border length')
  if (d.area !== undefined && map.has('area')) names.push('area')
  if (!names.length) return ''
  const list =
    names.length === 1
      ? names[0]!
      : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
  const plural = names.length > 1 || names[0] === 'line lengths'
  return `${list[0]!.toUpperCase()}${list.slice(1)} ${plural ? 'are' : 'is'} measured on this flat map, not on the globe.`
}

/** `summaryParts` as text, with map values marked "(map)". */
export function summarize(d: ResultDetails, units: Units, map = NONE): string {
  return summaryParts(d, units, map)
    .map((p) => p.text + (p.map ? ' (map)' : ''))
    .join(' · ')
}

/** Lengths on the globe matching a result's map lengths, for hover tips. */
export interface GlobeContext {
  lengths?: GlobeLengths
  /** Border length on the globe, m. */
  perimeter?: number
}

/** Hover tip for a length: more digits, and for a map length what it is on the globe. */
function lengthTip(
  key: keyof ResultDetails,
  v: number,
  isMap: boolean,
  globe: GlobeContext,
  units: Units,
): string {
  // The ideal square is flat even when the area is measured on the globe.
  const note =
    key === 'idealPerimeter'
      ? "\nA flat (2D) square with the state's area: $4\\sqrt{\\text{area}}$"
      : ''
  if (!isMap) {
    // 3D widest boxes: the widest row is a parallel, longer than the great circle between its ends.
    // Left out where it rounds the same: rows near a moved pole's equator are nearly great circles.
    const row = key === 'boxWidth' && globe.lengths?.lines === 'measured' && globe.lengths.boxWidth
    const straight = row && exactLength(row.straight, units)
    return (
      exactLength(v, units) +
      note +
      (straight && straight !== exactLength(v, units)
        ? `\nGreat circle between its ends: ${straight}`
        : '')
    )
  }
  const onMap = `${exactLength(v, units)} on the map${note}`
  const side =
    key === 'boxWidth' || key === 'boxHeight' || key === 'longLine' || key === 'shortLine'
      ? globe.lengths?.[key]
      : undefined
  const line =
    key === 'longLine'
      ? 'the long line'
      : key === 'shortLine'
        ? 'the short line'
        : globe.lengths?.lines === 'measured'
          ? key === 'boxWidth'
            ? 'the widest row'
            : 'the tallest column'
          : "the box's middle line"
  if (side && exactLength(side.along, units) === exactLength(side.straight, units))
    return `${onMap}\nOn the globe, ${line} is ${exactLength(side.along, units)}, also straight (great circle)`
  if (side)
    return (
      `${onMap}\nOn the globe, ${line} is` +
      `\n  ${exactLength(side.along, units)} along its curve` +
      `\n  ${exactLength(side.straight, units)} straight (great circle)`
    )
  if (key === 'boxPerimeter' && globe.lengths?.boxPerimeter !== undefined)
    return `${onMap}\nOn the globe: ${exactLength(globe.lengths.boxPerimeter, units)} along its sides`
  if (key === 'perimeter' && globe.perimeter)
    return `${onMap}\nOn the globe: ${exactLength(globe.perimeter, units)}`
  return onMap
}

/**
 * Hover tip for a diagonal test part or their average: more digits and the calculation, with
 * lengths someone can follow step by step, typeset (`$…$`, see `HoverTip`). Where each line
 * crosses the other comes back from the part itself (part = 1 − 2 × offset ÷ length); the clamped
 * 0 of a short line that stops before the long one has no offset to show.
 */
function ratioTip(key: keyof ResultDetails, d: ResultDetails, onMap: boolean, units: Units) {
  const v = d[key]!
  const exact = v.toFixed(6)
  const len = (m: number) => exactLength(m, units)
  /** A length in LaTeX: "265.08\text{ mi}". */
  const tex = (m: number) => {
    const [n, unit] = len(m).split(' ')
    return `${texNumber(n!)}\\text{ ${unit}}`
  }
  const lines = onMap ? '\nLengths on the map' : ''
  const { longLine: long, shortLine: short } = d
  if (key === 'diagonalAverage') {
    const parts = [d.diagonalLengths, d.longCrossing, d.shortCrossing]
    if (parts.some((p) => p === undefined)) return exact
    return (
      `$${exact} = \\dfrac{${parts.map((p) => p!.toFixed(6)).join(' + ')}}{3}$` +
      '\nThe arithmetic mean of the three parts'
    )
  }
  if (long === undefined || short === undefined) return exact
  if (key === 'diagonalLengths')
    return `$${exact} = \\dfrac{${tex(short)}}{${tex(long)}}$\nShort line ÷ long line${lines}`
  const [line, other, crossing] =
    key === 'longCrossing'
      ? [long, 'long', 'short']
      : key === 'shortCrossing'
        ? [short, 'short', 'long']
        : []
  if (line === undefined) return exact
  if (v === 0 && key === 'shortCrossing')
    return `${exact}\nThe short line stops before reaching the long line, so this part is 0`
  const offset = ((1 - v) * line) / 2
  return (
    `$${exact} = 1 - \\dfrac{2 \\times ${tex(offset)}}{${tex(line)}}$` +
    `\nThe ${crossing} line crosses ${len(offset)} from the ${other} line's midpoint;` +
    ` ${len(line)} is the ${other} line's full length${lines}`
  )
}

/** What the result's area means, and what to compare it with. */
export interface AreaContext {
  kind: 'ground' | 'near-ground' | 'map'
  /** The state's area on the globe, m². */
  ground?: number
  /** Census-reported areas, m². */
  official?: { land: number; water: number }
}

const officialLines = (official: AreaContext['official'], units: Units) =>
  official
    ? `\nCensus land: ${exactArea(official.land, units)}` +
      `\nCensus land + water: ${exactArea(official.land + official.water, units)}`
    : ''

/** Hover tip for an area: the calculated value with more digits, and what to compare it with. */
function areaTip(area: number, ctx: AreaContext, units: Units): string {
  if (ctx.kind === 'map')
    return (
      `${exactArea(area, units)} on the map` +
      (ctx.ground ? `\n${(area / ctx.ground).toFixed(2)}× the area on the globe` : '')
    )
  return (
    `Calculated: ${exactArea(area, units)}` +
    (ctx.kind === 'near-ground' && ctx.ground
      ? `\nOn the globe: ${exactArea(ctx.ground, units)}`
      : '') +
    officialLines(ctx.official, units)
  )
}

const LABELS: { key: keyof ResultDetails; label: string; kind: 'length' | 'area' | 'ratio' }[] = [
  { key: 'longLine', label: 'Long line', kind: 'length' },
  { key: 'shortLine', label: 'Short line', kind: 'length' },
  { key: 'diagonalAverage', label: 'Average of the parts', kind: 'ratio' },
  { key: 'diagonalLengths', label: 'Lengths: short ÷ long', kind: 'ratio' },
  { key: 'longCrossing', label: 'Crossing on the long line', kind: 'ratio' },
  { key: 'shortCrossing', label: 'Crossing on the short line', kind: 'ratio' },
  { key: 'boxWidth', label: 'Box width', kind: 'length' },
  { key: 'boxHeight', label: 'Box height', kind: 'length' },
  { key: 'area', label: 'Area', kind: 'area' },
  { key: 'perimeter', label: 'Border length', kind: 'length' },
  { key: 'boxPerimeter', label: 'Box perimeter', kind: 'length' },
  { key: 'idealPerimeter', label: "Ideal square's border", kind: 'length' },
]

/**
 * All available quantities as label/value pairs, in a fixed order, with a hover tip (`exact`):
 * more digits, for the area what to compare it with, and for map lengths their globe lengths.
 * `map` flags map values (see `mapQuantities`); a map area is followed by the area on the globe.
 */
export function detailRows(
  d: ResultDetails,
  units: Units,
  area: AreaContext = { kind: 'ground' },
  map = NONE,
  globe: GlobeContext = {},
  /** The quantity the ranking uses, where it's one of several shown (the diagonal test). */
  ranked?: keyof ResultDetails,
): {
  key: keyof ResultDetails
  label: string
  value: string
  exact: string
  map?: boolean
  ranked?: boolean
}[] {
  return LABELS.filter(({ key }) => d[key] !== undefined).flatMap(({ key, label, kind }) => {
    const v = d[key]!
    const isMap = map.has(key)
    const row = {
      key,
      label,
      value:
        kind === 'area'
          ? formatArea(v, units)
          : kind === 'ratio'
            ? v.toFixed(3)
            : formatLength(v, units),
      exact:
        kind === 'area'
          ? areaTip(v, isMap ? { ...area, kind: 'map' } : area, units)
          : kind === 'ratio'
            ? ratioTip(key, d, map.has('longLine'), units)
            : lengthTip(key, v, isMap, globe, units),
      map: isMap,
      ranked: key === ranked,
    }
    if (key !== 'area' || !isMap || !area.ground) return [row]
    return [
      row,
      {
        key: 'area' as const,
        label: 'Area on the globe',
        value: formatArea(area.ground, units),
        exact: areaTip(area.ground, { ...area, kind: 'ground' }, units),
        map: false,
      },
    ]
  })
}
