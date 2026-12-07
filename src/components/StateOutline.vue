<script setup lang="ts">
import type { StateDrawing } from '@/lib'

defineProps<{ drawing: StateDrawing; label: string }>()
</script>

<template>
  <svg class="outline" :viewBox="drawing.viewBox" role="img" :aria-label="label">
    <path class="state" :d="drawing.outline" />
    <circle
      v-for="(m, i) in drawing.markers"
      :key="i"
      class="marker"
      :cx="m.cx"
      :cy="m.cy"
      :r="drawing.markerRadius"
    />
    <path v-if="drawing.box" class="box" :d="drawing.box" />
    <path v-if="drawing.smallParts" class="state" :d="drawing.smallParts" />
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
.box {
  fill: none;
  stroke: var(--color-accent);
  stroke-width: 1.5;
  stroke-dasharray: 4 3;
}
</style>
