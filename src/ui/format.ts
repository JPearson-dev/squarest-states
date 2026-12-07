/** Display formatting for measured quantities. */
import type { ResultDetails } from '@/lib'

export type Units = 'metric' | 'us'

const M_PER_MI = 1609.344
const fmt = new Intl.NumberFormat('en-US', { maximumSignificantDigits: 3 })

export function formatLength(meters: number, units: Units): string {
  return units === 'us' ? `${fmt.format(meters / M_PER_MI)} mi` : `${fmt.format(meters / 1000)} km`
}

export function formatArea(m2: number, units: Units): string {
  return units === 'us' ? `${fmt.format(m2 / M_PER_MI ** 2)} mi²` : `${fmt.format(m2 / 1e6)} km²`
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

/** All available quantities as label/value pairs, in a fixed order. */
export function detailRows(d: ResultDetails, units: Units): { label: string; value: string }[] {
  return LABELS.filter(({ key }) => d[key] !== undefined).map(({ key, label, kind }) => ({
    label,
    value: kind === 'area' ? formatArea(d[key]!, units) : formatLength(d[key]!, units),
  }))
}
