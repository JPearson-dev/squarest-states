<script setup lang="ts">
/** The rankings: options in the sidebar, the ranked list, and a state's details in a dialog. */
import { computed, ref, shallowRef, watch, type Ref } from 'vue'
import type { MultiPolygon } from 'geojson'
import {
  carryParams,
  choiceValue,
  drawContext,
  drawState,
  getMetric,
  movesPole,
  areaKind,
  isGlobe,
  getProjection,
  STATES,
  type BoundaryId,
  type DrawOptions,
  type MetricResult,
  type ParamValues,
  type StateDrawing,
} from '@/lib'
import { useOutlines } from '@/composables/useOutlines'
import { useRanking } from '@/composables/useRanking'
import { hrefOf, replaceUrl, useRoute } from '@/composables/useRoute'
import { readState, writeState } from '@/ui/urlState'
import { useSessionValues, useStoredChoice, useStoredFlag } from '@/ui/storedFlag'
import { mapAreaSummary, mapValuesBanner, mapValuesOf } from '@/ui/areaNote'
import MapMark from '@/components/MapMark.vue'
import ControlsPanel from '@/components/ControlsPanel.vue'
import RankingList from '@/components/RankingList.vue'
import StateDetail from '@/components/StateDetail.vue'

// Picker state starts from the URL (metric and projection in the path), so rankings can be linked.
const route = useRoute().value
const initial = readState(
  new URLSearchParams(location.search),
  route.page === 'rankings' ? route : {},
)
const boundary = ref(initial.boundary)
const metricId = ref(initial.metricId)
const projection = ref(initial.projection)
/** Display preferences: stored per browser, not in the URL (see `storedFlag.ts`). */
const units = useStoredChoice('units', ['us', 'metric'] as const, 'us')
/** Whether the list shows every state rather than the top few. */
const showAll = useStoredFlag('showAll')
/** The state whose detail view is open; in the URL so it survives reloads and can be linked. */
const selectedCode = ref(initial.selected)

const metric = computed(() => getMetric(metricId.value))
const params = ref(initial.params)
const projectionInfo = computed(() => getProjection(projection.value))
const projectionParams = ref(initial.projectionParams)
/**
 * The last value chosen for every metric and projection option this session, including options
 * the current metric or projection doesn't have. A newly chosen metric or projection takes its
 * options from here (defaults for ones never set), so switching away and back keeps them. Values
 * from the URL count as chosen.
 */
const lastParams = useSessionValues('lastParams')
const lastProjectionParams = useSessionValues('lastProjectionParams')
const remember = (into: Ref<ParamValues>) => (values: ParamValues) =>
  (into.value = { ...into.value, ...values })
watch(params, remember(lastParams), { deep: true, immediate: true })
watch(projectionParams, remember(lastProjectionParams), { deep: true, immediate: true })
watch(metric, (m) => (params.value = carryParams(m.params, lastParams.value)))
watch(
  projectionInfo,
  (p) => (projectionParams.value = carryParams(p.params, lastProjectionParams.value)),
)

watch(
  [boundary, metricId, projection, params, projectionParams, selectedCode],
  () => {
    const q = writeState({
      boundary: boundary.value,
      metricId: metricId.value,
      projection: projection.value,
      params: params.value,
      projectionParams: projectionParams.value,
      selected: selectedCode.value,
    }).toString()
    replaceUrl(
      hrefOf(
        {
          page: 'rankings',
          metricId: metricId.value,
          projection: projection.value,
          boundary: boundary.value,
        },
        q,
      ),
    )
  },
  // Immediately too, so the site's root and partial paths move to the full path.
  { deep: true, immediate: true },
)

const { ranked, unranked, resultProjection, resultMetric, loading, error, fullOutline } =
  useRanking(boundary, metric, projection, projectionParams, params)
/**
 * Outlines for the boundaries the results came from, like the projection below: they lag the
 * picker while a new set computes, and only those outlines match the results' boxes.
 */
const {
  outlines: loadedOutlines,
  outlinesBoundary,
  error: outlineError,
} = useOutlines(() => resultProjection.value?.boundary ?? boundary.value)
const outlines = computed(() =>
  outlinesBoundary.value === resultProjection.value?.boundary
    ? loadedOutlines.value
    : new Map<string, MultiPolygon>(),
)

