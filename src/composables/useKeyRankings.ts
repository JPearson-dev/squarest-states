import { onScopeDispose, shallowRef } from 'vue'
import { getMetric, rank, unavailable, type RankedResult } from '@/lib'
import { KEY_RANKINGS, type KeyRanking } from '@/ui/keyMetrics'
import { sharedComputeClient } from '@/worker/client'

export interface KeyRankingResults {
  ranked: RankedResult[]
  unranked: ReturnType<typeof unavailable>
}

/** Each key ranking's results, computed once per page load and shared by every state's page. */
const computed = new Map<string, Promise<KeyRankingResults>>()
function load(k: KeyRanking): Promise<KeyRankingResults> {
  let p = computed.get(k.key)
  if (!p) {
    p = sharedComputeClient()
      .computeEach(k.metricId, {
        projection: k.projection,
        projectionParams: k.projectionParams,
        params: k.params,
      })
      .then(({ results }) => ({
        ranked: rank(results, getMetric(k.metricId).higherIsBetter),
        unranked: unavailable(results),
      }))
    computed.set(k.key, p)
    p.catch(() => computed.delete(k.key)) // retried on the next page that asks
  }
  return p
}

/**
 * The key rankings' results by key, filled in as each finishes (they're computed in order), and
 * an error message for any that failed.
 */
export function useKeyRankings() {
  const results = shallowRef(new Map<string, KeyRankingResults>())
  const errors = shallowRef(new Map<string, string>())
  let active = true
  onScopeDispose(() => (active = false))
  for (const k of KEY_RANKINGS)
    load(k).then(
      (r) => {
        if (active) results.value = new Map(results.value).set(k.key, r)
      },
      (err) => {
        if (active)
          errors.value = new Map(errors.value).set(
            k.key,
            err instanceof Error ? err.message : String(err),
          )
      },
    )
  return { results, errors }
}
