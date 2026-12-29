import { onScopeDispose, shallowRef, watch } from 'vue'
import { getMetric, rank, unavailable, type RankedResult } from '@/lib'
import { KEY_RANKINGS, rankingHref, type KeyRanking } from '@/ui/keyMetrics'
import { sharedComputeClient } from '@/worker/client'

export interface KeyRankingResults {
  ranked: RankedResult[]
  unranked: ReturnType<typeof unavailable>
}

/**
 * Each ranking's results, computed once per page load and shared by every state's page. Keyed by
 * the ranking page URL, so a key ranking and a table row with the same settings share one.
 */
const computed = new Map<string, Promise<KeyRankingResults>>()
function load(k: KeyRanking): Promise<KeyRankingResults> {
  const id = rankingHref(k)
  let p = computed.get(id)
  if (!p) {
    p = sharedComputeClient()
      .computeEach(k.metricId, {
        boundary: k.boundary,
        projection: k.projection,
        projectionParams: k.projectionParams,
        params: k.params,
      })
      .then(({ results }) => ({
        ranked: rank(results, getMetric(k.metricId).higherIsBetter),
        unranked: unavailable(results),
      }))
    computed.set(id, p)
    p.catch(() => computed.delete(id)) // retried on the next page that asks
  }
  return p
}

/**
 * Results for the rankings `list` returns, by each one's `key`, filled in as each finishes (they're
 * computed in order), and an error message for any that failed. When the list changes, rankings
 * not asked for yet are computed too; results already in stay.
 */
export function useRankingResults(list: () => readonly KeyRanking[]) {
  const results = shallowRef(new Map<string, KeyRankingResults>())
  const errors = shallowRef(new Map<string, string>())
  const asked = new Set<string>()
  let active = true
  onScopeDispose(() => (active = false))
  watch(
    list,
    (rankings) => {
      for (const k of rankings) {
        if (asked.has(k.key)) continue
        asked.add(k.key)
        load(k).then(
          (r) => {
            if (!active) return
            results.value = new Map(results.value).set(k.key, r)
            if (errors.value.has(k.key)) {
              const e = new Map(errors.value)
              e.delete(k.key)
              errors.value = e
            }
          },
          (err) => {
            asked.delete(k.key) // asked again if the list comes back to it
            if (active)
              errors.value = new Map(errors.value).set(
                k.key,
                err instanceof Error ? err.message : String(err),
              )
          },
        )
      }
    },
    { immediate: true },
  )
  return { results, errors }
}

/** The key rankings' results by key (see `useRankingResults`). */
export const useKeyRankings = () => useRankingResults(() => KEY_RANKINGS)
