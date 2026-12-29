<script setup lang="ts">
/**
 * One key ranking on a state's page: the state drawn with its box, then a few rows of the ranking
 * around it (see `sampleRows`), like the ranking list's rows but smaller, with the state's own row
 * marked. Each row links to that state's details in the full ranking, and so does the drawing for
 * the state's own; the two highlight together. The heading links to the full ranking.
 */
import { computed, ref } from 'vue'
import type { MultiPolygon } from 'geojson'
import { drawState, getMetric, type RankedResult, type State, type StateDrawing } from '@/lib'
import { followLink } from '@/composables/useRoute'
import type { KeyRankingResults } from '@/composables/useKeyRankings'
import { rankingHref, sampleRows, type KeyRanking } from '@/ui/keyMetrics'
import { summaryMapLegend, summaryParts, type Units } from '@/ui/format'
import { mapValuesOf } from '@/ui/areaNote'
import MapMark from './MapMark.vue'
import ScoreValue from './ScoreValue.vue'
import StateOutline from './StateOutline.vue'

const props = defineProps<{
  ranking: KeyRanking
  state: State
  results?: KeyRankingResults
  error?: string
  outlines: ReadonlyMap<string, MultiPolygon>
  /** The state's full-resolution boundary, for its large drawing, once loaded. */
  fullOutline?: MultiPolygon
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

/**
 * Points closer than this fraction of the drawing are merged when drawing the full-resolution
 * outline: about half a device pixel at 2× for the 10rem drawing (see DETAIL_RESOLUTION in the
 * ranking page's modal).
 */
const LARGE_RESOLUTION = 700

function draw(
  r: RankedResult,
  detail?: number,
  outline = props.outlines.get(r.state.code),
): StateDrawing | undefined {
  return (
    outline &&
    drawState(outline, r, props.ranking.projection, props.ranking.projectionParams, { detail })
  )
}
const ownResult = computed(() =>
  own.value === undefined || own.value < 0 ? undefined : props.results!.ranked[own.value],
)
const ownDrawing = computed(() => {
  const r = ownResult.value
  if (!r) return undefined
  return props.fullOutline ? draw(r, LARGE_RESOLUTION, props.fullOutline) : draw(r)
})
/** The state's quantities measured on the flat map, marked in its summary (see `mapValuesOf`). */
const ownMapValues = computed(() =>
  ownResult.value
    ? mapValuesOf(ownResult.value, props.ranking.projection, props.ranking.projectionParams)
    : new Set<never>(),
)
const mapLegend = computed(() =>
  ownResult.value ? summaryMapLegend(ownResult.value.details, ownMapValues.value) : '',
)
const metric = computed(() => getMetric(props.ranking.metricId))
const fullRanking = computed(() => rankingHref(props.ranking))
/** A state's details in the full ranking. */
const detailsHref = (code: string) => rankingHref(props.ranking, code)
/**
 * The state whose row is under the pointer or focused, which shows its score with more digits. The
 * drawing counts as the state's own row: both link to the same place, so both highlight.
 */
const hot = ref<string>()
const ownHot = computed(() => hot.value === props.state.code)
const hotHandlers = (code: string) => ({
  pointerenter: () => (hot.value = code),
  pointerleave: () => hot.value === code && (hot.value = undefined),
  focus: () => (hot.value = code),
  blur: () => hot.value === code && (hot.value = undefined),
})
</script>

<template>
  <section class="sample">
    <h3>
      <a :href="fullRanking" @click="followLink">{{ ranking.label }}</a>
      <small>{{ ranking.detail }}</small>
    </h3>
    <p v-if="ranking.about" class="about">{{ ranking.about }}</p>
    <p v-if="error" class="error">Couldn't compute this ranking: {{ error }}</p>
    <p v-else-if="!results" class="notice">Computing…</p>
    <template v-else>
      <a
        v-if="ownResult"
        class="drawing-link"
        :class="{ hot: ownHot }"
        :href="detailsHref(state.code)"
        @click="followLink"
        v-on="hotHandlers(state.code)"
      >
        <span class="drawing">
          <StateOutline
            v-if="ownDrawing"
            :drawing="ownDrawing"
            :label="`${state.name} with its box for ${ranking.label.toLowerCase()}`"
          />
        </span>
        <span class="summary">
          <template v-for="(p, i) in summaryParts(ownResult.details, units, ownMapValues)" :key="i"
            ><template v-if="i"> · </template>{{ p.text }}<MapMark v-if="p.map"
          /></template>
        </span>
      </a>
      <p v-else-if="reason" class="notice">Not ranked: {{ reason }}</p>
      <ol class="rows">
        <template v-for="{ r, thumb, gapBefore } in rows" :key="r.state.code">
          <li v-if="gapBefore" class="gap" aria-hidden="true">⋮</li>
          <li>
            <a
              v-if="r.state.code === state.code"
              class="row own"
              :class="{ hot: ownHot }"
              :href="detailsHref(r.state.code)"
              aria-current="true"
              @click="followLink"
              v-on="hotHandlers(state.code)"
            >
              <span class="rank">{{ r.rank }}</span>
              <span class="thumb"><StateOutline v-if="thumb" :drawing="thumb" compact /></span>
              <span class="name">{{ r.state.name }}</span>
              <ScoreValue
                class="score"
                :score="r.score"
                :metric="metric"
                :expanded="hot === r.state.code"
              />
              <span class="chevron" aria-hidden="true">›</span>
            </a>
            <a
              v-else
              class="row"
              :href="detailsHref(r.state.code)"
              @click="followLink"
              v-on="hotHandlers(r.state.code)"
            >
              <span class="rank">{{ r.rank }}</span>
              <span class="thumb"><StateOutline v-if="thumb" :drawing="thumb" compact /></span>
              <span class="name">{{ r.state.name }}</span>
              <ScoreValue
                class="score"
                :score="r.score"
                :metric="metric"
                :expanded="hot === r.state.code"
              />
              <span class="chevron" aria-hidden="true">›</span>
            </a>
          </li>
        </template>
      </ol>
      <p v-if="mapLegend" class="legend"><MapMark bare /> {{ mapLegend }}</p>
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
.about {
  margin: -0.25rem 0 0.5rem;
  color: var(--color-text-muted);
  font-size: 0.8em;
}
h3 small {
  color: var(--color-text-muted);
  font-weight: normal;
  font-size: 0.85em;
}
.drawing-link {
  display: block;
  margin: 0 -0.35rem;
  padding: 0.35rem;
  border-radius: 6px;
  color: inherit;
  text-decoration: none;
}
.drawing {
  display: block;
  height: 10rem;
}
.summary {
  display: block;
  margin-top: 0.25rem;
  color: var(--color-text-muted);
  font-size: 0.85em;
  font-variant-numeric: tabular-nums;
  text-align: center;
}
/* At the card's bottom, so rows line up across cards whose headings wrap differently. */
.rows {
  margin: auto 0 0;
  padding: 0.5rem 0 0;
  list-style: none;
  font-size: 0.9em;
}
.row {
  display: grid;
  grid-template-columns: 1.75rem 2rem 1fr auto;
  align-items: center;
  gap: 0.5rem;
  padding: 0.15rem 0.35rem;
  border-radius: 4px;
  color: inherit;
  text-decoration: none;
}
.row.own {
  font-weight: 600;
  box-shadow: inset 3px 0 var(--color-state-edge);
}
.row:hover,
.row:focus-visible,
.row.hot,
.drawing-link:hover,
.drawing-link:focus-visible,
.drawing-link.hot {
  background: var(--color-hover);
}
.rows li.gap {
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
.score {
  font-variant-numeric: tabular-nums;
}
/* Without hover there's no highlight to show a row is a link, so it gets an arrow. */
.chevron {
  display: none;
  color: var(--color-text-muted);
}
@media (hover: none) {
  .row {
    grid-template-columns: 1.75rem 2rem 1fr auto auto;
  }
  .chevron {
    display: block;
  }
}
.legend {
  margin: 0.5rem 0 0;
  color: var(--color-text-muted);
  font-size: 0.8em;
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
