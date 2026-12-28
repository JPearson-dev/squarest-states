<script setup lang="ts">
/**
 * The country with every state its own shape (see `drawNationalMap`). With `hrefOf`, each state is
 * a link, named for screen readers, and the state under the pointer or focus is named below the
 * map. Without it, it's a picture with `highlight` filled in.
 */
import { computed, ref } from 'vue'
import { STATES, type NationalMap } from '@/lib'
import { followLink } from '@/composables/useRoute'

defineProps<{
  map: NationalMap
  /** A state to fill in. */
  highlight?: string
  /** Each state's link, making the map a picker. */
  hrefOf?: (code: string) => string
  /** What the picture shows, for screen readers (without `hrefOf`). */
  label?: string
}>()

const names = new Map(STATES.map((s) => [s.code, s.name]))
/** The state under the pointer or focus, named below the map. */
const pointed = ref<string>()
/** Kept until the next state is pointed at, so the caption doesn't flicker between states. */
const caption = computed(() => (pointed.value ? names.get(pointed.value) : undefined))
</script>

<template>
  <figure class="us-map" :class="{ picker: !!hrefOf }">
    <svg
      v-if="hrefOf"
      :viewBox="map.viewBox"
      aria-label="Map of the states"
      role="group"
      @pointerleave="pointed = undefined"
    >
      <a
        v-for="s in map.states"
        :key="s.code"
        :href="hrefOf(s.code)"
        :aria-label="names.get(s.code)"
        @click="followLink"
        @pointerenter="pointed = s.code"
        @focus="pointed = s.code"
        @blur="pointed = undefined"
      >
        <path :d="s.d" :class="{ active: s.code === highlight }" />
      </a>
    </svg>
    <svg v-else :viewBox="map.viewBox" role="img" :aria-label="label">
      <path
        v-for="s in map.states"
        :key="s.code"
        :d="s.d"
        :class="{ active: s.code === highlight }"
      />
    </svg>
    <!-- The links are named already; this is for sighted users. -->
    <figcaption v-if="hrefOf" aria-hidden="true">{{ caption ?? ' ' }}</figcaption>
  </figure>
</template>

<style scoped>
.us-map {
  margin: 0;
}
svg {
  display: block;
  width: 100%;
  height: auto;
}
path {
  fill: var(--color-hover);
  stroke: var(--color-text-muted);
  stroke-opacity: 0.6;
  stroke-width: 0.75;
  stroke-linejoin: round;
  vector-effect: non-scaling-stroke;
}
path.active {
  fill: var(--color-state-fill);
  stroke: var(--color-state-edge);
  stroke-opacity: 1;
}
.picker path {
  fill: var(--color-state-fill);
  stroke: var(--color-state-edge);
  stroke-opacity: 1;
  cursor: pointer;
}
.picker a:hover path,
.picker a:focus-visible path {
  fill: var(--color-accent);
  fill-opacity: 0.35;
  stroke: var(--color-accent);
}
.picker a:focus {
  outline: none;
}
figcaption {
  text-align: center;
  font-weight: 600;
}
</style>
