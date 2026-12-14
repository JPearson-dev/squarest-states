<script lang="ts">
/**
 * Inline text with a custom tooltip: opens 0.1 s after hover (native `title` tips are slow and
 * inconsistent), on keyboard focus, or pinned open by a click, tap, Enter or Space. Escape, or a
 * click elsewhere, closes it. Positioned in viewport coordinates so it isn't clipped by scrolling
 * containers such as the detail dialog.
 *
 * A hovered tip follows the pointer: it lets the pointer through to the text under it and closes
 * as soon as the pointer leaves its own text, so tips on lines above each other can be read one
 * after another, and moving from one to the next opens it without the delay. A pinned tip takes
 * the pointer, so its text can be selected and copied.
 */

/**
 * When a hovered (unpinned) tip last closed, shared by every tip: module scope, as `<script setup>`
 * runs once per tip.
 */
let lastClosed = 0
</script>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, useId } from 'vue'
import { mathSegments, renderMath } from '@/ui/math'

const props = defineProps<{
  /** Plain text; `$…$` marks LaTeX math, typeset with KaTeX. */
  tip: string
  /** Text rather than a value: wraps, and keeps the normal line box for descenders. */
  prose?: boolean
}>()

const SHOW_DELAY_MS = 100
/** A tip opening this soon after another closed skips the delay (moving between tips). */
const WARM_MS = 300
const MARGIN = 8
const id = useId()
const wrap = ref<HTMLElement>()
const anchor = ref<HTMLElement>()
const bubble = ref<HTMLElement>()
const open = ref(false)
const pinned = ref(false)
const pos = ref({ left: 0, top: 0, below: false })
let timer: ReturnType<typeof setTimeout> | undefined

async function place() {
  const a = anchor.value?.getBoundingClientRect()
  if (!a) return
  pos.value = { left: a.left + a.width / 2, top: a.top, below: false }
  await nextTick()
  const el = bubble.value
  if (!el) return
  if (props.prose) shrinkToText(el)
  const b = el.getBoundingClientRect()
  // Keep it on screen: clamp horizontally, and flip below the text if there's no room above.
  const half = b.width / 2
  const left = Math.min(Math.max(pos.value.left, MARGIN + half), innerWidth - MARGIN - half)
  const below = a.top - b.height - MARGIN < 0
  pos.value = { left, top: below ? a.bottom : a.top, below }
}

/**
 * Narrow a wrapped tip to its longest line. Once text wraps, CSS sizes the box to its maximum
 * width, not to the lines (more visibly so with balanced lines), leaving a gap on the right.
 */
function shrinkToText(el: HTMLElement) {
  el.style.width = ''
  const range = document.createRange()
  range.selectNodeContents(el)
  const rects = [...range.getClientRects()]
  if (rects.length < 2) return
  const textWidth = Math.max(...rects.map((r) => r.right)) - Math.min(...rects.map((r) => r.left))
  const style = getComputedStyle(el)
  const padding = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)
  el.style.width = `${Math.ceil(textWidth + padding)}px`
}

function setOpen(value: boolean) {
  open.value = value
  if (value) {
    void place()
    addEventListener('scroll', onScroll, true)
    addEventListener('resize', onScroll)
    document.addEventListener('pointerdown', onOutside, true)
    document.addEventListener('keydown', onKey, true)
  } else {
    if (!pinned.value) lastClosed = performance.now()
    pinned.value = false
    removeListeners()
  }
}

function later(fn: () => void, ms: number) {
  clearTimeout(timer)
  timer = setTimeout(fn, ms)
}
const onEnter = () =>
  later(
    () => setOpen(true),
    open.value || performance.now() - lastClosed < WARM_MS ? 0 : SHOW_DELAY_MS,
  )
function onLeave() {
  clearTimeout(timer)
  if (open.value && !pinned.value) setOpen(false)
}
function onKeyPin(e: KeyboardEvent) {
  // Space would scroll the page.
  e.preventDefault()
  onClick()
}
function onClick() {
  clearTimeout(timer)
  pinned.value = !pinned.value || !open.value
  setOpen(pinned.value)
}
const onScroll = () => void place()
function onOutside(e: PointerEvent) {
  if (!wrap.value?.contains(e.target as Node)) setOpen(false)
}
function onKey(e: KeyboardEvent) {
  if (e.key !== 'Escape') return
  // Close the tip, not the dialog around it.
  e.stopPropagation()
  e.preventDefault()
  setOpen(false)
}
function removeListeners() {
  removeEventListener('scroll', onScroll, true)
  removeEventListener('resize', onScroll)
  document.removeEventListener('pointerdown', onOutside, true)
  document.removeEventListener('keydown', onKey, true)
}
onBeforeUnmount(() => {
  clearTimeout(timer)
  removeListeners()
})
</script>

