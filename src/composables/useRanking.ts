import { ref, shallowRef, watch, type Ref } from 'vue'
import {
  rank,
  unavailable,
  type BoundaryId,
  type Metric,
  type ParamValues,
  type ProjectionId,
  type RankedResult,
} from '@/lib'
import { sharedComputeClient, type DataInfo } from '@/worker/client'

/**
 * Computes and ranks the selected metric in the compute worker whenever the inputs change.
 * Results from superseded requests are discarded.
 */
export function useRanking(
  boundary: Ref<BoundaryId>,
  metric: Ref<Metric>,
  projection: Ref<ProjectionId>,
  projectionParams: Ref<ParamValues>,
  params: Ref<ParamValues>,
) {
  const client = sharedComputeClient()

  const ranked = shallowRef<RankedResult[]>([])
  const unranked = shallowRef<ReturnType<typeof unavailable>>([])
  /**
   * The boundaries and projection the current results were computed with (lags the inputs while
   * computing).
   */
  const resultProjection = shallowRef<{
    boundary: BoundaryId
    projection: ProjectionId
    projectionParams: ParamValues
  }>()
  /** The metric and options the current results were computed with (lag like the projection). */
  const resultMetric = shallowRef<{ metric: Metric; params: ParamValues }>()
  const dataInfo = shallowRef<DataInfo>()
  const loading = ref(true)
  const error = ref<string>()
  let latest = 0

  client.ready.then(
    (info) => (dataInfo.value = info),
    () => {}, // reported through compute() below
  )

  watch(
    [boundary, metric, projection, projectionParams, params],
    async ([b, m, p, pps, ps]) => {
      const request = ++latest
      loading.value = true
      try {
        // Copy params out of Vue's reactive proxy: proxies can't be posted to a worker.
        const projectionParams = { ...pps }
        const params = { ...ps }
        const { results } = await client.compute(m.id, {
          boundary: b,
          projection: p,
          projectionParams,
          params,
        })
        if (request !== latest) return
        resultProjection.value = { boundary: b, projection: p, projectionParams }
        resultMetric.value = { metric: m, params }
        ranked.value = rank(results, m.higherIsBetter)
        unranked.value = unavailable(results)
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

  /** A state's full-resolution boundary from the worker, for the detail view. */
  const fullOutline = (code: string, b: BoundaryId) => client.outline(code, b)

  return { ranked, unranked, resultProjection, resultMetric, dataInfo, loading, error, fullOutline }
}
