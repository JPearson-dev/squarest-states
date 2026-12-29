<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useId, watch } from 'vue'
import type {
  BoundaryId,
  ContextDrawing,
  Metric,
  MetricResult,
  ParamValues,
  Projection,
  StateDrawing,
} from '@/lib'
import type { Units } from '@/ui/format'
import { followLink, hrefOf } from '@/composables/useRoute'
import StateView from './StateView.vue'
import UnitsToggle from './UnitsToggle.vue'

const props = defineProps<{
  /** The boundaries the result was measured with: land territory if not given. */
  boundary?: BoundaryId
  result?: MetricResult & { rank?: number }
  drawing?: StateDrawing
  /** The state on a national map, beside its quantities. */
  context?: ContextDrawing
  metric: Metric
  projectionInfo: Projection
  projectionParams: ParamValues
}>()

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

/** Display settings, kept by the parent so they persist across states. */
const graticule = defineModel<boolean>('graticule', { default: true })
const angles = defineModel<boolean>('angles', { default: false })
const sideTypes = defineModel<boolean>('sideTypes', { default: false })
const units = defineModel<Units>('units', { required: true })

const labelsMoot = computed(() => props.result && boxLabelsMoot(props.result))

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
      <StateView
        :boundary="boundary"
        :result="result"
        :drawing="drawing"
        :context="context"
        :metric="metric"
        :projection-info="projectionInfo"
        :projection-params="projectionParams"
        :units="units"
      />
      <p class="state-page">
        <a :href="hrefOf({ page: 'state', state: result.state })" @click="followLink"
          >Explore rankings for {{ result.state.name }} →</a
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
.settings label.moot {
  color: var(--color-text-muted);
}
.settings label.moot input {
  opacity: 0.6;
}
h2 {
  margin: 0;
}
.state-page {
  margin: 1rem 0 0;
  font-size: 0.9em;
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
</style>
