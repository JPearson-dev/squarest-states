<script setup lang="ts">
import { computed } from 'vue'
import { STATES, drawNationalMap } from '@/lib'
import { followLink, hrefOf } from '@/composables/useRoute'
import { useOutlines } from '@/composables/useOutlines'
import UsMap from '@/components/UsMap.vue'

const { outlines, error } = useOutlines()
const map = computed(() => (outlines.value.size ? drawNationalMap(outlines.value) : undefined))
const byCode = new Map(STATES.map((s) => [s.code, s]))
const stateHref = (code: string) => hrefOf({ page: 'state', state: byCode.get(code)! })
</script>

<template>
  <div class="states-page">
    <h2>States</h2>
    <p class="intro">Pick a state to see where it ranks.</p>
    <p v-if="error" class="error">
      Couldn't load the map: {{ error }}. The list below still works.
    </p>
    <UsMap v-if="map" :map="map" :href-of="stateHref" class="map" />
    <div v-else-if="!error" class="map placeholder" aria-hidden="true"></div>

    <h3 class="names-heading">All states</h3>
    <ul class="names">
      <li v-for="s in STATES" :key="s.code">
        <a :href="hrefOf({ page: 'state', state: s })" @click="followLink">{{ s.name }}</a>
      </li>
    </ul>
  </div>
</template>

<style scoped>
h2 {
  margin: 0;
}
.intro {
  margin: 0.25rem 0 1rem;
  color: var(--color-text-muted);
}
.error {
  color: var(--color-error);
}
.map {
  max-width: 44rem;
  margin: 0 auto;
}
/* Holds the map's place while the outlines load, so the list doesn't jump down. */
.placeholder {
  aspect-ratio: 960 / 560;
}
.names-heading {
  margin: 1.5rem 0 0.5rem;
  font-size: 1rem;
}
.names {
  columns: 10rem;
  column-gap: 1.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.names li {
  padding: 0.1rem 0;
  break-inside: avoid;
}
/* A whole list of underlined names is heavy; on a picker, they read as links without it. */
.names a:not(:hover, :focus-visible) {
  text-decoration-color: transparent;
}
</style>