<template>
  <!-- The tip is beside the text, not in it, so it isn't read as part of the text's name. -->
  <span ref="wrap" class="tip-wrap"
    ><span
      ref="anchor"
      class="tip-anchor"
      :class="{ pinned }"
      tabindex="0"
      :aria-describedby="open ? id : undefined"
      @mouseenter="onEnter"
      @mouseleave="onLeave"
      @focus="setOpen(true)"
      @blur="!pinned && setOpen(false)"
      @click="onClick"
      @keydown.enter="onKeyPin"
      @keydown.space="onKeyPin"
      ><slot /></span
    ><span
      v-if="open"
      :id="id"
      ref="bubble"
      role="tooltip"
      class="tip"
      :class="{
        below: pos.below,
        prose,
        lines: tip.includes('\n'),
        math: tip.includes('$'),
        pinned,
      }"
      :style="{ left: `${pos.left}px`, top: `${pos.top}px` }"
      @click.stop
      ><template v-for="(seg, i) in mathSegments(tip)" :key="i"
        ><!-- Math is our own LaTeX (format.ts), not user input. --><!-- eslint-disable-next-line vue/no-v-html --><span
          v-if="seg.math"
          v-html="renderMath(seg.text, true)"
        /><template v-else>{{ seg.text }}</template></template
      ></span
    ></span
  >
</template>

<style scoped>
.tip-anchor {
  /* The muted text color, so values in normal text don't get a heavy underline. */
  text-decoration: underline dotted var(--color-text-muted);
  text-underline-offset: 0.15em;
  cursor: help;
}
.tip-anchor.pinned {
  text-decoration-style: solid;
}
/* The browser's own focus ring (as on other controls), just rounded and offset a little. */
.tip-anchor:focus-visible {
  outline-offset: 1px;
  border-radius: 2px;
}
.tip {
  position: fixed;
  z-index: 10;
  transform: translate(-50%, calc(-100% - 6px));
  padding: 0.4rem 0.5rem;
  border-radius: 4px;
  background: var(--color-tip-bg);
  color: var(--color-tip-text);
  /* Not inherited from the text it's attached to (e.g. an italic note). */
  font-style: normal;
  font-weight: normal;
  font-size: 0.85rem;
  font-variant-numeric: tabular-nums;
  /* Values: center the text on its capitals and digits rather than the font's full line box,
     which leaves room for descenders below and so made numbers look high. Browsers without
     text-box fall back to a tight line. Prose tips (below) keep the normal box. */
  line-height: 1;
  text-box: trim-both cap alphabetic;
  white-space: nowrap;
  /* Hovered tips let the pointer through to the text under them; pinned ones can be copied. */
  pointer-events: none;
  user-select: text;
  box-shadow: 0 2px 6px rgb(0 0 0 / 0.25);
}
/* Several values, one per line ("Calculated: …", "Census land: …"). A line too long for the
   screen (narrow phones) wraps rather than running off its edge. */
.tip.lines {
  padding-block: 0.6rem;
  width: max-content;
  max-width: calc(100vw - 16px);
  white-space: pre-wrap;
  line-height: 1.45;
}
.tip.prose {
  padding: 0.3rem 0.5rem;
  /* A fixed element's width otherwise shrinks to the space right of its left edge. */
  width: max-content;
  max-width: min(18rem, calc(100vw - 16px));
  line-height: 1.35;
  text-box: none;
  white-space: normal;
  text-wrap: balance;
}
/* Typeset math: KaTeX's serif font looks small at the text's size (its default is 1.21×). Set
   as a block within the line so fractions make room above and below instead of overlapping the
   tip's edge, with the line box left untrimmed. */
.tip :deep(.katex) {
  display: inline-block;
  font-size: 1.15em;
}
.tip.math {
  text-box: none;
}
/* Breathing room between an equation and the lines of text above and below it. */
.tip.lines :deep(.katex) {
  margin-block: 0.3em;
}
.tip.pinned {
  pointer-events: auto;
  cursor: text;
}
.tip.below {
  transform: translate(-50%, 6px);
}
</style>
