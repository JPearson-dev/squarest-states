<script setup lang="ts">
import { useId } from 'vue'
import type { StateDrawing } from '@/lib'

/**
 * `compact` (list thumbnails) draws the border inset: a stroke clipped to the state's own shape,
 * so only its inner half shows, in a blue close to the fill. At thumbnail size a normal dark
 * outline makes jagged coasts and small islands as heavy as the main border, so dense detail
 * reads as emphasis; the inset border keeps the detail and some texture without that.
 */
defineProps<{ drawing: StateDrawing; label: string; compact?: boolean }>()
const id = useId()
const gridClipId = `graticule-${id}`
const shapeClipId = `shape-${id}`
</script>

<template>
  <svg
    class="outline"
    :class="{ compact, sparse: drawing.markers.length > 0 }"
    :viewBox="drawing.viewBox"
    role="img"
    :aria-label="label"
  >
    <template v-if="drawing.graticule">
      <clipPath :id="gridClipId">
        <rect v-bind="drawing.graticule.clip" />
      </clipPath>
      <path class="graticule" :d="drawing.graticule.lines" :clip-path="`url(#${gridClipId})`" />
    </template>
    <path class="state" :d="drawing.outline" />
    <template v-if="compact">
      <clipPath :id="shapeClipId">
        <path :d="drawing.outline" clip-rule="evenodd" />
      </clipPath>
      <path class="inset" :d="drawing.outline" :clip-path="`url(#${shapeClipId})`" />
    </template>
    <circle
      v-for="(m, i) in drawing.markers"
      :key="i"
      class="marker"
      :cx="m.cx"
      :cy="m.cy"
      :r="drawing.markerRadius"
    />
    <path v-if="drawing.box" class="box" :d="drawing.box" />
    <template v-if="drawing.smallParts">
      <path class="state" :d="drawing.smallParts" />
      <path
        v-if="compact"
        class="inset"
        :d="drawing.smallParts"
        :clip-path="`url(#${shapeClipId})`"
      />
    </template>
    <g v-if="drawing.graticule" class="labels" :font-size="drawing.graticule.fontSize">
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
  </svg>
</template>

<style scoped>
.outline {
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
  stroke: var(--color-text);
  stroke-width: 1;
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
  fill: var(--color-text-muted);
  stroke: var(--color-bg);
  paint-order: stroke;
  font-family: inherit;
}
.compact .state {
  stroke: none;
}
/* Twice the visible width: the clip keeps only the half inside the shape. */
.inset {
  fill: none;
  stroke: var(--color-state-edge);
  stroke-width: 2;
}
/* States that are mostly tiny islands at this scale (those with remote-island markers, i.e.
   Hawaii) would nearly vanish, so they get a normal, unclipped border in the same blue. */
.compact.sparse .state {
  stroke: var(--color-state-edge);
  stroke-width: 1;
}
.box {
  fill: none;
  stroke: var(--color-accent);
  stroke-width: 1.5;
  stroke-dasharray: 4 3;
}
</style>
