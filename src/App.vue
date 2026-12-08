<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  BOUNDARY_SOURCE,
  defaultParams,
  defaultProjectionParams,
  drawState,
  getMetric,
  getProjection,
  STATES,
  type DrawOptions,
  type MetricResult,
  type StateDrawing,
} from '@/lib'
import { useOutlines } from './composables/useOutlines'
import { useRanking } from './composables/useRanking'
import { readState, writeState } from './ui/urlState'
import { useStoredFlag } from './ui/storedFlag'
import ControlsPanel from './components/ControlsPanel.vue'
import RankingList from './components/RankingList.vue'
import StateDetail from './components/StateDetail.vue'

// Picker state starts from the URL, so rankings can be linked.
const initial = readState(new URLSearchParams(location.search))
const metricId = ref(initial.metricId)
const projection = ref(initial.projection)
const limit = ref(initial.limit)
const units = ref(initial.units)
/** The state whose detail view is open; in the URL so it survives reloads and can be linked. */
const selectedCode = ref(initial.selected)

const metric = computed(() => getMetric(metricId.value))
const params = ref(initial.params)
watch(metric, (m) => (params.value = defaultParams(m)))

const projectionInfo = computed(() => getProjection(projection.value))
const projectionParams = ref(initial.projectionParams)
watch(projectionInfo, (p) => (projectionParams.value = defaultProjectionParams(p)))

watch(
  [metricId, projection, params, projectionParams, limit, units, selectedCode],
  () => {
    const q = writeState({
      metricId: metricId.value,
      projection: projection.value,
      params: params.value,
      projectionParams: projectionParams.value,
      limit: limit.value,
      units: units.value,
      selected: selectedCode.value,
    }).toString()
    history.replaceState(history.state, '', q ? `?${q}` : location.pathname)
  },
  { deep: true },
)

const { ranked, unranked, resultProjection, dataInfo, loading, error } = useRanking(
  metric,
  projection,
  projectionParams,
  params,
)
const { outlines } = useOutlines()

/** Unranked states grouped by reason, since a reason often applies to every state. */
const unrankedGroups = computed(() => {
  const groups = new Map<string, string[]>()
  for (const r of unranked.value)
    groups.set(r.unavailable, [...(groups.get(r.unavailable) ?? []), r.state.name])
  return [...groups].map(([reason, names]) => ({
    reason,
    who: names.length === STATES.length ? 'All states' : names.join(', '),
  }))
})
const shown = computed(() => (limit.value > 0 ? ranked.value.slice(0, limit.value) : ranked.value))

// Draw in the projection the results came from, not the picker's: they differ while a new
// projection is computing, and boxes only line up with outlines in their own projection.
function draw(r: MetricResult, options?: DrawOptions): StateDrawing | undefined {
  const outline = outlines.value.get(r.state.code)
  const p = resultProjection.value
  return outline && p && drawState(outline, r, p.projection, p.projectionParams, options)
}
const drawings = computed(() => {
  const map = new Map<string, StateDrawing>()
  for (const r of shown.value) {
    const d = draw(r)
    if (d) map.set(r.state.code, d)
  }
  return map
})

const selected = computed(
  () =>
    selectedCode.value &&
    (ranked.value.find((r) => r.state.code === selectedCode.value) ??
      unranked.value.find((r) => r.state.code === selectedCode.value)),
)
const showGraticule = useStoredFlag('graticule')
const selectedDrawing = computed(() =>
  selected.value ? draw(selected.value, { graticule: showGraticule.value }) : undefined,
)
const resultProjectionInfo = computed(() =>
  resultProjection.value ? getProjection(resultProjection.value.projection) : projectionInfo.value,
)
</script>

<template>
  <header>
    <h1>Square States</h1>
    <p>Explore how square each US state is.</p>
  </header>

  <main class="layout">
    <aside>
      <ControlsPanel
        v-model:metric-id="metricId"
        v-model:projection="projection"
        v-model:params="params"
        v-model:projection-params="projectionParams"
        v-model:limit="limit"
        v-model:units="units"
        :metric="metric"
        :projection-info="projectionInfo"
      />
    </aside>
    <section>
      <p v-if="error" class="error" role="alert">Couldn't compute rankings: {{ error }}</p>
      <p v-else-if="loading && !ranked.length && !unranked.length" class="notice">
        Loading boundary data…
      </p>
      <template v-else>
        <RankingList
          v-if="ranked.length"
          :results="shown"
          :drawings="drawings"
          :units="units"
          :class="{ stale: loading }"
          @select="selectedCode = $event"
        />
        <details v-if="unranked.length" class="unranked" :open="!ranked.length">
          <summary>Not ranked ({{ unranked.length }})</summary>
          <ul>
            <li v-for="g in unrankedGroups" :key="g.reason">{{ g.who }}: {{ g.reason }}</li>
          </ul>
        </details>
      </template>
    </section>
  </main>

  <StateDetail
    :result="selected || undefined"
    :drawing="selectedDrawing"
    :metric="metric"
    :projection-info="resultProjectionInfo"
    :projection-params="resultProjection?.projectionParams ?? projectionParams"
    v-model:graticule="showGraticule"
    :units="units"
    @close="selectedCode = undefined"
  />

  <footer>
    Boundaries: {{ BOUNDARY_SOURCE.name }}, {{ BOUNDARY_SOURCE.year }}, at
    {{ BOUNDARY_SOURCE.calculation.scale }} scale (detail ≈
    {{ BOUNDARY_SOURCE.calculation.detailMeters }} m, land border clipped at the coastline);
    outlines {{ BOUNDARY_SOURCE.display.description }}.
    <template v-if="dataInfo">
      {{ dataInfo.pointCount.toLocaleString() }} boundary points, loaded in
      {{ Math.round(dataInfo.loadMs) }} ms.
    </template>
    <a :href="BOUNDARY_SOURCE.url" target="_blank" rel="noopener">Source</a>.
  </footer>
</template>

<style scoped>
header h1 {
  margin: 0;
}
.layout {
  display: grid;
  gap: 2rem;
  margin-top: 1.5rem;
}
@media (min-width: 768px) {
  .layout {
    grid-template-columns: 18rem 1fr;
  }
}
.error {
  margin-top: 0;
  color: #cf222e;
}
.stale {
  opacity: 0.6;
}
footer {
  margin-top: 2rem;
  font-size: 0.85em;
  color: var(--color-text-muted);
}
.unranked {
  margin-top: 1rem;
  font-size: 0.9em;
  color: var(--color-text-muted);
}
.notice {
  margin-top: 0;
  font-size: 0.9em;
  color: var(--color-text-muted);
}
</style>
