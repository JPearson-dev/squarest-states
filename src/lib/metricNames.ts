import type { MetricId } from './types'

/**
 * Each metric's name (`Metric.name`), on its own so the build (`build/pages.ts`) can use the names
 * without importing the geometry code.
 */
export const METRIC_NAMES: Readonly<Record<MetricId, string>> = {
  'aspect-ratio': 'Aspect ratio',
  'bbox-fill': 'Bounding box fill',
  'diagonal-test': 'Diagonal test',
  'border-vs-square': 'Border length vs. ideal square',
  'bbox-border-vs-square': 'Bounding box perimeter vs. ideal square',
}
