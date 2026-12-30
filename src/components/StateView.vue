<script setup lang="ts">
/**
 * What the detail view shows about a result: its score, drawing, quantities, national map and
 * notes on how it was measured. Without the dialog around it (`StateDetail`), so a page of its
 * own or a comparison could show it too.
 */
import { computed } from 'vue'
import {
  areaKind,
  globeLengths,
  isGlobe,
  measurementNote,
  optionLabel,
  paramLabel,
  type ContextDrawing,
  type Metric,
  type BoundaryId,
  type MetricResult,
  type ParamValues,
  type Projection,
  type StateDrawing,
} from '@/lib'
import { areaNote, mapValuesOf } from '@/ui/areaNote'
import { bandLineTips, boxNote } from '@/ui/boxNote'
import { detailRows, formatScore, type Units } from '@/ui/format'
import { sideLegend } from '@/ui/sideLegend'
import ContextMap from './ContextMap.vue'
import HoverTip from './HoverTip.vue'
import MapMark from './MapMark.vue'
import StateOutline from './StateOutline.vue'

const props = defineProps<{
  /** The boundaries the result was measured with: land territory if not given. */
  boundary?: BoundaryId
  result: MetricResult
  drawing?: StateDrawing
  /** The state on a national map, beside its quantities. */
  context?: ContextDrawing
  metric: Metric
  projectionInfo: Projection
  projectionParams: ParamValues
  units: Units
}>()

/** "Name projection (option: value, …)" for the options the projection has. */
function projectionLabel(p: Projection, values: ParamValues): string {
  const opts = p.params.map((def) => {
    const ctx = { projection: p.id, values }
    const v = values[def.key] ?? def.default
    const option = def.kind === 'choice' ? def.options.find((o) => o.value === v) : undefined
    const shown = option ? optionLabel(option, ctx) : v ? 'yes' : 'no'
    return `${paramLabel(def, ctx).toLowerCase()}: ${shown}`
  })
  return `${p.name} projection` + (opts.length ? ` (${opts.join(', ')})` : '')
}
/** What's drawn over the outline, for the note on where drawings come from. */
function drawnOver(r: MetricResult): 'box' | 'lines' | undefined {
  if (!r.box) return undefined
  return r.box.kind === 'lines' || (r.box.kind === 'band' && !r.box.ring) ? 'lines' : 'box'
}

/*
 * Computed once per change rather than on every render: the globe lengths invert and measure
 * hundreds of points, and the dialog's settings menu re-renders around this view.
 */
const globe = computed(() => ({
  lengths: globeLengths(props.result, props.projectionInfo.id, props.projectionParams),
  perimeter: props.result.groundPerimeter,
}))
const area = computed(() => ({
  kind: areaKind(props.projectionInfo.id, props.projectionParams),
  ground: props.result.groundArea,
  official: props.result.officialArea,
}))
const mapValues = computed(() =>
  mapValuesOf(props.result, props.projectionInfo.id, props.projectionParams),
)
const rows = computed(() =>
  detailRows(
    props.result.details,
    props.units,
    area.value,
    mapValues.value,
    globe.value,
    props.result.ranked,
  ),
)
const lineTips = computed(() => bandLineTips(props.result, props.units, globe.value.lengths))
const legend = computed(() => (props.drawing?.sides ? sideLegend(props.drawing.sides) : []))
const note = computed(() =>
  boxNote(props.result, props.projectionInfo.id, props.projectionParams, props.units),
)
const areaText = computed(() => areaNote(props.result, area.value.kind, props.boundary))
const drawn = computed(() => drawnOver(props.result))
const measuredIn = computed(() => projectionLabel(props.projectionInfo, props.projectionParams))
</script>