/** Announced politely while the ranking recomputes after a change, and when it's done. */
const rankingStatus = ref('')
watch(loading, (now) => {
  if (now && ranked.value.length) rankingStatus.value = 'Updating the ranking…'
  else if (!now && rankingStatus.value) rankingStatus.value = error.value ? '' : 'Ranking updated.'
})

/** Unranked states grouped by reason, since a reason often applies to every state. */
const unrankedGroups = computed(() => {
  const groups = new Map<string, string[]>()
  for (const r of unranked.value)
    groups.set(r.unavailable, [...(groups.get(r.unavailable) ?? []), r.state.name])
  return [...groups].map(([reason, names]) => ({
    reason,
    who: names.length === STATES.length ? 'All states' : names.join(', '),
  }))
})
/** Rows shown when the list is collapsed. All rows are rendered either way (see RankingList). */
const COLLAPSED_ROWS = 10

// Draw in the projection the results came from, not the picker's: they differ while a new
// projection is computing, and boxes only line up with outlines in their own projection.
function draw(
  r: MetricResult,
  options?: DrawOptions,
  outline = outlines.value.get(r.state.code),
): StateDrawing | undefined {
  const p = resultProjection.value
  return outline && p && drawState(outline, r, p.projection, p.projectionParams, options)
}
/**
 * List thumbnails are about 50 px across: points closer than this fraction of the drawing are
 * merged (about a quarter of a CSS pixel there), so they don't carry the full outline.
 */
const THUMBNAIL_RESOLUTION = 200
const drawings = computed(() => {
  const map = new Map<string, StateDrawing>()
  for (const r of ranked.value) {
    const d = draw(r, { detail: THUMBNAIL_RESOLUTION })
    if (d) map.set(r.state.code, d)
  }
  return map
})

const selected = computed(
  () =>
    selectedCode.value &&
    (ranked.value.find((r) => r.state.code === selectedCode.value) ??
      unranked.value.find((r) => r.state.code === selectedCode.value)),
)
/** Detail view settings: grid lines on unless turned off, angle labels off unless turned on. */
const showGraticule = useStoredFlag('graticule', true)
const showAngles = useStoredFlag('angles')
const showSideTypes = useStoredFlag('sideTypes')

/**
 * The selected state's full-resolution boundary. The simplified display outlines lose too much
 * of small states (Rhode Island, Delaware) drawn at modal size, so the modal swaps to this once
 * the worker sends it, thinned to screen resolution.
 */
const detailOutline = shallowRef<{ code: string; boundary: BoundaryId; geometry: MultiPolygon }>()
watch(
  [selectedCode, () => resultProjection.value?.boundary],
  ([code, b]) => {
    if (!code || !b || (detailOutline.value?.code === code && detailOutline.value.boundary === b))
      return
    fullOutline(code, b).then(
      (geometry) => {
        if (selectedCode.value === code && resultProjection.value?.boundary === b)
          detailOutline.value = { code, boundary: b, geometry }
      },
      () => {}, // keep the simplified outline
    )
  },
  { immediate: true },
)
/** Points closer than this fraction of the drawing are merged: about half a device pixel at 2× in the modal. */
const DETAIL_RESOLUTION = 1500
const selectedDrawing = computed(() => {
  const r = selected.value
  if (!r) return undefined
  const d = detailOutline.value
  const full =
    d?.code === r.state.code && d.boundary === resultProjection.value?.boundary
      ? d.geometry
      : undefined
  return full
    ? draw(
        r,
        {
          graticule: showGraticule.value,
          angles: showAngles.value,
          sides: showSideTypes.value,
          detail: DETAIL_RESOLUTION,
        },
        full,
      )
    : draw(r, {
        graticule: showGraticule.value,
        angles: showAngles.value,
        sides: showSideTypes.value,
      })
})
/** Whether the shown results' areas are map areas, not real ones. */
const mapAreas = computed(
  () =>
    !!resultProjection.value &&
    areaKind(resultProjection.value.projection, resultProjection.value.projectionParams) === 'map',
)
const banner = computed(() =>
  mapValuesBanner(resultProjectionInfo.value.id, resultProjectionInfo.value.name),
)
/** Whether any shown value is a map value, so the list explains the map icon. */
const anyMapValues = computed(() => ranked.value.some((r) => mapValues(r).size > 0))
const mapValues = (r: MetricResult) =>
  resultProjection.value
    ? mapValuesOf(r, resultProjection.value.projection, resultProjection.value.projectionParams)
    : new Set<never>()
