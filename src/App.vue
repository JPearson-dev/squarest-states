<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  BOUNDARY_SOURCE,
  defaultParams,
  getMetric,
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

const { ranked, dataInfo, loading, error } = useRanking(metric, projection, params)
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
        v-model:limit="limit"
        :metric="metric"
      />
    </aside>
    <section>
      <p class="notice">
        Scores are placeholder random values until the real algorithms are implemented.
      </p>
      <p v-if="error" class="error" role="alert">Couldn't compute rankings: {{ error }}</p>
      <p v-else-if="loading && !ranked.length" class="notice">Loading boundary data…</p>
      <RankingList v-else :results="shown" :class="{ stale: loading }" />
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
.notice {
  margin-top: 0;
  font-size: 0.9em;
  color: var(--color-text-muted);
}
</style>
