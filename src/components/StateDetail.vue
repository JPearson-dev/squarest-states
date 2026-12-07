<script setup lang="ts">
import { ref, watch } from 'vue'
import type { Metric, MetricResult, Projection, StateDrawing } from '@/lib'
import { detailRows, type Units } from '@/ui/format'
import StateOutline from './StateOutline.vue'

const props = defineProps<{
  result?: MetricResult & { rank?: number }
  drawing?: StateDrawing
  metric: Metric
  projectionInfo: Projection
  units: Units
}>()
const emit = defineEmits<{ close: [] }>()

const dialog = ref<HTMLDialogElement>()
watch(
  () => props.result,
  (r) => {
    const el = dialog.value
    if (!el) return
    // jsdom (tests) doesn't implement showModal.
    if (r && !el.open) el.showModal?.()
    else if (!r && el.open) el.close?.()
  },
  { flush: 'post' },
)

/** Close when clicking the backdrop (the dialog element itself, outside its content). */
function onClick(e: MouseEvent) {
  if (e.target === dialog.value) emit('close')
}
</script>

<template>
  <dialog ref="dialog" class="detail" @close="emit('close')" @click="onClick">
    <div v-if="result" class="content">
      <header>
        <h2>
          <span v-if="result.rank" class="rank">{{ result.rank }}.</span> {{ result.state.name }}
        </h2>
        <button type="button" class="close" aria-label="Close" @click="emit('close')">×</button>
      </header>
      <p class="score">
        {{ metric.name }}:
        <strong>{{ result.score === null ? 'not ranked' : result.score.toFixed(4) }}</strong>
        <template v-if="result.unavailable"> — {{ result.unavailable }}</template>
      </p>
      <div class="figure">
        <StateOutline
          v-if="drawing"
          :drawing="drawing"
          :label="`Outline of ${result.state.name}`"
        />
      </div>
      <dl>
        <template v-for="row in detailRows(result.details, units)" :key="row.label">
          <dt>{{ row.label }}</dt>
          <dd>{{ row.value }}</dd>
        </template>
      </dl>
      <p class="note">
        Measured in the {{ projectionInfo.name }} projection<template
          v-if="!projectionInfo.equalArea"
          >, which isn't equal-area: lengths and areas are as they appear on that map, not on the
          ground</template
        >. The outline is drawn from simplified 1:20m boundaries; the box comes from the 1:500k data
        used for the calculation<template v-if="projectionInfo.id === 'geodesic'"
          >, and is a latitude/longitude box shown in the local projection</template
        >.
      </p>
    </div>
  </dialog>
</template>

<style scoped>
.detail {
  width: min(36rem, calc(100vw - 2rem));
  padding: 0;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-bg);
  color: var(--color-text);
}
.detail::backdrop {
  background: rgb(0 0 0 / 0.4);
}
.content {
  padding: 1rem 1.25rem;
}
header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
h2 {
  margin: 0;
}
.rank {
  color: var(--color-text-muted);
}
.close {
  border: 0;
  background: none;
  color: inherit;
  font-size: 1.5rem;
  line-height: 1;
  cursor: pointer;
}
.score {
  margin: 0.25rem 0 0.75rem;
}
.figure {
  height: min(22rem, 60vh);
}
dl {
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.25rem 1rem;
  margin: 1rem 0;
  font-variant-numeric: tabular-nums;
}
dt {
  color: var(--color-text-muted);
}
dd {
  margin: 0;
}
.note {
  margin: 0;
  font-size: 0.85em;
  color: var(--color-text-muted);
}
</style>