/** Whether the shown boxes are lat/long boxes free to move their pole. */
const poleMoves = computed(
  () =>
    !!resultProjection.value &&
    !!resultMetric.value &&
    movesPole(
      resultMetric.value.metric,
      resultProjection.value.projection,
      resultMetric.value.params,
    ),
)
/** Whether the shown widest boxes may turn their rows (any angle). */
const widestTurned = computed(() => {
  const m = resultMetric.value
  const p = resultProjection.value
  const def = m?.metric.params.find((d) => d.key === 'orientation')
  if (!p || def?.kind !== 'choice') return false
  // The option counts as aligned where it doesn't apply (on the ellipsoid; see `canTurn`).
  return choiceValue(def, { projection: p.projection, values: m!.params }) === 'rotated'
})
/** The widest-box type of the shown results, if they use one (see `boxTypeParam`). */
const widestType = computed(() => {
  const m = resultMetric.value
  const p = resultProjection.value
  if (!m || !p) return undefined
  const def = m.metric.params.find((d) => d.key === 'boxType')
  if (def?.kind !== 'choice') return undefined
  const t = choiceValue(def, { projection: p.projection, values: m.params })
  return t === 'widest' || t === 'widest-both' ? t : undefined
})
/** Whether the shown values are measured on the globe (3D). */
const onGlobe = computed(() => {
  const p = resultProjection.value?.projection
  return p !== undefined && isGlobe(p)
})
const onEllipsoid = computed(() => resultProjection.value?.projection === 'ellipsoid')
/** Sidebar note for the picked projection; the range only once its results are in. */
const areaSummary = computed(() => {
  if (areaKind(projection.value, projectionParams.value) !== 'map') return undefined
  const current =
    resultProjection.value?.projection === projection.value &&
    JSON.stringify(resultProjection.value.projectionParams) ===
      JSON.stringify(projectionParams.value)
  return mapAreaSummary(current ? ranked.value : [], projection.value)
})
/** The selected state on a national map, in the projection its results came from. */
const contextDrawing = computed(() => {
  const r = selected.value
  const p = resultProjection.value
  if (!r || !p) return undefined
  return drawContext(outlines.value, r.state.code, r, p.projection, p.projectionParams)
})
const resultProjectionInfo = computed(() =>
  resultProjection.value ? getProjection(resultProjection.value.projection) : projectionInfo.value,
)
</script>

