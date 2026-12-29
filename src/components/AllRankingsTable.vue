<script setup lang="ts">
/**
 * Every ranking a summary may show for one projection (see `tableGroups`), with the state's rank
 * and score in each. Each row links to the state's details in that ranking. Beside the table, on
 * screens wide enough and with hover, the row under the pointer or focused is previewed like a
 * "Metrics visualized" card; it stays on the last row so the pointer can move into it. Touch
 * screens get the links alone: the details they lead to show the drawing.
 */
import { computed, ref, watch } from 'vue'
import type { MultiPolygon } from 'geojson'
import type { State } from '@/lib'
import { followLink, hrefOf } from '@/composables/useRoute'
import { useRankingResults } from '@/composables/useKeyRankings'
import { TABLE_VIEWS, TABLE_VIEW_IDS, tableGroups } from '@/ui/allRankings'
import { rankingQuery } from '@/ui/keyMetrics'
import { useStoredChoice } from '@/ui/storedFlag'
import { formatScore, type Units } from '@/ui/format'
import RankingSample from './RankingSample.vue'

const props = defineProps<{
  state: State
  outlines: ReadonlyMap<string, MultiPolygon>
  fullOutline?: MultiPolygon
  units: Units
}>()

const viewId = useStoredChoice('state-table-projection', TABLE_VIEW_IDS, 'geodesic')
const view = computed(() => TABLE_VIEWS.find((v) => v.id === viewId.value) ?? TABLE_VIEWS[0]!)
const groups = computed(() => tableGroups(view.value))
const rankings = computed(() => groups.value.flatMap((g) => g.rankings))
const { results, errors } = useRankingResults(() => rankings.value)

const rows = computed(() =>
  groups.value.map((g) => ({
    metric: g.metric,
    /** A metric without options has one row, named for the metric, and no heading row. */
    heading: g.rankings.some((k) => k.detail),
    rows: g.rankings.map((k) => {
      const res = results.value.get(k.key)
      const r = res?.ranked.find((x) => x.state.code === props.state.code)
      return {
        k,
        href: hrefOf({ page: 'rankings' }, rankingQuery(k, props.state.code)),
        error: errors.value.get(k.key),
        loading: !res,
        rank: r?.rank,
        of: res?.ranked.length,
        score: r && formatScore(r.score, g.metric),
        reason: res?.unranked.find((x) => x.state.code === props.state.code)?.unavailable,
      }
    }),
  })),
)
const loading = computed(() => rows.value.some((g) => g.rows.some((r) => r.loading && !r.error)))

/** The previewed row's key; the first row until another is pointed at or focused. */
const active = ref<string>()
watch(viewId, () => (active.value = undefined))
const preview = computed(
  () => rankings.value.find((k) => k.key === active.value) ?? rankings.value[0],
)
</script>

<template>
  <section class="all" :aria-busy="loading">
    <div class="head">
      <h3>All rankings</h3>
      <label>
        Projection
        <select v-model="viewId">
          <option v-for="v in TABLE_VIEWS" :key="v.id" :value="v.id">{{ v.label }}</option>
        </select>
      </label>
    </div>
    <div class="layout">
      <table>
        <caption class="visually-hidden">
          {{
            state.name
          }}'s place in every ranking, measured with
          {{
            view.label
          }}
        </caption>
        <thead>
          <tr>
            <th scope="col">Ranking</th>
            <th scope="col" class="num">Rank</th>
            <th scope="col" class="num">Score</th>
          </tr>
        </thead>
        <tbody v-for="g in rows" :key="g.metric.id">
          <tr v-if="g.heading" class="group">
            <th colspan="3" scope="rowgroup">{{ g.metric.name }}</th>
          </tr>
          <tr
            v-for="row in g.rows"
            :key="row.k.key"
            class="row"
            :class="{ hot: preview?.key === row.k.key, sub: g.heading }"
            @pointerenter="active = row.k.key"
          >
            <th scope="row">
              <a :href="row.href" @click="followLink" @focus="active = row.k.key">{{
                row.k.detail || g.metric.name
              }}</a>
            </th>
            <td v-if="row.error" colspan="2" class="error">Couldn't compute: {{ row.error }}</td>
            <template v-else-if="row.loading">
              <td class="num muted">…</td>
              <td class="num muted">…</td>
            </template>
            <template v-else-if="row.rank !== undefined">
              <td class="num">
                {{ row.rank }} <span class="muted">of {{ row.of }}</span>
              </td>
              <td class="num">{{ row.score }}<span class="chevron" aria-hidden="true">›</span></td>
            </template>
            <td v-else colspan="2" class="muted">Not ranked: {{ row.reason }}</td>
          </tr>
        </tbody>
      </table>
      <aside v-if="preview" class="preview" aria-label="Preview of the highlighted ranking">
        <RankingSample
          :key="preview.key"
          :ranking="preview"
          :state="state"
          :results="results.get(preview.key)"
          :error="errors.get(preview.key)"
          :outlines="outlines"
          :full-outline="fullOutline"
          :units="units"
        />
      </aside>
    </div>
  </section>
</template>

<style scoped>
.head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.5rem 1rem;
  margin: 2rem 0 0.75rem;
}
h3 {
  margin: 0;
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
.row.sub th {
  padding-left: 1.25rem;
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
