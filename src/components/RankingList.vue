<script setup lang="ts">
import { nextTick, ref, useId } from 'vue'
import type { MetricResult, RankedResult, ResultDetails, StateDrawing } from '@/lib'
import { summaryParts, type Units } from '@/ui/format'
import MapMark from './MapMark.vue'
import StateOutline from './StateOutline.vue'

const props = withDefaults(
  defineProps<{
    results: RankedResult[]
    /**
     * Rows shown while collapsed; the rest are hidden but still rendered, so the whole ranking is
     * in the page (for search engines and find-in-page). Omit to always show every row.
     */
    collapsedRows?: number
    drawings?: Map<string, StateDrawing>
    units?: Units
    /** Which of a result's values are map values (see `mapQuantities`), labeled as such. */
    mapValues?: (r: MetricResult) => ReadonlySet<keyof ResultDetails>
  }>(),
  {
    collapsedRows: Infinity,
    drawings: () => new Map(),
    units: 'metric',
    mapValues: () => new Set<keyof ResultDetails>(),
  },
)
const emit = defineEmits<{ select: [code: string] }>()
/** Whether every row is shown. */
const expanded = defineModel<boolean>('expanded', { default: false })
const listId = useId()
const toggle = ref<HTMLButtonElement>()

async function onToggle() {
  if (!expanded.value) {
    // Keep the last visible row where it is, so the next one appears below it. Left alone, the
    // browser's scroll anchoring can pin the button or the footer instead and jump to the bottom.
    const last = document.getElementById(listId)?.children[props.collapsedRows - 1]
    const before = last?.getBoundingClientRect().top
    expanded.value = true
    await nextTick()
    const after = last?.getBoundingClientRect().top
    if (before !== undefined && after !== undefined) scrollBy(0, after - before)
    return
  }
  expanded.value = false
  // Collapsing from far down the list would leave the button off screen; bring it back.
  await nextTick()
  toggle.value?.scrollIntoView({ block: 'nearest' })
}
const hiddenRow = (i: number) => !expanded.value && i >= props.collapsedRows
</script>

<template>
  <div>
    <ol :id="listId" class="ranking">
      <li v-for="(r, i) in results" :key="r.state.code" :hidden="hiddenRow(i)">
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
    <button
      v-if="results.length > collapsedRows"
      ref="toggle"
      type="button"
      class="more"
      :aria-expanded="expanded"
      :aria-controls="listId"
      @click="onToggle"
    >
      {{ expanded ? `Show top ${collapsedRows}` : `Show all ${results.length}` }}
    </button>
  </div>
</template>

<style scoped>
.ranking {
  list-style: none;
  padding: 0;
  margin: 0;
  /* With each row's bottom border, every row is ruled above and below. */
  border-top: 1px solid var(--color-border);
}
li {
  border-bottom: 1px solid var(--color-border);
}
.more {
  /* A tab hanging from the list's bottom rule. */
  display: block;
  margin: -1px auto 0;
  padding: 0.3rem 0.9rem;
  border: 1px solid var(--color-border);
  border-top-color: var(--color-bg);
  border-radius: 0 0 6px 6px;
  background: none;
  color: inherit;
  font: inherit;
  font-size: 0.9em;
  cursor: pointer;
}
.more:hover {
  background: var(--color-control-hover);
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