<template>
  <div class="layout">
    <aside>
      <ControlsPanel
        v-model:boundary="boundary"
        v-model:metric-id="metricId"
        v-model:projection="projection"
        v-model:params="params"
        v-model:projection-params="projectionParams"
        v-model:units="units"
        :metric="metric"
        :projection-info="projectionInfo"
        :area-summary="areaSummary"
      />
    </aside>
    <section :aria-busy="loading">
      <!-- For screen readers: the list fades while it updates, which they can't see. -->
      <p class="visually-hidden" role="status">{{ rankingStatus }}</p>
      <p v-if="outlineError" class="error">
        Couldn't load the state outlines, so they aren't drawn: {{ outlineError }}
      </p>
      <p v-if="error" class="error" role="alert">Couldn't compute rankings: {{ error }}</p>
      <p v-else-if="loading && !ranked.length && !unranked.length" class="notice">
        Loading boundary data…
      </p>
      <template v-else>
        <p v-if="ranked.length && anyMapValues" class="map-areas">
          <template v-if="mapAreas"
            >{{ banner.lead }} (<MapMark bare />){{ banner.rest }} A state's details give the
            matching lengths on the globe.</template
          >
          <template v-else
            >Values marked <MapMark bare /> are measured on the flat map; a state's details give the
            matching lengths on the globe.</template
          >
        </p>
        <p v-if="ranked.length && poleMoves" class="map-areas">
          With latitude and longitude lines at any angle, the lines can be drawn around any pole,
          not just the North Pole. The pole may end up just outside a state, curving its box into a
          fan, so some boxes look surprising.
        </p>
        <p v-if="ranked.length && widestType && onGlobe && !widestTurned" class="map-areas">
          Widths are measured on the globe along a single parallel, the one where each state's
          outermost land is farthest apart, and heights
          {{
            widestType === 'widest'
              ? 'are its full north–south extent along a meridian'
              : 'along the single meridian where it runs longest'
          }}.
        </p>
        <p v-else-if="ranked.length && widestType && onGlobe" class="map-areas">
          Rows follow the parallels of a pole moved 90° from each state's centroid, so they run
          nearly straight across it, turned to whichever direction gives the smallest
          {{ widestType === 'widest' ? 'band' : 'width × height' }}. Keeps the real pole if it does
          better. Widths are measured on the globe along the row where each state's outermost land
          is farthest apart, and heights
          {{
            widestType === 'widest'
              ? 'are its full extent across the rows'
              : 'along the single meridian of that pole where it runs longest'
          }}.
        </p>
        <p v-else-if="ranked.length && widestType" class="map-areas">
          On a flat map, this compares a state's
          {{ widestType === 'widest' ? 'full height' : 'longest column' }} with its widest row
          across the map. No flat projection keeps lengths true along every row, so treat it as a
          visual comparison; the 3D views measure it along real parallels and meridians.
        </p>
        <RankingList
          v-if="ranked.length"
          v-model:expanded="showAll"
          :results="ranked"
          :metric="resultMetric?.metric ?? metric"
          :collapsed-rows="COLLAPSED_ROWS"
          :drawings="drawings"
          :units="units"
          :map-values="mapValues"
          :class="{ stale: loading }"
          @select="selectedCode = $event"
        />
        <p v-if="ranked.length && onEllipsoid" class="globe-note">
          Measured on the WGS 84 ellipsoid, the standard for areas and distances like these.
          Latitude and longitude boxes and widest rows are found on it directly. Great-circle boxes
          and the diagonal test's lines are placed on the sphere, then measured on the ellipsoid
          between the same corners and ends.
        </p>
        <p v-else-if="ranked.length && onGlobe" class="globe-note">
          Globe measurements here treat the Earth as a sphere with its mean radius (6,371 km).
          Ellipsoid (3D) uses the standard WGS 84 ellipsoid, slightly flattened at the poles; on it,
          areas are about 0.3% smaller (Hawaii) to 0.6% larger (Alaska) and lengths within 0.5%.
          Fill changes much less, since a state and its box scale together, and width-to-height
          ratios by at most 0.6%.
        </p>
        <details v-if="unranked.length" class="unranked" :open="!ranked.length">
          <summary>Not ranked ({{ unranked.length }})</summary>
          <ul>
            <li v-for="g in unrankedGroups" :key="g.reason">{{ g.who }}: {{ g.reason }}</li>
          </ul>
        </details>
      </template>
    </section>
  </div>

  <StateDetail
    :boundary="resultProjection?.boundary"
    :result="selected || undefined"
    :drawing="selectedDrawing"
    :context="contextDrawing"
    :metric="resultMetric?.metric ?? metric"
    :projection-info="resultProjectionInfo"
    :projection-params="resultProjection?.projectionParams ?? projectionParams"
    v-model:graticule="showGraticule"
    v-model:angles="showAngles"
    v-model:side-types="showSideTypes"
    v-model:units="units"
    @close="selectedCode = undefined"
  />
</template>

<style scoped>
.layout {
  display: grid;
  gap: 2rem;
}
@media (min-width: 768px) {
  .layout {
    grid-template-columns: 18rem 1fr;
  }
}
.error {
  margin-top: 0;
  color: var(--color-error);
}
.stale {
  opacity: 0.6;
}
.unranked {
  margin-top: 1rem;
  font-size: 0.9em;
  color: var(--color-text-muted);
}
.map-areas {
  margin: 0 0 0.5rem;
  font-size: 0.9em;
  font-style: italic;
  color: var(--color-text-muted);
}
.globe-note {
  margin: 0.75rem 0 0;
  font-size: 0.9em;
  color: var(--color-text-muted);
}
.notice {
  margin-top: 0;
  font-size: 0.9em;
  color: var(--color-text-muted);
}
</style>
