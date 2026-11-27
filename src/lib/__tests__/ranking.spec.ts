import { describe, expect, it } from 'vitest'
import { rank } from '../ranking'
import type { MetricResult } from '../types'

const r = (name: string, score: number): MetricResult => ({
  state: { code: name, name },
  score,
  details: {},
})

describe('rank', () => {
  it('orders highest first when higher is better', () => {
    const out = rank([r('A', 0.1), r('B', 0.9), r('C', 0.5)], true)
    expect(out.map((x) => x.state.name)).toEqual(['B', 'C', 'A'])
    expect(out.map((x) => x.rank)).toEqual([1, 2, 3])
  })

  it('orders lowest first when lower is better', () => {
    const out = rank([r('A', 0.1), r('B', 0.9)], false)
    expect(out.map((x) => x.state.name)).toEqual(['A', 'B'])
  })

  it('gives tied scores the same rank', () => {
    const out = rank([r('A', 1), r('B', 2), r('C', 2), r('D', 0)], true)
    expect(out.map((x) => [x.state.name, x.rank])).toEqual([
      ['B', 1],
      ['C', 1],
      ['A', 3],
      ['D', 4],
    ])
  })
})
