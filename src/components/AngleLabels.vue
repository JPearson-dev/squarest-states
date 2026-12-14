<script setup lang="ts">
/**
 * A box's corner angle labels, inside `StateOutline`'s svg. Kept apart from the outline so their
 * animation frames re-render only the labels, not the state's (often very large) path.
 */
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import type { AngleLabels } from '@/lib'

const props = defineProps<{
  angles: AngleLabels
  /** Thumbnails: not focusable or named for screen readers (the drawing is decorative there). */
  compact?: boolean
}>()
const angleClipId = `angle-${useId()}`

/**
 * Hovering an angle label pulls its number out of the degree sign: the whole number slides left
 * relative to the sign, its new digits coming out from behind it, while the label stays centered
 * (the shown last digit may change at once, when the rounded value differs). "On the globe" fades
 * in underneath over the same time; leaving runs it back. Each label animates on its own, so one
 * can open while another closes.
 *
 * Hovering uses invisible hit areas above the labels: each label's resting box, and, for the
 * hovered label only, its fully expanded box (number and note) underneath them. So a label keeps
 * the pointer while its text grows away from it, but pointing at another label's resting place
 * always switches to that label. Resting boxes don't overlap, so two labels can't trade the
 * pointer back and forth.
 */
const ANIM_MS = 300
const hovered = ref<number>()
const progress = ref<number[]>([])
interface LabelWidths {
  text: number
  prefix: number
  extra: number
  degree: number
  note: number
}
const widths = ref<LabelWidths[]>([])
const measurer = ref<SVGTextElement>()
const noteText = (merged: boolean) =>
  merged ? 'on the globe: two 90° corners at the pole' : 'on the globe'
const NOTE_SCALE = 0.7
let raf = 0
const width = (text: string) => {
  const el = measurer.value
  if (!el) return 0
  el.textContent = text
  return el.getComputedTextLength()
}
const parts = (i: number) => {
  const l = props.angles.labels[i]!
  const keep = l.text.length - 1 // the shown digits, without the degree sign
  return { prefix: l.precise.slice(0, keep), digits: l.precise.slice(0, -1) }
}
watch(
  [() => props.angles, measurer],
  ([angles]) => {
    hovered.value = undefined
    progress.value = angles.labels.map(() => 0)
    if (!measurer.value) return (widths.value = [])
    widths.value = angles.labels.map((l, i) => {
      const { prefix, digits } = parts(i)
      const short = width(prefix)
      return {
        text: width(l.text),
        prefix: short,
        extra: width(digits) - short,
        degree: width('°'),
        note: width(noteText(l.merged)) * NOTE_SCALE,
      }
    })
  },
  { flush: 'post', immediate: true },
)
/** Moves every label toward open (hovered) or closed, until all have arrived. */
let last = 0
function step(now: number) {
  // A frame's timestamp is when the frame started, which can be before `last` on the first one.
  const d = Math.max(0, now - last) / ANIM_MS
  last = now
  let moving = false
  progress.value = progress.value.map((p, i) => {
    const target = hovered.value === i ? 1 : 0
    const next = target > p ? Math.min(target, p + d) : Math.max(target, p - d)
    if (next !== target) moving = true
    return next
  })
  raf = moving ? requestAnimationFrame(step) : 0
}
/** With reduced motion asked for, labels open and close at once instead of sliding. */
const reducedMotion =
  typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : undefined
watch(hovered, () => {
  if (reducedMotion?.matches) {
    cancelAnimationFrame(raf)
    raf = 0
    progress.value = progress.value.map((_, i) => (hovered.value === i ? 1 : 0))
    return
  }
  if (raf) return
  last = performance.now()
  raf = requestAnimationFrame(step)
})
/**
 * Paint order (SVG has no z-index): labels at rest, then closing ones, then the hovered one, so an
 * open label and its note draw over neighbors. Safe to reorder because the text never takes the
 * pointer; the hit areas stay in a fixed order.
 */
const paintOrder = computed(() => {
  const rank = (i: number) => (hovered.value === i ? 2 : progress.value[i] ? 1 : 0)
  const labels = props.angles.labels
  return labels.map((a, i) => ({ a, i })).sort((x, y) => rank(x.i) - rank(y.i))
})
/** How visible a label is: neighbors under an opening label fade out as it opens. */
const overlaps = (p: Box, q: Box) =>
  p.x < q.x + q.width && q.x < p.x + p.width && p.y < q.y + q.height && q.y < p.y + p.height
