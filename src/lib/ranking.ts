import type { MetricResult, RankedResult } from './types'

/**
 * Sort available results best-first and assign 1-based ranks. Equal scores share a rank
 * ("1, 2, 2, 4" competition ranking). Ties are ordered by state name. Unavailable results are
 * left out; see `unavailable()`.
 */
export function rank(results: readonly MetricResult[], higherIsBetter: boolean): RankedResult[] {
  const dir = higherIsBetter ? -1 : 1
  const available = results.filter((r): r is MetricResult & { score: number } => r.score !== null)
  const sorted = available.sort(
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

/** Results the metric couldn't score, ordered by state name. */
export function unavailable(results: readonly MetricResult[]) {
  return results
    .filter((r): r is MetricResult & { score: null; unavailable: string } => r.score === null)
    .sort((a, b) => a.state.name.localeCompare(b.state.name))
}
