<script setup lang="ts">
/**
 * A state's page: where it ranks in the key rankings (`KEY_RANKINGS`), as a table, then each
 * ranking drawn with a few of the states around it, then every ranking for one projection.
 */
import { computed, shallowRef } from 'vue'
import type { MultiPolygon } from 'geojson'
import { drawNationalMap, getMetric, type State } from '@/lib'
import { followLink, hrefOf } from '@/composables/useRoute'
import { useOutlines } from '@/composables/useOutlines'
import { useKeyRankings } from '@/composables/useKeyRankings'
import { KEY_RANKINGS, rankingQuery } from '@/ui/keyMetrics'
import { useStoredChoice } from '@/ui/storedFlag'
import { formatScore } from '@/ui/format'
import UsMap from '@/components/UsMap.vue'
import RankingSample from '@/components/RankingSample.vue'
import AllRankingsTable from '@/components/AllRankingsTable.vue'
import { sharedComputeClient } from '@/worker/client'

const props = defineProps<{ state: State }>()

const units = useStoredChoice('units', ['us', 'metric'] as const, 'us')
const { outlines, error: outlineError } = useOutlines()
const { results, errors } = useKeyRankings()
const map = computed(() => (outlines.value.size ? drawNationalMap(outlines.value) : undefined))
/**
 * The state's full-resolution boundary, for the samples' large drawings: the simplified outlines
 * lose too much of small states (Rhode Island, Delaware) at that size. Until it arrives, or if it
 * fails, they use the simplified one. The page is keyed by state, so this runs once per state.
 */
const fullOutline = shallowRef<MultiPolygon>()
sharedComputeClient()
  .outline(props.state.code)
  .then(
    (geometry) => (fullOutline.value = geometry),
    () => {}, // keep the simplified outline
  )

/** The table's rows: the state's rank and score in each key ranking, once computed. */
const rows = computed(() =>
  KEY_RANKINGS.map((k) => {
    const res = results.value.get(k.key)
    const r = res?.ranked.find((x) => x.state.code === props.state.code)
    return {
      k,
      href: hrefOf({ page: 'rankings' }, rankingQuery(k, props.state.code)),
      error: errors.value.get(k.key),
      loading: !res,
      rank: r?.rank,
      of: res?.ranked.length,
      score: r && formatScore(r.score, getMetric(k.metricId)),
      reason: res?.unranked.find((x) => x.state.code === props.state.code)?.unavailable,
    }
  }),
)
const loading = computed(() => rows.value.some((r) => r.loading && !r.error))
</script>

<template>
  <article class="state-page" :aria-busy="loading">
    <nav class="crumbs" aria-label="Breadcrumb">
      <a :href="hrefOf({ page: 'states' })" @click="followLink">States</a>
      <span aria-hidden="true"> › </span>
      <span aria-current="page">{{ state.name }}</span>
    </nav>
    <div class="top">
      <div class="key">
        <h2>{{ state.name }}</h2>
        <p v-if="outlineError" class="error">
          Couldn't load the state outlines, so they aren't drawn: {{ outlineError }}
        </p>
        <table class="key-table">
          <caption class="visually-hidden">
            {{
              state.name
            }}'s place in the key rankings
          </caption>
          <thead>
            <tr>
              <th scope="col">Ranking</th>
              <th scope="col" class="num">Rank</th>
              <th scope="col" class="num">Score</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.k.key">
              <th scope="row">
                <a :href="row.href" @click="followLink">{{ row.k.label }}</a>
                <small>{{ row.k.detail }}</small>
              </th>
              <template v-if="row.error">
                <td colspan="2" class="error">Couldn't compute: {{ row.error }}</td>
              </template>
              <template v-else-if="row.loading">
                <td class="num muted">…</td>
                <td class="num muted">…</td>
              </template>
              <template v-else-if="row.rank !== undefined">
                <td class="num">
                  {{ row.rank }} <span class="muted">of {{ row.of }}</span>
                </td>
                <td class="num">{{ row.score }}</td>
              </template>
              <td v-else colspan="2" class="muted">Not ranked: {{ row.reason }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <UsMap
        v-if="map"
        :map="map"
        :highlight="state.code"
        :label="`${state.name} on a map of the United States`"
        class="locator"
      />
    </div>

    <h3 class="samples-heading">Metrics visualized</h3>
    <div class="samples">
      <RankingSample
        v-for="k in KEY_RANKINGS"
        :key="k.key"
        :ranking="k"
        :state="state"
        :results="results.get(k.key)"
        :error="errors.get(k.key)"
        :outlines="outlines"
        :full-outline="fullOutline"
        :units="units"
      />
    </div>

    <AllRankingsTable
      :state="state"
      :outlines="outlines"
      :full-outline="fullOutline"
      :units="units"
    />
  </article>
</template>

<style scoped>
.crumbs {
  font-size: 0.9em;
  color: var(--color-text-muted);
}
.top {
  display: grid;
  gap: 1.5rem;
  align-items: start;
}
@media (min-width: 640px) {
  .top {
    grid-template-columns: 1fr 14rem;
  }
}
h2 {
  margin: 0.25rem 0 0.75rem;
}
.locator {
  max-width: 14rem;
}
.key-table {
  border-collapse: collapse;
  width: 100%;
}
.key-table th,
.key-table td {
  padding: 0.35rem 0.5rem;
  border-bottom: 1px solid var(--color-border);
  text-align: left;
  vertical-align: top;
}
.key-table thead th {
  color: var(--color-text-muted);
  font-size: 0.85em;
  font-weight: normal;
}
.key-table tbody th {
  font-weight: normal;
}
.key-table small {
  display: block;
  color: var(--color-text-muted);
  font-size: 0.8em;
}
.key-table .num {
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
.samples-heading {
  margin: 2rem 0 0.75rem;
}
.samples {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr));
  gap: 1rem;
}
</style>