<template>
  <div class="state-view">
    <p class="score">
      {{ metric.name }}:
      <strong>{{
        result.score === null ? 'not ranked' : formatScore(result.score, metric, 'detail')
      }}</strong>
      <template v-if="result.unavailable"> — {{ result.unavailable }}</template>
    </p>
    <div class="figure">
      <StateOutline
        v-if="drawing"
        :drawing="drawing"
        :label="`Outline of ${result.state.name}`"
        :units="units"
        :line-tips="lineTips"
      />
    </div>
    <p v-if="drawing?.sides" class="legend">
      <template v-for="(part, i) in legend" :key="i"
        ><HoverTip v-if="part.title" :tip="part.title" :prose="part.prose">{{ part.text }}</HoverTip
        ><template v-else>{{ part.text }}</template></template
      >
    </p>
    <div class="facts">
      <dl>
        <template v-for="row in rows" :key="row.label">
          <dt>
            {{ row.label }}<MapMark v-if="row.map" /><span v-if="row.ranked" class="ranked">
              · ranked</span
            >
          </dt>
          <dd>
            <HoverTip :tip="row.exact">{{ row.value }}</HoverTip>
          </dd>
        </template>
      </dl>
      <div v-if="context" class="context">
        <ContextMap :drawing="context" :label="`${result.state.name} on a map of the US`" />
      </div>
    </div>
    <p class="note">
      Measured in the {{ measuredIn }}.
      {{ measurementNote(projectionInfo.id, projectionParams) }}
      <template v-for="(part, i) in note" :key="i"
        ><HoverTip v-if="part.title" :tip="part.title" :prose="part.prose">{{ part.text }}</HoverTip
        ><template v-else>{{ part.text }}</template></template
      >
      {{ areaText }}
      <template v-if="drawing?.angles"
        >Corner labels give the box's angles on the globe<template
          v-if="result.box?.kind === 'planar'"
          >; on this map they're all 90°</template
        >; hover one for more digits.<template v-if="drawing.angles.labels.some((l) => l.merged)">
          The box reaches the pole its lines are drawn around, so two of its 90° corners are one
          point there; that corner's label gives the angle between the two meridians leaving the
          pole (the box's longitude span).</template
        >
      </template>
      <template v-if="mapValues.size"
        >Values marked <MapMark bare /> are measured on this flat map; their tooltips give the
        matching lengths on the globe.
      </template>
      <template v-if="drawn">The outline and {{ drawn }} both come from</template
      ><template v-else>The outline comes from</template> the 1:500k data<template
        v-if="boundary === 'water' || boundary === 'lakes'"
      >
        with TIGER/Line water boundaries</template
      ><template v-if="boundary === 'mainland'">, mainland only</template
      ><template v-if="isGlobe(projectionInfo.id)"
        >; 3D has no flat map, so {{ drawn ? "they're" : "it's" }} drawn in the local
        projection</template
      >.<template v-if="drawing?.markers.length">
        Dotted gray circles mark remote islands hard to see at this scale.</template
      >
    </p>
  </div>
</template>

<style scoped>
.ranked {
  color: var(--color-text-muted);
  font-size: 0.9em;
}
.score {
  margin: 0.25rem 0 0.75rem;
}
.figure {
  height: min(22rem, 60vh);
}
/* The quantities and the national map side by side, the quantities centered beside it; they
   stack when there isn't room for both (phones). */
.facts {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 1rem;
  margin: 1rem 0;
}
dl {
  flex: 1 1 18rem;
  display: grid;
  grid-template-columns: auto 1fr;
  gap: 0.25rem 1rem;
  margin: 0;
  font-variant-numeric: tabular-nums;
}
.context {
  flex: 1 1 12rem;
  height: 10rem;
}
dt {
  color: var(--color-text-muted);
}
dd {
  margin: 0;
  /* A value never splits from its unit; a long label wraps instead. */
  white-space: nowrap;
}
.legend {
  margin: 0.5rem 0 0;
  font-size: 0.85em;
  color: var(--color-text-muted);
}
.note {
  margin: 0;
  font-size: 0.85em;
  color: var(--color-text-muted);
}
</style>
