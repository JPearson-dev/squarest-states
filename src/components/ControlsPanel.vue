<script setup lang="ts">
import {
  METRICS,
  PROJECTIONS,
  type Metric,
  type MetricId,
  type ParamValues,
  type ProjectionId,
} from '@/lib'

defineProps<{ metric: Metric }>()

const metricId = defineModel<MetricId>('metricId', { required: true })
const projection = defineModel<ProjectionId>('projection', { required: true })
const params = defineModel<ParamValues>('params', { required: true })
const limit = defineModel<number>('limit', { required: true })

function setParam(key: string, value: boolean | string) {
  params.value = { ...params.value, [key]: value }
}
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

    <template v-for="p in metric.params" :key="p.key">
      <label v-if="p.kind === 'boolean'" class="inline">
        <input
          type="checkbox"
          :checked="Boolean(params[p.key])"
          @change="setParam(p.key, ($event.target as HTMLInputElement).checked)"
        />
        {{ p.label }}
      </label>
      <label v-else>
        {{ p.label }}
        <select
          :value="params[p.key]"
          @change="setParam(p.key, ($event.target as HTMLSelectElement).value)"
        >
          <option v-for="o in p.options" :key="o.value" :value="o.value">{{ o.label }}</option>
        </select>
      </label>
    </template>

    <label>
      Show
      <select v-model.number="limit">
        <option :value="5">Top 5</option>
        <option :value="10">Top 10</option>
        <option :value="0">All</option>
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
label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-weight: 600;
}
label.inline {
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
