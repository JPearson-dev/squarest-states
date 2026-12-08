<script setup lang="ts">
/**
 * Marks a map value: a length or area measured on the flat map rather than on the globe (see
 * `mapQuantities`). A small gray folded-map icon, with hidden text for screen readers. `bare`
 * is for sentences that define the icon: no leading space, and read as "map icon".
 */
defineProps<{ bare?: boolean }>()
</script>

<template>
  <span class="map-mark" :class="{ bare }"
    ><svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <path d="M1.5 3.5l4-1.5 5 1.5 4-1.5v10.5l-4 1.5-5-1.5-4 1.5z M5.5 2v10.5 M10.5 3.5V14" /></svg
    ><span class="visually-hidden">{{ bare ? 'map icon' : ' (map value)' }}</span></span
  >
</template>

<style scoped>
.map-mark {
  display: inline-block;
  margin-left: 0.25em;
  line-height: 1;
  vertical-align: -0.1em;
}
.map-mark.bare {
  margin-left: 0;
}
svg {
  width: 0.95em;
  height: 0.95em;
  fill: none;
  stroke: var(--color-text-muted);
  stroke-width: 1.25;
  stroke-linejoin: round;
}
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
</style>
