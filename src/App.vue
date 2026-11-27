<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import {
  computeMetric,
  defaultParams,
  getMetric,
  rank,
  type MetricId,
  type ParamValues,
  type ProjectionId,
} from '@/lib'
import ControlsPanel from './components/ControlsPanel.vue'
import RankingList from './components/RankingList.vue'

const metricId = ref<MetricId>('aspect-ratio')
const projection = ref<ProjectionId>('geodesic')
const limit = ref(10)

const metric = computed(() => getMetric(metricId.value))
const params = ref<ParamValues>(defaultParams(metric.value))
watch(metric, (m) => (params.value = defaultParams(m)))

const ranked = computed(() =>
  rank(
    computeMetric(metricId.value, { projection: projection.value, params: params.value }),
    metric.value.higherIsBetter,
  ),
)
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
      <RankingList :results="shown" />
    </section>
  </main>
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
.notice {
  margin-top: 0;
  font-size: 0.9em;
  color: var(--color-text-muted);
}
</style>
