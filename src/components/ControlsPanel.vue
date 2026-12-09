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
const units = defineModel<Units>('units', { required: true })
const UNIT_OPTIONS: { value: Units; label: string }[] = [
  { value: 'us', label: 'mi' },
  { value: 'metric', label: 'km' },
]
</script>

<template>
  <form class="controls" @submit.prevent>
    <div class="box">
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
      <ParamControls
        v-model="projectionParams"
        :params="projectionInfo.params"
        :projection="projection"
      />

      <ParamControls v-model="params" :params="metric.params" :projection="projection" />
    </div>

    <!-- A display preference, not part of what's measured, so outside the box and lighter. -->
    <div class="units" role="radiogroup" aria-label="Units">
      <label v-for="u in UNIT_OPTIONS" :key="u.value" :class="{ on: units === u.value }">
        <input v-model="units" type="radio" name="units" :value="u.value" />
        {{ u.label }}
      </label>
    </div>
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
/* The settings that define what's measured. */
.box {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: 8px;
}
/* km | mi: a small segmented toggle, built from radio buttons for keyboard and screen readers. */
.units {
  display: inline-flex;
  align-self: flex-start;
  /* Indented to line up with the controls inside the box. */
  margin-left: 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  overflow: hidden;
  font-size: 0.8em;
}
.units label {
  position: relative;
  flex-direction: row;
  padding: 0.15rem 0.65rem;
  font-weight: normal;
  color: var(--color-text-muted);
  cursor: pointer;
}
.units label + label {
  border-left: 1px solid var(--color-border);
}
.units label.on {
  /* Matches the dropdowns. */
  background: var(--color-control);
  color: var(--color-text);
  font-weight: 600;
}
.units input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}
.units label:has(input:focus-visible) {
  outline: 2px solid currentColor;
  outline-offset: -2px;
}
</style>
