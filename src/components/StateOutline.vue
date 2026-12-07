<script setup lang="ts">
import type { StateDrawing } from '@/lib'

defineProps<{ drawing: StateDrawing; label: string }>()
</script>

<template>
  <svg class="outline" :viewBox="drawing.viewBox" role="img" :aria-label="label">
    <path class="state" :d="drawing.outline" />
    <path v-if="drawing.box" class="box" :d="drawing.box" />
  </svg>
</template>

<style scoped>
.outline {
  display: block;
  width: 100%;
  height: 100%;
}
path {
  vector-effect: non-scaling-stroke;
  stroke-linejoin: round;
}
.state {
  fill: var(--color-state-fill);
  stroke: var(--color-text);
  stroke-width: 1;
  fill-rule: evenodd;
}
.box {
  fill: none;
  stroke: var(--color-accent);
  stroke-width: 1.5;
  stroke-dasharray: 4 3;
}
</style>
