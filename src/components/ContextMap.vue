<script setup lang="ts">
/**
 * The selected state on a national map, in the same projection as its detail drawing, with its
 * bounding box: context for where the state is and how the projection treats that part of the
 * country. The state is filled; the others are outlines.
 */
import type { ContextDrawing } from '@/lib'

defineProps<{ drawing: ContextDrawing; label: string }>()
</script>

<template>
  <svg class="context-map" :viewBox="drawing.viewBox" role="img" :aria-label="label">
    <path class="others" :d="drawing.others" />
    <path class="active" :d="drawing.active" />
    <path v-if="drawing.box" class="box" :d="drawing.box" />
  </svg>
</template>

<style scoped>
.context-map {
  display: block;
  width: 100%;
  height: 100%;
}
path {
  vector-effect: non-scaling-stroke;
  stroke-linejoin: round;
  fill-rule: evenodd;
}
.others {
  fill: none;
  stroke: var(--color-text-muted);
  stroke-opacity: 0.45;
  stroke-width: 0.75;
}
.active {
  fill: var(--color-state-fill);
  stroke: var(--color-state-edge);
  stroke-width: 1;
}
.box {
  fill: none;
  stroke: var(--color-accent);
  stroke-width: 1;
  stroke-dasharray: 3 2;
}
</style>
