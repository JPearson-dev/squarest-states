<script setup lang="ts">
/**
 * One key ranking on a state's page: the state drawn with its box, then a few rows of the ranking
 * around it (see `sampleRows`), like the ranking list's rows but smaller, with the state's own row
 * marked. Other states' rows link to their pages; the heading links to the full ranking.
 */
import { computed } from 'vue'
import type { MultiPolygon } from 'geojson'
import { drawState, type RankedResult, type State, type StateDrawing } from '@/lib'
import { followLink, hrefOf } from '@/composables/useRoute'
import type { KeyRankingResults } from '@/composables/useKeyRankings'
import { rankingQuery, sampleRows, type KeyRanking } from '@/ui/keyMetrics'
import { summaryParts, type Units } from '@/ui/format'
import StateOutline from './StateOutline.vue'

const props = defineProps<{
  ranking: KeyRanking
  state: State
  results?: KeyRankingResults
  error?: string
  outlines: ReadonlyMap<string, MultiPolygon>
  units: Units
}>()

/** Thumbnails here are about 32 px across; see THUMBNAIL_RESOLUTION on the ranking page. */
const THUMBNAIL_RESOLUTION = 150

const own = computed(() =>
  props.results?.ranked.findIndex((r) => r.state.code === props.state.code),
)
const reason = computed(
  () => props.results?.unranked.find((r) => r.state.code === props.state.code)?.unavailable,
)
/** The rows shown, with a gap marked before any row that doesn't follow the previous one. */
const rows = computed(() => {
  const ranked = props.results?.ranked
  if (!ranked || own.value === undefined) return []
  return sampleRows(ranked.length, own.value).map((i, n, all) => ({
    r: ranked[i]!,
    thumb: draw(ranked[i]!, THUMBNAIL_RESOLUTION),
    gapBefore: n > 0 && i !== all[n - 1]! + 1,
  }))
})

function draw(r: RankedResult, detail?: number): StateDrawing | undefined {
  const outline = props.outlines.get(r.state.code)
  return (
    outline &&
    drawState(outline, r, props.ranking.projection, props.ranking.projectionParams, { detail })
  )
}
const ownResult = computed(() =>
  own.value === undefined || own.value < 0 ? undefined : props.results!.ranked[own.value],
)
const ownDrawing = computed(() => ownResult.value && draw(ownResult.value))
const fullRanking = computed(() =>
  hrefOf({ page: 'rankings' }, rankingQuery(props.ranking, props.state.code)),
)
</script>

<template>
  <section class="sample">
    <h3>
      <a :href="fullRanking" @click="followLink">{{ ranking.label }}</a>
      <small>{{ ranking.detail }}</small>
    </h3>
    <p v-if="error" class="error">Couldn't compute this ranking: {{ error }}</p>
    <p v-else-if="!results" class="notice">Computing…</p>
    <template v-else>
      <div class="drawing">
        <StateOutline
          v-if="ownDrawing"
          :drawing="ownDrawing"
          :label="`${state.name} with its box for ${ranking.label.toLowerCase()}`"
        />
      </div>
      <p v-if="ownResult" class="summary">
        <template v-for="(p, i) in summaryParts(ownResult.details, units)" :key="i"
          ><template v-if="i"> · </template>{{ p.text }}</template
        >
      </p>
      <p v-else-if="reason" class="notice">Not ranked: {{ reason }}</p>
      <ol class="rows">
        <template v-for="{ r, thumb, gapBefore } in rows" :key="r.state.code">
          <li v-if="gapBefore" class="gap" aria-hidden="true">⋮</li>
          <li
            :class="{ own: r.state.code === state.code }"
            :aria-current="r.state.code === state.code ? 'true' : undefined"
          >
            <span class="rank">{{ r.rank }}</span>
            <span class="thumb">
              <StateOutline v-if="thumb" :drawing="thumb" compact />
            </span>
            <span v-if="r.state.code === state.code" class="name">{{ r.state.name }}</span>
            <a
              v-else
              class="name"
              :href="hrefOf({ page: 'state', state: r.state })"
              @click="followLink"
              >{{ r.state.name }}</a
            >
            <span class="score">{{ r.score.toFixed(3) }}</span>
          </li>
        </template>
      </ol>
    </template>
  </section>
</template>

<style scoped>
.sample {
  display: flex;
  flex-direction: column;
  padding: 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: 8px;
}
h3 {
  display: flex;
  flex-direction: column;
  margin: 0 0 0.5rem;
  font-size: 1rem;
}
h3 a {
  color: inherit;
}
h3 small {
  color: var(--color-text-muted);
  font-weight: normal;
  font-size: 0.85em;
}
.drawing {
  height: 10rem;
}
.summary {
  margin: 0.25rem 0 0.5rem;
  color: var(--color-text-muted);
  font-size: 0.85em;
  font-variant-numeric: tabular-nums;
  text-align: center;
}
.rows {
  margin: auto 0 0;
  padding: 0;
  list-style: none;
  font-size: 0.9em;
}
.rows li {
  display: grid;
  grid-template-columns: 1.75rem 2rem 1fr auto;
  align-items: center;
  gap: 0.5rem;
  padding: 0.15rem 0.35rem;
  border-radius: 4px;
}
.rows li.own {
  background: var(--color-hover);
  font-weight: 600;
}
.rows li.gap {
  display: block;
  padding: 0;
  color: var(--color-text-muted);
  line-height: 1;
  text-align: center;
}
.rank {
  color: var(--color-text-muted);
  text-align: right;
}
.thumb {
  width: 2rem;
  height: 2rem;
}
.name {
  color: inherit;
}
.score {
  font-variant-numeric: tabular-nums;
}
.notice {
  color: var(--color-text-muted);
  font-size: 0.9em;
}
.error {
  color: var(--color-error);
  font-size: 0.9em;
}
</style>
