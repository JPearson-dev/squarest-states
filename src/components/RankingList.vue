<script setup lang="ts">
import { nextTick, ref, useId } from 'vue'
import type { Metric, MetricResult, RankedResult, ResultDetails, StateDrawing } from '@/lib'
import { summaryParts, type Units } from '@/ui/format'
import MapMark from './MapMark.vue'
import ScoreValue from './ScoreValue.vue'
import StateOutline from './StateOutline.vue'

const props = withDefaults(
  defineProps<{
    results: RankedResult[]
    /** How scores are shown (as a percent or not); see `formatScore`. */
    metric?: Pick<Metric, 'percent'>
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
    metric: () => ({}),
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
const list = ref<HTMLOListElement>()

async function onToggle() {
  if (!expanded.value) {
    // Keep the last visible row where it is, so the next one appears below it. Left alone, the
    // browser's scroll anchoring can pin the button or the footer instead and jump to the bottom.
    const last = list.value?.children[props.collapsedRows - 1]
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
/** The row under the pointer or focused, which shows its score with more digits. */
const hot = ref<string>()
const cool = (code: string) => hot.value === code && (hot.value = undefined)
</script>

<template>
  <div>
    <ol :id="listId" ref="list" class="ranking">
      <!-- "until-found": find-in-page still searches hidden rows, and a match shows them all.
           Browsers without it treat it as plain hidden. -->
      <li
        v-for="(r, i) in results"
        :key="r.state.code"
        :hidden.attr="hiddenRow(i) ? 'until-found' : undefined"
        @beforematch="expanded = true"
      >
        <button
          type="button"
          class="row"
          @click="emit('select', r.state.code)"
          @pointerenter="hot = r.state.code"
          @pointerleave="cool(r.state.code)"
          @focus="hot = r.state.code"
          @blur="cool(r.state.code)"
        >
          <span class="rank">{{ r.rank }}</span>
          <span class="thumb">
            <StateOutline
              v-if="drawings.get(r.state.code)"
              :drawing="drawings.get(r.state.code)!"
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
          <ScoreValue
            class="score"
            :score="r.score"
            :metric="metric"
            :expanded="hot === r.state.code"
          />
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
      <span class="edge left" aria-hidden="true"></span
      ><span class="label"
        >{{ expanded ? `Show top ${collapsedRows}` : `Show all ${results.length}` }}
        <span aria-hidden="true">{{ expanded ? '▴' : '▾' }}</span></span
      ><span class="edge right" aria-hidden="true"></span>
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
/* Collapsed rows (hidden="until-found") are still laid out, at zero height, so find-in-page can
   reach them; without this their borders stack into a bar above the button. */
li[hidden] {
  border-bottom: 0;
}
.more {
  /* A tab hanging from the list's bottom rule, its top corners curving out of the rule into its
     sides. The button is a full-width strip that draws the rule itself, so the tab's shape can
     join the line and hovering affects the whole bottom of the list. */
  --line: var(--color-border);
  /* On hover: darker than the rule, lighter than muted text. */
  --line-hover: color-mix(in srgb, var(--color-text-muted) 55%, var(--color-border));
  --flare: 8px;
  position: relative;
  display: flex;
  align-items: flex-start;
  width: 100%;
  margin-top: -1px;
  padding: 0;
  border: 0;
  background: var(--color-bg);
  color: var(--color-text-muted);
  font: inherit;
  font-size: 0.9em;
  cursor: pointer;
}
.more:hover {
  --line: var(--line-hover);
  color: var(--color-text);
}
.more .edge {
  position: relative;
  flex: 1;
  box-sizing: border-box;
  height: var(--flare);
}
/* The straight part of the line, apart from the curve, so on hover it can fade from the tab's
   color back to the plain rule toward the list's ends. */
.more .edge::before {
  content: '';
  position: absolute;
  top: -1px;
  height: 1px;
  background: var(--color-border);
}
.more .left::before {
  left: 0;
  right: calc(var(--flare) - 1px);
}
.more .right::before {
  left: calc(var(--flare) - 1px);
  right: 0;
}
.more:hover .left::before {
  background: linear-gradient(to left, var(--line-hover), var(--color-border));
}
.more:hover .right::before {
  background: linear-gradient(to right, var(--line-hover), var(--color-border));
}
.more .left {
  margin-right: -1px;
  border-top: 1px solid var(--line);
  border-right: 1px solid var(--line);
  border-top-right-radius: var(--flare);
}
.more .right {
  margin-left: -1px;
  border-top: 1px solid var(--line);
  border-left: 1px solid var(--line);
  border-top-left-radius: var(--flare);
}
.more .label {
  position: relative;
  margin-top: var(--flare);
  padding: 0.1rem 0.9rem 0.35rem;
  border: 1px solid var(--line);
  border-top: 0;
  border-radius: 0 0 6px 6px;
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
