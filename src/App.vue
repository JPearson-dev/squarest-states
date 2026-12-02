<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  BOUNDARY_SOURCE,
  defaultParams,
  defaultProjectionParams,
  getMetric,
  getProjection,
  STATES,
  type MetricId,
  type ParamValues,
  type ProjectionId,
} from '@/lib'
import { useRanking } from './composables/useRanking'
import ControlsPanel from './components/ControlsPanel.vue'
import RankingList from './components/RankingList.vue'

const metricId = ref<MetricId>('aspect-ratio')
const projection = ref<ProjectionId>('geodesic')
const limit = ref(10)

const metric = computed(() => getMetric(metricId.value))
const params = ref<ParamValues>(defaultParams(metric.value))
watch(metric, (m) => (params.value = defaultParams(m)))

const projectionInfo = computed(() => getProjection(projection.value))
const projectionParams = ref<ParamValues>(defaultProjectionParams(projectionInfo.value))
watch(projectionInfo, (p) => (projectionParams.value = defaultProjectionParams(p)))

const { ranked, unranked, dataInfo, loading, error } = useRanking(
  metric,
  projection,
  projectionParams,
  params,
)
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
        <RankingList v-if="ranked.length" :results="shown" :class="{ stale: loading }" />
        <details v-if="unranked.length" class="unranked" :open="!ranked.length">
          <summary>Not ranked ({{ unranked.length }})</summary>
          <ul>
            <li v-for="g in unrankedGroups" :key="g.reason">{{ g.who }}: {{ g.reason }}</li>
          </ul>
        </details>
      </template>
    </section>
  </main>

  <footer>
    Boundaries: {{ BOUNDARY_SOURCE.name }}, {{ BOUNDARY_SOURCE.year }}, at
    {{ BOUNDARY_SOURCE.calculation.scale }} scale (detail ≈
    {{ BOUNDARY_SOURCE.calculation.detailMeters }} m, land border clipped at the coastline).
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
