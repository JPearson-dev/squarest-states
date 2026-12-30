<script setup lang="ts">
/**
 * Every ranking for one projection and set of boundaries (see `tableGroups`), under headings for
 * the metric and, where there's more than one option, the first, with the state's rank and score in
 * each. Each row links to the state's details in that ranking. Beside the table, on
 * screens wide enough and with hover, the row under the pointer or focused is previewed like a
 * "Metrics visualized" card; it stays on the last row so the pointer can move into it. Touch
 * screens get the links alone: the details they lead to show the drawing.
 */
import { computed, ref, shallowRef, watch } from 'vue'
import type { MultiPolygon } from 'geojson'
import {
  BOUNDARY_SETS,
  DEFAULT_BOUNDARY,
  getBoundarySet,
  type BoundaryId,
  type Metric,
  type State,
} from '@/lib'
import { useOutlines } from '@/composables/useOutlines'
import { sharedComputeClient } from '@/worker/client'
import { followLink } from '@/composables/useRoute'
import { useRankingResults } from '@/composables/useKeyRankings'
import {
  TABLE_VIEWS,
  TABLE_VIEW_IDS,
  tableGroups,
  tableRankings,
  type TableRow,
} from '@/ui/allRankings'
import { rankingHref } from '@/ui/keyMetrics'
import { useStoredChoice } from '@/ui/storedFlag'
import { formatScore, type Units } from '@/ui/format'
import RankingSample from './RankingSample.vue'

const props = defineProps<{
  state: State
  /** Land-border outlines and the state's full land border, as the page has them already. */
  outlines: ReadonlyMap<string, MultiPolygon>
  fullOutline?: MultiPolygon
  units: Units
}>()

const viewId = useStoredChoice('state-table-projection', TABLE_VIEW_IDS, 'ellipsoid')
const view = computed(() => TABLE_VIEWS.find((v) => v.id === viewId.value) ?? TABLE_VIEWS[0]!)
const boundary = useStoredChoice<BoundaryId>(
  'state-table-boundary',
  BOUNDARY_SETS.map((b) => b.id),
  DEFAULT_BOUNDARY,
)
const groups = computed(() => tableGroups(view.value, boundary.value))
const rankings = computed(() => tableRankings(groups.value))
const { results, errors } = useRankingResults(() => rankings.value)

const rowOf = (row: TableRow, metric: Metric) => {
  const k = row.ranking
  const res = results.value.get(k.key)
  const r = res?.ranked.find((x) => x.state.code === props.state.code)
  return {
    k,
    label: row.label,
    href: rankingHref(k, props.state.code),
    error: errors.value.get(k.key),
    loading: !res,
    rank: r?.rank,
    of: res?.ranked.length,
    score: r && formatScore(r.score, metric),
    reason: res?.unranked.find((x) => x.state.code === props.state.code)?.unavailable,
  }
}
const shown = computed(() =>
  groups.value.map((g) => ({
    metric: g.metric,
    subgroups: g.subgroups.map((s) => ({
      heading: s.heading,
      rows: s.rows.map((row) => rowOf(row, g.metric)),
    })),
  })),
)
const loading = computed(() =>
  shown.value.some((g) => g.subgroups.some((s) => s.rows.some((r) => r.loading && !r.error))),
)

/** The previewed row's key; the first row until another is pointed at or focused. */
const active = ref<string>()
watch([viewId, boundary], () => (active.value = undefined))
/**
 * The previewed ranking, with the projection (and boundaries, unless land territory) added to its
 * options, as the card doesn't say.
 */
const preview = computed(() => {
  const k = rankings.value.find((k) => k.key === active.value) ?? rankings.value[0]
  const boundaries = boundary.value === DEFAULT_BOUNDARY ? '' : getBoundarySet(boundary.value).name
  return k && { ...k, detail: [k.detail, view.value.label, boundaries].filter(Boolean).join(' · ') }
})

/** Outlines for the preview, in the table's boundaries: the page's own for land territory. */
const { outlines: setOutlines, outlinesBoundary } = useOutlines(() => boundary.value)
const previewOutlines = computed(() =>
  boundary.value === DEFAULT_BOUNDARY
    ? props.outlines
    : outlinesBoundary.value === boundary.value
      ? setOutlines.value
      : new Map<string, MultiPolygon>(),
)
/** The state's full boundary in the table's boundaries, for the preview's large drawing. */
const setFullOutline = shallowRef<{ boundary: BoundaryId; geometry: MultiPolygon }>()
watch(
  boundary,
  (b) => {
    if (b === DEFAULT_BOUNDARY || setFullOutline.value?.boundary === b) return
    sharedComputeClient()
      .outline(props.state.code, b)
      .then(
        (geometry) => {
          if (boundary.value === b) setFullOutline.value = { boundary: b, geometry }
        },
        () => {}, // keep the simplified outline
      )
  },
  { immediate: true },
)
const previewFullOutline = computed(() =>
  boundary.value === DEFAULT_BOUNDARY
    ? props.fullOutline
    : setFullOutline.value?.boundary === boundary.value
      ? setFullOutline.value.geometry
      : undefined,
)
</script>

