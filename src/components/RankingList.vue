<script setup lang="ts">
import type { MetricResult, RankedResult, ResultDetails, StateDrawing } from '@/lib'
import { summaryParts, type Units } from '@/ui/format'
import MapMark from './MapMark.vue'
import StateOutline from './StateOutline.vue'

withDefaults(
  defineProps<{
    results: RankedResult[]
    drawings?: Map<string, StateDrawing>
    units?: Units
    /** Which of a result's values are map values (see `mapQuantities`), labeled as such. */
    mapValues?: (r: MetricResult) => ReadonlySet<keyof ResultDetails>
  }>(),
  { drawings: () => new Map(), units: 'metric', mapValues: () => new Set<keyof ResultDetails>() },
)
const emit = defineEmits<{ select: [code: string] }>()
</script>

<template>
  <ol class="ranking">
    <li v-for="r in results" :key="r.state.code">
      <button type="button" class="row" @click="emit('select', r.state.code)">
        <span class="rank">{{ r.rank }}</span>
        <span class="thumb">
          <StateOutline
            v-if="drawings.get(r.state.code)"
            :drawing="drawings.get(r.state.code)!"
            :label="`Outline of ${r.state.name}`"
            compact
          />
        </span>
        <span class="name">
          {{ r.state.name }}
          <small class="summary"
            ><template v-for="(p, i) in summaryParts(r.details, units, mapValues(r))" :key="i"
              ><template v-if="i"> · </template>{{ p.text }}<MapMark v-if="p.map" /></template
          ></small>
        </span>
        <span class="score">{{ r.score.toFixed(3) }}</span>
      </button>
    </li>
  </ol>
</template>

<style scoped>
.ranking {
  list-style: none;
  padding: 0;
  margin: 0;
}
li {
  border-bottom: 1px solid var(--color-border);
}
.row {
  display: grid;
  grid-template-columns: 2rem 3rem 1fr auto;
  align-items: center;
  gap: 0.75rem;
  width: 100%;
  padding: 0.4rem 0.5rem;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.row:hover,
.row:focus-visible {
  background: var(--color-hover);
}
.rank {
  color: var(--color-text-muted);
  text-align: right;
}
.thumb {
  width: 3rem;
  height: 3rem;
}
.name {
  display: flex;
  flex-direction: column;
}
.summary {
  color: var(--color-text-muted);
  font-variant-numeric: tabular-nums;
}
.score {
  font-variant-numeric: tabular-nums;
}
</style>
