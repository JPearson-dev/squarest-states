<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import {
  areaKind,
  globeLengths,
  measurementNote,
  type Metric,
  type MetricResult,
  type ParamValues,
  type Projection,
  type ContextDrawing,
  type StateDrawing,
  optionLabel,
  paramLabel,
} from '@/lib'
import { areaNote, mapValuesOf } from '@/ui/areaNote'
import { bandLineTips, boxNote } from '@/ui/boxNote'
import { sideLegend } from '@/ui/sideLegend'
import { detailRows, type Units } from '@/ui/format'
import ContextMap from './ContextMap.vue'
import HoverTip from './HoverTip.vue'
import MapMark from './MapMark.vue'
import StateOutline from './StateOutline.vue'
import UnitsToggle from './UnitsToggle.vue'

const props = defineProps<{
  result?: MetricResult & { rank?: number }
  drawing?: StateDrawing
  /** The state on a national map, beside its quantities. */
  context?: ContextDrawing
  metric: Metric
  projectionInfo: Projection
  projectionParams: ParamValues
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
const emit = defineEmits<{ close: [] }>()

/**
 * Why corner and side labels don't apply to this result, if they don't: it has no box, or its box
 * is a widest box's band, which has no corners or straight sides.
 */
function boxLabelsMoot(r: MetricResult): string | undefined {
  if (!r.box || r.box.kind === 'lines' || (r.box.kind === 'band' && r.box.type === 'widest-both'))
    return 'no box'
  if (r.box.kind === 'band') return 'none on this box'
  return undefined
}

/** What's drawn over the outline, for the note on where drawings come from. */
function drawnOver(r: MetricResult): 'box' | 'lines' | undefined {
  if (!r.box) return undefined
  return r.box.kind === 'lines' || (r.box.kind === 'band' && !r.box.ring) ? 'lines' : 'box'
}

/** Display settings, kept by the parent so they persist across states. */
const graticule = defineModel<boolean>('graticule', { default: true })
const angles = defineModel<boolean>('angles', { default: false })
const sideTypes = defineModel<boolean>('sideTypes', { default: false })
const units = defineModel<Units>('units', { required: true })

/*
 * What the view shows for the result, computed once per change rather than on every render (the
 * globe lengths invert and measure hundreds of points; opening the settings menu re-renders).
 */
const globe = computed(() => {
  const r = props.result
  if (!r) return undefined
  return {
    lengths: globeLengths(r, props.projectionInfo.id, props.projectionParams),
    perimeter: r.groundPerimeter,
  }
})
const area = computed(() => {
  const r = props.result
  if (!r) return undefined
  return {
    kind: areaKind(props.projectionInfo.id, props.projectionParams),
    ground: r.groundArea,
    official: r.officialArea,
  }
})
const mapValues = computed(() =>
  props.result
    ? mapValuesOf(props.result, props.projectionInfo.id, props.projectionParams)
    : new Set<never>(),
)
const rows = computed(() =>
  props.result
    ? detailRows(
        props.result.details,
        units.value,
        area.value,
        mapValues.value,
        globe.value,
        props.result.ranked,
      )
    : [],
)
const lineTips = computed(() =>
  props.result ? bandLineTips(props.result, units.value, globe.value?.lengths) : [],
)
const legend = computed(() => (props.drawing?.sides ? sideLegend(props.drawing.sides) : []))
const note = computed(() =>
  props.result
    ? boxNote(props.result, props.projectionInfo.id, props.projectionParams, units.value)
    : [],
)
const areaText = computed(() =>
  props.result && area.value ? areaNote(props.result, area.value.kind) : '',
)
const labelsMoot = computed(() => props.result && boxLabelsMoot(props.result))
const drawn = computed(() => props.result && drawnOver(props.result))
const measuredIn = computed(() => projectionLabel(props.projectionInfo, props.projectionParams))

/**
 * The settings menu: a small panel in the dialog rather than a second dialog. Closes on Escape
 * (before the dialog does), on a click outside it, when focus moves elsewhere, and when the dialog
 * closes.
 */
const titleId = useId()
const settingsId = useId()
const settingsOpen = ref(false)
const settingsButton = ref<HTMLButtonElement>()
const settingsPanel = ref<HTMLElement>()
function closeSettings(focusButton = false) {
  settingsOpen.value = false
  if (focusButton) settingsButton.value?.focus()
}
function onPointerDown(e: PointerEvent) {
  const t = e.target as Node
  if (!settingsPanel.value?.contains(t) && !settingsButton.value?.contains(t)) closeSettings()
}
function onFocusOut(e: FocusEvent) {
  const to = e.relatedTarget as Node | null
  // No new target: focus left the page or went to nothing focusable; a click outside handles that.
  if (to && !settingsPanel.value?.contains(to) && !settingsButton.value?.contains(to))
    closeSettings()
}
watch(settingsOpen, async (open) => {
  if (open) {
    document.addEventListener('pointerdown', onPointerDown, true)
    await nextTick()
    settingsPanel.value?.querySelector<HTMLElement>('input')?.focus()
  } else document.removeEventListener('pointerdown', onPointerDown, true)
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', onPointerDown, true))
watch(
  () => props.result,
  (r) => !r && closeSettings(),
)
/** Enter toggles the menu's checkboxes as well as Space (the browser only handles Space). */
function onEnter(e: KeyboardEvent) {
  const t = e.target
  if (t instanceof HTMLInputElement && t.type === 'checkbox') {
    e.preventDefault()
    t.click()
  }
}
/** Escape closes the menu first, then the dialog. */
function onCancel(e: Event) {
  if (!settingsOpen.value) return
  e.preventDefault()
  closeSettings(true)
}

const dialog = ref<HTMLDialogElement>()
// Also watches the element, so a selection restored from the URL opens once the dialog mounts.
watch(
  [() => props.result, dialog],
  ([r, el]) => {
    if (!el) return
    // jsdom (tests) doesn't implement showModal.
    if (r && !el.open) el.showModal?.()
    else if (!r && el.open) el.close?.()
  },
  { flush: 'post' },
)

/**
 * Close when clicking the backdrop (the dialog element itself, outside its content): only when
 * the press started there too, so selecting text and letting go past the content doesn't close it.
 */
let pressedBackdrop = false
function onDialogPointerDown(e: PointerEvent) {
  pressedBackdrop = e.target === dialog.value
}
function onClick(e: MouseEvent) {
  if (pressedBackdrop && e.target === dialog.value) emit('close')
  pressedBackdrop = false
}
/**
 * The dialog closed natively (Escape, or the watch above). After a close we asked for, the result
 * is already gone, so this doesn't ask again.
 */
function onClose() {
  if (props.result) emit('close')
}
</script>

<template>
  <dialog
    ref="dialog"
    class="detail"
    :aria-labelledby="titleId"
    @close="onClose"
    @cancel="onCancel"
    @pointerdown="onDialogPointerDown"
    @click="onClick"
  >
    <div v-if="result" class="content">
      <header>
        <h2 :id="titleId">
          <span v-if="result.rank" class="rank">{{ result.rank }}.</span> {{ result.state.name }}
        </h2>
        <div class="actions">
          <button
            ref="settingsButton"
            type="button"
            class="icon"
            :class="{ on: settingsOpen }"
            aria-label="Display settings"
            :aria-controls="settingsId"
            :aria-expanded="settingsOpen"
            @click="settingsOpen = !settingsOpen"
          >
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d="M2.5 4.5h1.9M7.6 4.5h5.9M2.5 11.5h5.9M11.6 11.5h1.9" />
              <circle cx="6" cy="4.5" r="1.6" />
              <circle cx="10" cy="11.5" r="1.6" />
            </svg>
          </button>
          <!-- Between the two buttons, so it's next in tab order after the button that opens it. -->
          <div
            v-if="settingsOpen"
            :id="settingsId"
            ref="settingsPanel"
            class="settings"
            role="group"
            aria-label="Display settings"
            @keydown.enter="onEnter"
            @focusout="onFocusOut"
          >
            <label> <input v-model="graticule" type="checkbox" /> Draw lat/long lines </label>
            <!-- Faded rather than disabled where they don't apply, so they can still be set for
                 the boxes they do apply to. -->
            <label :class="{ moot: labelsMoot }">
              <input v-model="angles" type="checkbox" /> Label corner angles<template
                v-if="labelsMoot"
              >
                ({{ labelsMoot }})</template
              >
            </label>
            <label :class="{ moot: labelsMoot }">
              <input v-model="sideTypes" type="checkbox" /> Label side types<template
                v-if="labelsMoot"
              >
                ({{ labelsMoot }})</template
              >
            </label>
            <UnitsToggle v-model="units" />
          </div>
          <button type="button" class="icon" aria-label="Close" @click="emit('close')">
            <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
              <path d="M3 3l10 10M13 3L3 13" />
            </svg>
          </button>
        </div>
      </header>
      <p class="score">
        {{ metric.name }}:
        <strong>{{ result.score === null ? 'not ranked' : result.score.toFixed(4) }}</strong>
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
          ><HoverTip v-if="part.title" :tip="part.title" :prose="part.prose">{{
            part.text
          }}</HoverTip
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
          ><HoverTip v-if="part.title" :tip="part.title" :prose="part.prose">{{
            part.text
          }}</HoverTip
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
          v-if="projectionInfo.id === 'geodesic'"
          >; 3D has no flat map, so {{ drawn ? "they're" : "it's" }} drawn in the local
          projection</template
        >.<template v-if="drawing?.markers.length">
          Dotted gray circles mark remote islands hard to see at this scale.</template
        >
      </p>
    </div>
  </dialog>
</template>

<style scoped>
.detail {
  width: min(42rem, calc(100vw - 2rem));
  padding: 0;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-bg);
  color: var(--color-text);
}
.detail::backdrop {
  background: rgb(0 0 0 / 0.4);
}
.content {
  padding: 1rem 1.25rem;
}
header {
  position: relative;
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.actions {
  display: flex;
  gap: 0.25rem;
}
/* Below the buttons, over the drawing, like a dropdown menu. */
.settings {
  position: absolute;
  top: calc(100% + 0.25rem);
  right: 0;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 0.75rem;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-bg);
  box-shadow: 0 4px 16px rgb(0 0 0 / 0.15);
  font-size: 0.9em;
  white-space: nowrap;
}
.settings label {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}
.ranked {
  color: var(--color-text-muted);
  font-size: 0.9em;
}
.settings label.moot {
  color: var(--color-text-muted);
}
.settings label.moot input {
  opacity: 0.6;
}
h2 {
  margin: 0;
}
.rank {
  color: var(--color-text-muted);
}
.icon {
  /* An SVG cross in a fixed square, so the focus ring is square and centered on it (a text ×
     sits low in its line box, which made the ring bulge above it). */
  display: grid;
  place-items: center;
  width: 2rem;
  height: 2rem;
  padding: 0;
  border: 0;
  border-radius: 4px;
  background: none;
  color: inherit;
  cursor: pointer;
}
.icon:hover,
.icon.on {
  background: var(--color-control-hover);
}
.icon svg {
  fill: none;
  stroke: currentColor;
  stroke-width: 1.75;
  stroke-linecap: round;
}
.icon circle {
  stroke-width: 1.5;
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