<template>
  <section class="all" :aria-busy="loading">
    <div class="layout">
      <div class="main">
        <div class="head">
          <h3>All rankings</h3>
          <div class="pickers">
            <label>
              Projection
              <select v-model="viewId">
                <option v-for="v in TABLE_VIEWS" :key="v.id" :value="v.id">{{ v.label }}</option>
              </select>
            </label>
            <label>
              Boundaries
              <select v-model="boundary">
                <option v-for="b in BOUNDARY_SETS" :key="b.id" :value="b.id">{{ b.name }}</option>
              </select>
            </label>
          </div>
        </div>
        <table>
          <caption class="visually-hidden">
            {{
              state.name
            }}'s place in every ranking, measured with
            {{
              view.label
            }}
            and
            {{
              getBoundarySet(boundary).name.toLowerCase()
            }}
          </caption>
          <thead>
            <tr>
              <th scope="col">Ranking</th>
              <th scope="col" class="num">Rank</th>
              <th scope="col" class="num">Score</th>
            </tr>
          </thead>
          <tbody v-for="g in shown" :key="g.metric.id">
            <tr class="group">
              <th colspan="3" scope="rowgroup">{{ g.metric.name }}</th>
            </tr>
            <template v-for="(sub, i) in g.subgroups" :key="i">
              <tr v-if="sub.heading" class="subgroup">
                <th colspan="3">{{ sub.heading }}</th>
              </tr>
              <tr
                v-for="row in sub.rows"
                :key="row.k.key"
                class="row"
                :class="{ hot: preview?.key === row.k.key, deep: sub.heading }"
                @pointerenter="active = row.k.key"
              >
                <th scope="row">
                  <a :href="row.href" @click="followLink" @focus="active = row.k.key"
                    ><span v-if="sub.heading" class="visually-hidden">{{ sub.heading }}, </span
                    >{{ row.label }}</a
                  >
                </th>
                <td v-if="row.error" colspan="2" class="error">
                  Couldn't compute: {{ row.error }}
                </td>
                <template v-else-if="row.loading">
                  <td class="num muted">…</td>
                  <td class="num muted">…</td>
                </template>
                <template v-else-if="row.rank !== undefined">
                  <td class="num">
                    {{ row.rank }} <span class="muted">of {{ row.of }}</span>
                  </td>
                  <td class="num">
                    {{ row.score }}<span class="chevron" aria-hidden="true">›</span>
                  </td>
                </template>
                <td v-else colspan="2" class="muted">Not ranked: {{ row.reason }}</td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
      <aside v-if="preview" class="preview" aria-label="Preview of the highlighted ranking">
        <RankingSample
          :key="preview.key"
          :ranking="preview"
          :state="state"
          :results="results.get(preview.key)"
          :error="errors.get(preview.key)"
          :outlines="previewOutlines"
          :full-outline="previewFullOutline"
          :units="units"
        />
      </aside>
    </div>
  </section>
</template>

<style scoped>
.all {
  margin-top: 2rem;
}
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  margin-bottom: 0.75rem;
}
h3 {
  margin: 0;
}
.pickers {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem 1rem;
}
label {
  font-size: 0.9em;
  color: var(--color-text-muted);
}
select {
  margin-left: 0.35rem;
  font: inherit;
  color: var(--color-text);
}
.layout {
  display: grid;
  gap: 1.5rem;
  align-items: start;
}
/* The preview needs hover to follow the rows, and room beside the table. */
.preview {
  display: none;
}
@media (hover: hover) and (min-width: 900px) {
  .layout {
    grid-template-columns: 1fr 19rem;
  }
  .preview {
    display: block;
    position: sticky;
    top: 1rem;
  }
}
table {
  border-collapse: collapse;
  width: 100%;
}
th,
td {
  padding: 0.35rem 0.5rem;
  border-bottom: 1px solid var(--color-border);
  text-align: left;
  vertical-align: top;
}
thead th {
  color: var(--color-text-muted);
  font-size: 0.85em;
  font-weight: normal;
}
tbody th {
  font-weight: normal;
}
.group th {
  padding-top: 0.9rem;
  font-weight: 600;
}
.subgroup th {
  padding-left: 1.25rem;
  padding-top: 0.6rem;
  color: var(--color-text-muted);
  font-size: 0.9em;
}
.row th {
  padding-left: 1.25rem;
}
.row.deep th {
  padding-left: 2.25rem;
}
/* The whole row is the link: its link's hit area is stretched over the row. */
.row {
  position: relative;
}
.row a {
  color: inherit;
  text-decoration: none;
}
.row a::after {
  content: '';
  position: absolute;
  inset: 0;
}
.row a:focus-visible {
  outline: none;
}
.row a:focus-visible::after {
  outline: 2px solid var(--color-accent);
  outline-offset: -2px;
  border-radius: 4px;
}
.row:hover,
.row:has(a:focus-visible) {
  background: var(--color-hover);
}
@media (hover: hover) and (min-width: 900px) {
  .row.hot {
    background: var(--color-hover);
  }
}
.num {
  text-align: right;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}
.muted {
  color: var(--color-text-muted);
}
.error {
  color: var(--color-error);
}
/* Without hover there's no highlight to show a row is a link, so it gets an arrow. */
.chevron {
  display: none;
  margin-left: 0.5rem;
  color: var(--color-text-muted);
}
@media (hover: none) {
  .chevron {
    display: inline;
  }
}
</style>
