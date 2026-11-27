import type { MetricResult, RankedResult } from './types'

/**
 * Sort results best-first and assign 1-based ranks. Equal scores share a rank
 * ("1, 2, 2, 4" competition ranking). Ties are ordered by state name.
 */
export function rank(results: readonly MetricResult[], higherIsBetter: boolean): RankedResult[] {
  const dir = higherIsBetter ? -1 : 1
  const sorted = [...results].sort(
    (a, b) => dir * (a.score - b.score) || a.state.name.localeCompare(b.state.name),
  )
  let prevScore: number | undefined
  let prevRank = 0
  return sorted.map((r, i) => {
    const rank = r.score === prevScore ? prevRank : i + 1
    prevScore = r.score
    prevRank = rank
    return { ...r, rank }
  })
}
