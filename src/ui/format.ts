/** Display formatting for measured quantities. */
import type { ResultDetails } from '@/lib'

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

/** One-line summary for a ranking row: box size and area, or border and area. */
export function summarize(d: ResultDetails, units: Units): string {
  const parts: string[] = []
  if (d.boxWidth !== undefined && d.boxHeight !== undefined)
    parts.push(formatBox(d.boxWidth, d.boxHeight, units))
  else if (d.perimeter !== undefined) parts.push(`border ${formatLength(d.perimeter, units)}`)
  if (d.area !== undefined) parts.push(formatArea(d.area, units))
  return parts.join(' · ')
}

const LABELS: { key: keyof ResultDetails; label: string; kind: 'length' | 'area' }[] = [
  { key: 'boxWidth', label: 'Box width', kind: 'length' },
  { key: 'boxHeight', label: 'Box height', kind: 'length' },
  { key: 'area', label: 'Area', kind: 'area' },
  { key: 'perimeter', label: 'Border length', kind: 'length' },
  { key: 'boxPerimeter', label: 'Box perimeter', kind: 'length' },
  { key: 'idealPerimeter', label: 'Border of a square with the same area', kind: 'length' },
]

/** All available quantities as label/value pairs, in a fixed order, with a more exact value. */
export function detailRows(
  d: ResultDetails,
  units: Units,
): { label: string; value: string; exact: string }[] {
  return LABELS.filter(({ key }) => d[key] !== undefined).map(({ key, label, kind }) => ({
    label,
    value: kind === 'area' ? formatArea(d[key]!, units) : formatLength(d[key]!, units),
    exact: kind === 'area' ? exactArea(d[key]!, units) : exactLength(d[key]!, units),
  }))
}
