import { describe, expect, it } from 'vitest'
import { getMetric, paramLabel } from '@/lib'
import { KEY_RANKINGS, rankingQuery, sampleRows } from '../keyMetrics'
import { readState } from '../urlState'

describe('sampleRows', () => {
  it('picks the top two and the rows around the state', () => {
    expect(sampleRows(50, 20)).toEqual([0, 1, 19, 20, 21])
  })

  it('makes up the number from the top where picks overlap or run off the end', () => {
    expect(sampleRows(50, 0)).toEqual([0, 1, 2, 3, 4])
    expect(sampleRows(50, 1)).toEqual([0, 1, 2, 3, 4])
    expect(sampleRows(50, 2)).toEqual([0, 1, 2, 3, 4])
    expect(sampleRows(50, 3)).toEqual([0, 1, 2, 3, 4])
    expect(sampleRows(50, 4)).toEqual([0, 1, 3, 4, 5])
    expect(sampleRows(50, 49)).toEqual([0, 1, 2, 48, 49])
  })

  it('shows the top rows for a state that is not ranked, and copes with short rankings', () => {
    expect(sampleRows(50, -1)).toEqual([0, 1, 2, 3, 4])
    expect(sampleRows(3, 2)).toEqual([0, 1, 2])
    expect(sampleRows(0, -1)).toEqual([])
  })
})

describe('KEY_RANKINGS', () => {
  it('have unique keys and only options their metric has', () => {
    expect(new Set(KEY_RANKINGS.map((k) => k.key)).size).toBe(KEY_RANKINGS.length)
    for (const k of KEY_RANKINGS) {
      const keys = getMetric(k.metricId).params.map((p) => p.key)
      expect(Object.keys(k.params).sort()).toEqual([...keys].sort())
    }
  })

  it('link to the ranking page with the same metric, projection and options', () => {
    for (const k of KEY_RANKINGS) {
      const s = readState(new URLSearchParams(rankingQuery(k, 'OH')))
      expect(s).toMatchObject({
        metricId: k.metricId,
        projection: k.projection,
        params: k.params,
        selected: 'OH',
      })
      // Every option is one the ranking page shows here, or the link would quietly drop it.
      const ctx = { projection: k.projection, values: k.params }
      const dropped = getMetric(k.metricId)
        .params.filter((p) => p.visible && !p.visible(ctx) && k.params[p.key] !== p.default)
        .map((p) => `${k.key}: ${paramLabel(p, ctx)}`)
      expect(dropped).toEqual([])
    }
  })
})
