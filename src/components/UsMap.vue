<script setup lang="ts">
/**
 * The country with every state its own shape (see `drawNationalMap`). With `hrefOf`, each state is
 * a link, named for screen readers, and the state under the pointer or focus is named below the
 * map; clicks just off a state, or between its islands, count for it too (`hits`). Without
 * `hrefOf`, it's a picture with `highlight` filled in, zoomed in if it's small (`locatorView`).
 */
import { computed, ref } from 'vue'
import { STATES, locatorView, type NationalMap } from '@/lib'
import { followLink } from '@/composables/useRoute'

const props = defineProps<{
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
function leave(code: string) {
  if (pointed.value === code) pointed.value = undefined
}
/** The picture's view: the whole map, or closer around a small highlighted state. */
const view = computed(() =>
  props.highlight
    ? locatorView(props.map, props.highlight)
    : { viewBox: props.map.viewBox, zoomed: false },
)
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
      <!-- Out of tab order and hidden from screen readers: the links below are the same. -->
      <g class="hits">
        <a
          v-for="h in map.hits"
          :key="h.code"
          :href="hrefOf(h.code)"
          tabindex="-1"
          aria-hidden="true"
          @click="followLink"
          @pointerenter="pointed = h.code"
          @pointerleave="leave(h.code)"
        >
          <path :d="h.d" :style="{ strokeWidth: map.hitMargin }" />
        </a>
      </g>
      <a
        v-for="s in map.states"
        :key="s.code"
        :href="hrefOf(s.code)"
        :aria-label="names.get(s.code)"
        @click="followLink"
        @pointerenter="pointed = s.code"
        @pointerleave="leave(s.code)"
        @focus="pointed = s.code"
        @blur="leave(s.code)"
      >
        <path :d="s.d" :class="{ active: s.code === highlight, pointed: s.code === pointed }" />
      </a>
    </svg>
    <svg
      v-else
      :viewBox="view.viewBox"
      role="img"
      :aria-label="view.zoomed && label ? `${label}, zoomed in` : label"
    >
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
.picker path.pointed {
  fill: var(--color-accent);
  fill-opacity: 0.35;
  stroke: var(--color-accent);
}
.picker a:focus {
  outline: none;
}
/* Invisible, but they still catch the pointer: see NationalMap.hits. */
.hits path {
  fill: transparent;
  stroke: transparent;
  stroke-linejoin: round;
  vector-effect: none;
  cursor: pointer;
}
figcaption {
  text-align: center;
  font-weight: 600;
}
</style>
