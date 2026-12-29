<script setup lang="ts">
import { computed } from 'vue'
import {
  BOUNDARY_SETS,
  getBoundarySet,
  METRICS,
  metricFormula,
  PROJECTIONS,
  type BoundaryId,
  type Metric,
  type MetricId,
  type ParamValues,
  type Projection,
  type ProjectionId,
} from '@/lib'
import type { Units } from '@/ui/format'
import MathFormula from './MathFormula.vue'
import ParamControls from './ParamControls.vue'
import UnitsToggle from './UnitsToggle.vue'

const props = defineProps<{
  metric: Metric
  projectionInfo: Projection
  /** Explains the projection's areas when they aren't real ones (see `areaKind`). */
  areaSummary?: string
}>()

const boundary = defineModel<BoundaryId>('boundary', { required: true })
const metricId = defineModel<MetricId>('metricId', { required: true })
const projection = defineModel<ProjectionId>('projection', { required: true })
const params = defineModel<ParamValues>('params', { required: true })
const projectionParams = defineModel<ParamValues>('projectionParams', { required: true })
const units = defineModel<Units>('units', { required: true })

/** The metric's formula with the chosen options; an option may show its own instead. */
const formula = computed(() =>
  metricFormula(props.metric, { projection: projection.value, values: params.value }),
)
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
      <MathFormula v-if="formula" :tex="formula" />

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

      <label>
        Boundaries
        <select v-model="boundary">
          <option v-for="b in BOUNDARY_SETS" :key="b.id" :value="b.id">{{ b.name }}</option>
        </select>
      </label>
      <p class="hint">{{ getBoundarySet(boundary).description }}</p>
    </div>

    <!-- A display preference, not part of what's measured, so outside the box and lighter. -->
    <UnitsToggle v-model="units" class="units" />
  </form>
</template>

<style scoped>
.controls {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
/* A setting's name above its control; ParamControls styles its own the same way. */
label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-weight: 600;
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
/* Indented to line up with the controls inside the box. */
.units {
  margin-left: 0.75rem;
}
</style>
