<script setup lang="ts">
import { computed, onBeforeUnmount, ref, useId, watch } from 'vue'
import type { BoxLine, GapGeodesic, StateDrawing } from '@/lib'
import { formatArea, type Units } from '@/ui/format'

/**
 * The border is drawn inset (a stroke clipped to the state's own shape, so only its inner half
 * shows and it doesn't enlarge small parts) in a blue close to the fill. A dark border makes
 * jagged coasts and small islands as heavy as the main border, so dense detail reads as emphasis.
 */
const props = defineProps<{
  drawing: StateDrawing
  /** What the drawing shows, for screen readers; without one it's decorative (hidden from them). */
  label?: string
  compact?: boolean
  /** Units for the gap tip beside geodesics (detail view). */
  units?: Units
  /** Hover tips for `drawing.boxLines`, in order (detail view). */
  lineTips?: string[]
}>()
defineOptions({ inheritAttrs: false })
const id = useId()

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
  const l = props.drawing.angles!.labels[i]!
  const keep = l.text.length - 1 // the shown digits, without the degree sign
  return { prefix: l.precise.slice(0, keep), digits: l.precise.slice(0, -1) }
}
watch(
  [() => props.drawing.angles, measurer],
  ([angles]) => {
    hovered.value = undefined
    progress.value = angles?.labels.map(() => 0) ?? []
    if (!angles || !measurer.value) return (widths.value = [])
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
  const labels = props.drawing.angles?.labels ?? []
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
  const l = props.drawing.angles!.labels[i]!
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
  const l = props.drawing.angles!.labels[i]!
  const fs = props.drawing.angles!.fontSize
  const w = widths.value[i]!.text + fs * 0.3
  return { x: l.x - w / 2, y: l.y - fs * 0.65, width: w, height: fs * 1.3 }
}
function expandedBox(i: number): Box {
  const l = props.drawing.angles!.labels[i]!
  const fs = props.drawing.angles!.fontSize
  const v = widths.value[i]!
  const w = Math.max(v.prefix + v.extra + v.degree, v.note) + fs * 0.3
  return { x: l.x - w / 2, y: l.y - fs * 0.65, width: w, height: fs * 2.2 }
}

/**
 * The hover tip beside a geodesic (its gap) or a widest box's measured line: follows the pointer,
 * set off from the line along `outward` so it doesn't cover the line under the pointer.
 */
const tipAt = ref<{
  /** Which line it's for (`gap-0`, `line-1`): that line is highlighted while it shows. */
  key: string
  outward: readonly [number, number]
  text: string
  x: number
  y: number
}>()
function gapText(g: GapGeodesic) {
  if (!props.units) return undefined
  const globe = formatArea(g.area, props.units)
  const map =
    g.mapArea !== undefined && Math.abs(g.mapArea / g.area - 1) > 0.005
      ? formatArea(g.mapArea, props.units)
      : undefined
  return `Gap between this side and the geodesic: ${globe} on the globe${map ? `, ${map} on this map` : ''}`
}
/** A line's tip: following the pointer, or at the line's middle (`e` absent: keyboard focus). */
function showTip(
  key: string,
  outward: readonly [number, number],
  text: string | undefined,
  e: PointerEvent | FocusEvent,
) {
  if (!text) return
  let [x, y] = 'clientX' in e ? [e.clientX, e.clientY] : [0, 0]
  if (!('clientX' in e)) {
    const r = (e.currentTarget as Element).getBoundingClientRect()
    ;[x, y] = [r.x + r.width / 2, r.y + r.height / 2]
  }
  tipAt.value = { key, outward, text, x, y }
}
const trackGap = (g: GapGeodesic, i: number, e: PointerEvent | FocusEvent) =>
  showTip(`gap-${i}`, g.outward, gapText(g), e)
const trackLine = (line: BoxLine, i: number, e: PointerEvent | FocusEvent) =>
  showTip(`line-${i}`, line.normal, props.lineTips?.[i], e)

/*
 * Touch has no hover: a tap opens a line's tip or an angle label (and a second tap, or a tap away
 * from them, closes it), and hover handlers ignore touch pointers, whose enter and leave come
 * with every tap.
 */
let touch = false
const mouse = (e: PointerEvent) => e.pointerType !== 'touch'
function onPointerDown(e: PointerEvent) {
  touch = e.pointerType === 'touch'
  if (touch && !(e.target as Element).closest('.hits, .geodesic, .box-line')) {
    hovered.value = undefined
    tipAt.value = undefined
  }
}
function tapTip(key: string, show: () => void) {
  if (!touch) return
  if (tipAt.value?.key === key) tipAt.value = undefined
  else show()
}
function tapLabel(i: number) {
  if (touch) hovered.value = hovered.value === i ? undefined : i
}
/**
 * Focus from the keyboard opens a part's tip or label. A tap focuses it too, but its click does
 * the opening (and would close what focus opened).
 */
const keyboard = (e: FocusEvent) => (e.currentTarget as Element).matches(':focus-visible')
/** An angle label's text for screen readers: the value with all its digits. */
const angleLabel = (i: number) => {
  const l = props.drawing.angles!.labels[i]!
  return `Corner angle ${l.precise} ${noteText(l.merged)}`
}
// A line that goes away under a still pointer (its setting toggled from the keyboard, the full
// outline swapped in) never sends pointerleave, so its tip would stay up.
watch(
  () => props.drawing,
  () => (tipAt.value = undefined),
)
/** The tip element, and how far it's moved to keep it on screen (see the watch below). */
const tipEl = ref<HTMLElement>()
const nudge = ref({ x: 0, y: 0 })
const TIP_MARGIN = 8
const tip = computed(() => {
  const v = tipAt.value
  if (!v) return undefined
  const [ox, oy] = v.outward
  const off = 16
  const vertical = Math.abs(oy) >= Math.abs(ox)
  const transform = vertical
    ? `translate(-50%, ${oy < 0 ? '-100%' : '0'})`
    : `translate(${ox < 0 ? '-100%' : '0'}, -50%)`
  return {
    style: {
      left: `${v.x + ox * off + nudge.value.x}px`,
      top: `${v.y + oy * off + nudge.value.y}px`,
      transform,
    },
    text: v.text,
  }
})
// Keep the tip on screen, like HoverTip. It's measured where it's drawn, so the last nudge is
// taken off to find where it would be without one.
watch(
  tipAt,
  (v) => {
    const el = tipEl.value
    if (!v || !el) return (nudge.value = { x: 0, y: 0 })
    const r = el.getBoundingClientRect()
    const shift = (lo: number, size: number, max: number) =>
      lo < TIP_MARGIN
        ? TIP_MARGIN - lo
        : lo + size > max - TIP_MARGIN
          ? Math.max(TIP_MARGIN - lo, max - TIP_MARGIN - (lo + size))
          : 0
    const next = {
      x: shift(r.left - nudge.value.x, r.width, innerWidth),
      y: shift(r.top - nudge.value.y, r.height, innerHeight),
    }
    if (next.x !== nudge.value.x || next.y !== nudge.value.y) nudge.value = next
  },
  { flush: 'post' },
)
onBeforeUnmount(() => cancelAnimationFrame(raf))
const gridClipId = `graticule-${id}`
const shapeClipId = `shape-${id}`
const outlineId = `outline-${id}`
const smallPartsId = `small-parts-${id}`
const angleClipId = `angle-${id}`
</script>

<template>
  <svg
    v-bind="$attrs"
    class="outline"
    :class="{ compact, sparse: drawing.markers.length > 0 }"
    :viewBox="drawing.viewBox"
    :role="label ? (compact ? 'img' : 'group') : undefined"
    :aria-label="label"
    :aria-hidden="label ? undefined : 'true'"
    @pointerdown="onPointerDown"
  >
    <template v-if="drawing.graticule">
      <clipPath :id="gridClipId">
        <rect v-bind="drawing.graticule.clip" />
      </clipPath>
      <path class="graticule" :d="drawing.graticule.lines" :clip-path="`url(#${gridClipId})`" />
    </template>
    <!-- The outline (often 100 KB+ of path data) is written once and reused: for the fill, the
         clip that keeps the border's inner half, and the border. Properties set on a <use>
         inherit into the copy; vector-effect doesn't inherit, so it's on the path itself. -->
    <defs>
      <path :id="outlineId" :d="drawing.outline" vector-effect="non-scaling-stroke" />
      <path
        v-if="drawing.smallParts"
        :id="smallPartsId"
        :d="drawing.smallParts"
        vector-effect="non-scaling-stroke"
      />
    </defs>
    <use class="state" :href="`#${outlineId}`" />
    <clipPath :id="shapeClipId">
      <use :href="`#${outlineId}`" clip-rule="evenodd" />
    </clipPath>
    <use class="inset" :href="`#${outlineId}`" :clip-path="`url(#${shapeClipId})`" />
    <circle
      v-for="(m, i) in drawing.markers"
      :key="i"
      class="marker"
      :cx="m.cx"
      :cy="m.cy"
      :r="drawing.markerRadius"
    />
    <!-- Each geodesic, with wider invisible strokes along it and along its side, so hovering
         near either is enough; the gap between them is tinted after a moment. -->
    <g
      v-for="(g, i) in drawing.sides?.geodesics ?? []"
      :key="i"
      class="geodesic"
      :class="{ active: tipAt?.key === `gap-${i}` }"
      :tabindex="gapText(g) ? 0 : undefined"
      :role="gapText(g) ? 'img' : undefined"
      :aria-label="gapText(g)"
      @pointermove="mouse($event) && trackGap(g, i, $event)"
      @pointerleave="mouse($event) && (tipAt = undefined)"
      @click="tapTip(`gap-${i}`, () => trackGap(g, i, $event))"
      @focus="keyboard($event) && trackGap(g, i, $event)"
      @blur="tipAt = undefined"
    >
      <path class="gap" :d="g.gap" />
      <path class="hit" :d="g.side" />
      <path class="hit" :d="g.line" />
      <path class="line" :d="g.line" />
    </g>
    <path v-if="drawing.box" class="box" :d="drawing.box" />
    <!-- The widest row (and longest column): highlighted like a geodesic when the pointer is near,
         with its length in a tip. -->
    <g
      v-for="(l, i) in drawing.boxLines ?? []"
      :key="`line-${i}`"
      class="box-line"
      :class="{ interactive: lineTips?.[i], active: tipAt?.key === `line-${i}` }"
      :tabindex="lineTips?.[i] ? 0 : undefined"
      :role="lineTips?.[i] ? 'img' : undefined"
      :aria-label="lineTips?.[i]"
      @pointermove="mouse($event) && trackLine(l, i, $event)"
      @pointerleave="mouse($event) && (tipAt = undefined)"
      @click="tapTip(`line-${i}`, () => trackLine(l, i, $event))"
      @focus="keyboard($event) && trackLine(l, i, $event)"
      @blur="tipAt = undefined"
    >
      <path class="glow" :d="l.d" />
      <path class="hit" :d="l.d" />
      <path class="line" :d="l.d" />
    </g>
    <template v-if="drawing.smallParts">
      <use class="state" :href="`#${smallPartsId}`" />
      <use class="inset" :href="`#${smallPartsId}`" :clip-path="`url(#${shapeClipId})`" />
    </template>
    <path v-if="!compact && drawing.tinyParts" class="tiny" :d="drawing.tinyParts" />
    <g
      v-if="drawing.graticule"
      class="labels"
      :font-size="drawing.graticule.fontSize"
      aria-hidden="true"
    >
      <text
        v-for="l in drawing.graticule.labels"
        :key="l.text"
        :x="l.x"
        :y="l.y"
        :text-anchor="l.anchor"
        :transform="l.angle ? `rotate(${l.angle} ${l.x} ${l.y})` : undefined"
        dominant-baseline="central"
        :stroke-width="drawing.graticule.fontSize * 0.25"
      >
        {{ l.text }}
      </text>
    </g>
    <path v-if="drawing.angles" class="angle-marks" :d="drawing.angles.marks" />
    <g v-if="drawing.angles" class="angles" :font-size="drawing.angles.fontSize">
      <text ref="measurer" class="measure" aria-hidden="true" />
      <!-- Shown text; screen readers get each label from its hit area below. -->
      <g v-for="{ a, i } in paintOrder" :key="i" :opacity="visibility(i)" aria-hidden="true">
        <text
          v-if="!progress[i] || !widths[i]"
          :x="a.x"
          :y="a.y"
          text-anchor="middle"
          dominant-baseline="central"
          :stroke-width="drawing.angles.fontSize * 0.25"
        >
          {{ a.text }}
        </text>
        <template v-else>
          <!-- The number, hidden past the degree sign's left edge until it slides out. -->
          <clipPath :id="`${angleClipId}-${i}`">
            <rect
              :x="layout(i).start - drawing.angles.fontSize"
              :y="a.y - drawing.angles.fontSize"
              :width="layout(i).degreeAt - layout(i).start + drawing.angles.fontSize"
              :height="drawing.angles.fontSize * 2"
            />
          </clipPath>
          <text
            :x="layout(i).start"
            :y="a.y"
            dominant-baseline="central"
            :stroke-width="drawing.angles.fontSize * 0.25"
            :clip-path="`url(#${angleClipId}-${i})`"
          >
            {{ parts(i).digits }}
          </text>
          <text
            :x="layout(i).degreeAt"
            :y="a.y"
            dominant-baseline="central"
            :stroke-width="drawing.angles.fontSize * 0.25"
          >
            °
          </text>
        </template>
        <text
          v-if="progress[i]"
          class="note"
          :x="a.x"
          :y="a.y + drawing.angles.fontSize * 1.05"
          text-anchor="middle"
          dominant-baseline="central"
          :font-size="drawing.angles.fontSize * NOTE_SCALE"
          :stroke-width="drawing.angles.fontSize * 0.2"
          :opacity="progress[i]"
        >
          {{ noteText(a.merged) }}
        </text>
      </g>
      <g v-if="widths.length" class="hits" @pointerleave="mouse($event) && (hovered = undefined)">
        <rect v-if="hovered !== undefined" v-bind="expandedBox(hovered)" />
        <rect
          v-for="(_, i) in drawing.angles.labels"
          :key="i"
          v-bind="restingBox(i)"
          :tabindex="compact ? undefined : 0"
          :role="compact ? undefined : 'img'"
          :aria-label="compact ? undefined : angleLabel(i)"
          @pointerover="mouse($event) && (hovered = i)"
          @click="tapLabel(i)"
          @focus="keyboard($event) && (hovered = i)"
          @blur="hovered = undefined"
        />
      </g>
    </g>
  </svg>
  <div v-if="tip" ref="tipEl" class="gap-tip" :style="tip.style">{{ tip.text }}</div>
</template>

<style scoped>
.outline {
  --edge: var(--color-state-edge);
  display: block;
  width: 100%;
  height: 100%;
}
path,
circle {
  vector-effect: non-scaling-stroke;
  stroke-linejoin: round;
}
.state {
  fill: var(--color-state-fill);
  stroke: none;
  fill-rule: evenodd;
}
/* Gray and dotted, so a marker reads as an annotation rather than a round island. */
.marker {
  fill: none;
  stroke: var(--color-text-muted);
  stroke-width: 1;
  stroke-dasharray: 1 2;
}
.graticule {
  fill: none;
  stroke: var(--color-border);
  stroke-width: 1;
}
.labels text {
  /* Not interactive, so they don't block hovering the lines under them. */
  pointer-events: none;
  fill: var(--color-text-muted);
  stroke: var(--color-bg);
  paint-order: stroke;
  font-family: inherit;
}
/* Geodesics beside sides that aren't: visible but quiet, a little stronger and thicker when the
   pointer is near, eased so the change is noticed without flashing. */
.geodesic .line {
  fill: none;
  stroke: color-mix(in srgb, var(--color-accent) 45%, var(--color-bg));
  stroke-width: 1;
  transition:
    stroke 0.25s ease,
    stroke-width 0.25s ease;
}
/* The gap between side and geodesic, tinted along with the line. */
.geodesic .gap {
  fill: var(--color-accent);
  fill-opacity: 0;
  stroke: none;
  pointer-events: none;
  transition: fill-opacity 0.25s ease;
}
.geodesic.active .gap,
.geodesic:hover .gap {
  fill-opacity: 0.18;
  transition: fill-opacity 0.25s ease;
}
.geodesic .hit {
  fill: none;
  stroke: transparent;
  stroke-width: 14;
  pointer-events: stroke;
}
.geodesic.active .line,
.geodesic:hover .line {
  stroke: color-mix(in srgb, var(--color-accent) 80%, var(--color-bg));
  stroke-width: 1.75;
}
.angle-marks {
  fill: none;
  stroke: var(--color-accent);
  stroke-width: 1;
  pointer-events: none;
}
/* In the box's color, haloed so they read over the state and grid lines. */
/* The labels themselves don't take the pointer; invisible boxes above them do (see the script). */
.angles text {
  pointer-events: none;
}
/* The highlight (the line's, or the label opening) and the tip show which part has focus. */
.geodesic:focus,
.box-line:focus,
.hits rect:focus {
  outline: none;
}
.angles .hits rect {
  fill: transparent;
  cursor: default;
}
.angles .measure {
  visibility: hidden;
}
.angles text {
  fill: var(--color-accent);
  stroke: var(--color-bg);
  paint-order: stroke;
  font-family: inherit;
  font-variant-numeric: tabular-nums;
}
/* Twice the visible width: the clip keeps only the half inside the shape. */
.inset {
  fill: none;
  stroke: var(--edge);
  stroke-width: 2;
}
/* In thumbnails, states that are mostly tiny islands at that scale (those with remote-island
   markers, i.e. Hawaii) would nearly vanish, so they get a normal, unclipped border. */
.compact.sparse .state {
  stroke: var(--edge);
  stroke-width: 1;
}
/* Parts under a few pixels across get a border outside their edge too, or they'd vanish, and in
   the text color, since in the pale edge blue they're barely visible. Not in thumbnails, where
   that would emphasize coastal detail (Hawaii there uses .sparse instead). */
.tiny {
  fill: var(--color-state-fill);
  stroke: var(--color-text);
  stroke-width: 1;
}
/* Drawn over the geodesics' hover targets, so it lets the pointer through: otherwise its dashes
   (but not the gaps between them) would block hovering the side under them. */
.box {
  fill: none;
  stroke: var(--color-accent);
  stroke-width: 1.5;
  stroke-dasharray: 4 3;
  pointer-events: none;
}
/* The widest row (and longest column) a widest box was measured along: solid, so they read as
   measurements rather than box edges. Near the pointer they thicken and glow, like the
   geodesics, while their tip shows. */
.box-line .line {
  fill: none;
  stroke: var(--color-accent);
  stroke-width: 1.5;
  pointer-events: none;
  transition: stroke-width 0.25s ease;
}
/* A wide pale stroke under the line, as its glow (a CSS blur would be in the drawing's units,
   which are Earth radii, not pixels). */
.box-line .glow {
  fill: none;
  stroke: var(--color-accent);
  stroke-width: 8;
  stroke-opacity: 0;
  stroke-linecap: round;
  pointer-events: none;
  transition: stroke-opacity 0.25s ease;
}
.box-line .hit {
  fill: none;
  stroke: transparent;
  stroke-width: 14;
  pointer-events: none;
}
.box-line.interactive .hit {
  pointer-events: stroke;
}
.box-line.interactive.active .line,
.box-line.interactive:hover .line {
  stroke-width: 2.25;
}
.box-line.interactive.active .glow,
.box-line.interactive:hover .glow {
  stroke-opacity: 0.2;
}
.gap-tip {
  white-space: pre-line;
  position: fixed;
  z-index: 10;
  /* Its own width, not squeezed into the space right of the pointer, so the nudge keeps it whole
     on screen. */
  width: max-content;
  max-width: min(18rem, calc(100vw - 16px));
  padding: 0.3rem 0.5rem;
  border-radius: 4px;
  background: var(--color-tip-bg);
  color: var(--color-tip-text);
  font-size: 0.85rem;
  line-height: 1.35;
  pointer-events: none;
  box-shadow: 0 2px 6px rgb(0 0 0 / 0.25);
  animation: gap-tip-in 0.25s ease both;
}
/* Appears with the gap's tint. */
@keyframes gap-tip-in {
  from {
    opacity: 0;
  }
}
/* Reduced motion: lines thicken at once rather than growing. Fades stay: they don't move. */
@media (prefers-reduced-motion: reduce) {
  .geodesic .line,
  .box-line .line {
    transition: stroke 0.25s ease;
  }
}
</style>
