<script setup lang="ts">
import { useId } from 'vue'
import type { StateDrawing } from '@/lib'

/**
 * The border is drawn inset (a stroke clipped to the state's own shape, so only its inner half
 * shows and it doesn't enlarge small parts) in a blue close to the fill. A dark border makes
 * jagged coasts and small islands as heavy as the main border, so dense detail reads as emphasis.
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
    <clipPath :id="shapeClipId">
      <path :d="drawing.outline" clip-rule="evenodd" />
    </clipPath>
    <path class="inset" :d="drawing.outline" :clip-path="`url(#${shapeClipId})`" />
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
      <path class="inset" :d="drawing.smallParts" :clip-path="`url(#${shapeClipId})`" />
    </template>
    <path v-if="!compact && drawing.tinyParts" class="tiny" :d="drawing.tinyParts" />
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
    <path v-if="drawing.angles" class="angle-marks" :d="drawing.angles.marks" />
    <g v-if="drawing.angles" class="angles" :font-size="drawing.angles.fontSize">
      <text
        v-for="(a, i) in drawing.angles.labels"
        :key="i"
        :x="a.x"
        :y="a.y"
        text-anchor="middle"
        dominant-baseline="central"
        :stroke-width="drawing.angles.fontSize * 0.25"
      >
        <title>{{ a.exact }}</title>
        {{ a.text }}
      </text>
    </g>
  </svg>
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
  fill: var(--color-text-muted);
  stroke: var(--color-bg);
  paint-order: stroke;
  font-family: inherit;
}
.angle-marks {
  fill: none;
  stroke: var(--color-accent);
  stroke-width: 1;
}
/* In the box's color, haloed so they read over the state and grid lines. */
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
.box {
  fill: none;
  stroke: var(--color-accent);
  stroke-width: 1.5;
  stroke-dasharray: 4 3;
}
</style>
