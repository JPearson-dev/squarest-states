<script setup lang="ts">
import {
  METRICS,
  PROJECTIONS,
  type Metric,
  type MetricId,
  type ParamValues,
  type Projection,
  type ProjectionId,
} from '@/lib'
import type { Units } from '@/ui/format'
import ParamControls from './ParamControls.vue'

defineProps<{
  metric: Metric
  projectionInfo: Projection
  /** Explains the projection's areas when they aren't real ones (see `areaKind`). */
  areaSummary?: string
}>()

const metricId = defineModel<MetricId>('metricId', { required: true })
const projection = defineModel<ProjectionId>('projection', { required: true })
const params = defineModel<ParamValues>('params', { required: true })
const projectionParams = defineModel<ParamValues>('projectionParams', { required: true })
const limit = defineModel<number>('limit', { required: true })
const units = defineModel<Units>('units', { required: true })
</script>

<template>
  <form class="controls" @submit.prevent>
    <label>
      Metric
      <select v-model="metricId">
        <option v-for="m in METRICS" :key="m.id" :value="m.id">{{ m.name }}</option>
      </select>
    </label>
    <p class="hint">{{ metric.description }}</p>

    <label>
      Projection
      <select v-model="projection">
        <option v-for="p in PROJECTIONS" :key="p.id" :value="p.id">{{ p.name }}</option>
      </select>
    </label>
    <p class="hint">{{ projectionInfo.description }}</p>
    <p v-if="areaSummary" class="hint">{{ areaSummary }}</p>
    <ParamControls v-model="projectionParams" :params="projectionInfo.params" />

    <ParamControls v-model="params" :params="metric.params" />

    <label>
      Show
      <select v-model.number="limit">
        <option :value="5">Top 5</option>
        <option :value="10">Top 10</option>
        <option :value="0">All</option>
      </select>
    </label>

    <label>
      Units
      <select v-model="units">
        <option value="metric">Kilometers</option>
        <option value="us">Miles</option>
      </select>
    </label>
  </form>
</template>

<style scoped>
.controls {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
:deep(label) {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-weight: 600;
}
:deep(label.inline) {
  flex-direction: row;
  align-items: center;
  font-weight: normal;
}
.hint {
  margin: -0.25rem 0 0;
  font-size: 0.9em;
  color: var(--color-text-muted);
}
</style>