function visibility(i: number) {
  if (!widths.value.length) return 1
  let covered = 0
  progress.value.forEach((p, j) => {
    if (j !== i && p > covered && overlaps(expandedBox(j), restingBox(i))) covered = p
  })
  return 1 - covered
}
/** Eased progress, for positions. */
const eased = (i: number) => {
  const p = progress.value[i] ?? 0
  return p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2
}
/** Where an expanding label's pieces go, keeping it centered. */
function layout(i: number) {
  const l = props.angles.labels[i]!
  const w = widths.value[i]!
  // The visible part of the number grows by the new digits' width; the number's left end moves
  // left by half of that and the sign right by half, so the digits move left relative to the sign.
  const visible = w.prefix + eased(i) * w.extra
  const start = l.x - (visible + w.degree) / 2
  return { start, degreeAt: start + visible }
}
interface Box {
  x: number
  y: number
  width: number
  height: number
}
/** Hit areas: a label at rest, and fully expanded with its note. */
function restingBox(i: number): Box {
  const l = props.angles.labels[i]!
  const fs = props.angles.fontSize
  const w = widths.value[i]!.text + fs * 0.3
  return { x: l.x - w / 2, y: l.y - fs * 0.65, width: w, height: fs * 1.3 }
}
function expandedBox(i: number): Box {
  const l = props.angles.labels[i]!
  const fs = props.angles.fontSize
  const v = widths.value[i]!
  const w = Math.max(v.prefix + v.extra + v.degree, v.note) + fs * 0.3
  return { x: l.x - w / 2, y: l.y - fs * 0.65, width: w, height: fs * 2.2 }
}

/*
 * Touch has no hover: a tap opens a label and a second tap closes it (`StateOutline` closes it on
 * a tap elsewhere), and hover handlers ignore touch pointers, whose enter and leave come with
 * every tap.
 */
let touch = false
const noteTouch = (e: PointerEvent) => (touch = e.pointerType === 'touch')
const mouse = (e: PointerEvent) => e.pointerType !== 'touch'
function tapLabel(i: number) {
  if (touch) hovered.value = hovered.value === i ? undefined : i
}
/** Focus from the keyboard opens a label; a tap's click does that instead (see `StateOutline`). */
const keyboard = (e: FocusEvent) => (e.currentTarget as Element).matches(':focus-visible')
/** A label's text for screen readers: the value with all its digits. */
const angleLabel = (i: number) => {
  const l = props.angles.labels[i]!
  return `Corner angle ${l.precise} ${noteText(l.merged)}`
}
onBeforeUnmount(() => cancelAnimationFrame(raf))
defineExpose({ close: () => (hovered.value = undefined) })
</script>

<template>
  <g class="angles" :font-size="angles.fontSize">
    <text ref="measurer" class="measure" aria-hidden="true" />
    <!-- Shown text; screen readers get each label from its hit area below. -->
    <g v-for="{ a, i } in paintOrder" :key="i" :opacity="visibility(i)" aria-hidden="true">
      <text
        v-if="!progress[i] || !widths[i]"
        :x="a.x"
        :y="a.y"
        text-anchor="middle"
        dominant-baseline="central"
        :stroke-width="angles.fontSize * 0.25"
      >
        {{ a.text }}
      </text>
      <template v-else>
        <!-- The number, hidden past the degree sign's left edge until it slides out. -->
        <clipPath :id="`${angleClipId}-${i}`">
          <rect
            :x="layout(i).start - angles.fontSize"
            :y="a.y - angles.fontSize"
            :width="layout(i).degreeAt - layout(i).start + angles.fontSize"
            :height="angles.fontSize * 2"
          />
        </clipPath>
        <text
          :x="layout(i).start"
          :y="a.y"
          dominant-baseline="central"
          :stroke-width="angles.fontSize * 0.25"
          :clip-path="`url(#${angleClipId}-${i})`"
        >
          {{ parts(i).digits }}
        </text>
        <text
          :x="layout(i).degreeAt"
          :y="a.y"
          dominant-baseline="central"
          :stroke-width="angles.fontSize * 0.25"
        >
          °
        </text>
      </template>
      <text
        v-if="progress[i]"
        class="note"
        :x="a.x"
        :y="a.y + angles.fontSize * 1.05"
        text-anchor="middle"
        dominant-baseline="central"
        :font-size="angles.fontSize * NOTE_SCALE"
        :stroke-width="angles.fontSize * 0.2"
        :opacity="progress[i]"
      >
        {{ noteText(a.merged) }}
      </text>
    </g>
    <g v-if="widths.length" class="hits" @pointerleave="mouse($event) && (hovered = undefined)">
      <rect v-if="hovered !== undefined" v-bind="expandedBox(hovered)" />
      <rect
        v-for="(_, i) in angles.labels"
        :key="i"
        v-bind="restingBox(i)"
        :tabindex="compact ? undefined : 0"
        :role="compact ? undefined : 'img'"
        :aria-label="compact ? undefined : angleLabel(i)"
        @pointerdown="noteTouch"
        @pointerover="mouse($event) && (hovered = i)"
        @click="tapLabel(i)"
        @focus="keyboard($event) && (hovered = i)"
        @blur="hovered = undefined"
      />
    </g>
  </g>
</template>

<style scoped>
/* The labels themselves don't take the pointer; invisible boxes above them do (see the script).
   In the box's color, haloed so they read over the state and grid lines. */
.angles text {
  pointer-events: none;
  fill: var(--color-accent);
  stroke: var(--color-bg);
  paint-order: stroke;
  font-family: inherit;
  font-variant-numeric: tabular-nums;
}
.hits rect {
  fill: transparent;
  cursor: default;
}
/* An opening label shows which one has focus. */
.hits rect:focus {
  outline: none;
}
.measure {
  visibility: hidden;
}
</style>
