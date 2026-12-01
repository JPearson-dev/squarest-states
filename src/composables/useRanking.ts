import { onScopeDispose, ref, shallowRef, watch, type Ref } from 'vue'
import { rank, type Metric, type ParamValues, type ProjectionId, type RankedResult } from '@/lib'
import { ComputeClient, type DataInfo } from '@/worker/client'

/**
 * Computes and ranks the selected metric in the compute worker whenever the inputs change.
 * Results from superseded requests are discarded.
 */
export function useRanking(
  metric: Ref<Metric>,
  projection: Ref<ProjectionId>,
  params: Ref<ParamValues>,
) {
  const client = new ComputeClient()
  onScopeDispose(() => client.terminate())

  const ranked = shallowRef<RankedResult[]>([])
  const dataInfo = shallowRef<DataInfo>()
  const loading = ref(true)
  const error = ref<string>()
  let latest = 0

  client.ready.then(
    (info) => (dataInfo.value = info),
    () => {}, // reported through compute() below
  )

  watch(
    [metric, projection, params],
    async ([m, p, ps]) => {
      const request = ++latest
      loading.value = true
      try {
        // Copy params out of Vue's reactive proxy: proxies can't be posted to a worker.
        const { results } = await client.compute(m.id, { projection: p, params: { ...ps } })
        if (request !== latest) return
        ranked.value = rank(results, m.higherIsBetter)
        error.value = undefined
      } catch (err) {
        if (request !== latest) return
        error.value = err instanceof Error ? err.message : String(err)
      } finally {
        if (request === latest) loading.value = false
      }
    },
    { immediate: true },
  )

  return { ranked, dataInfo, loading, error }
}
