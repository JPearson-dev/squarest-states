<script setup lang="ts">
import { computed, useId } from 'vue'
import { STATES, drawNationalMap } from '@/lib'
import { followLink, hrefOf } from '@/composables/useRoute'
import { useOutlines } from '@/composables/useOutlines'
import { useStoredFlag } from '@/ui/storedFlag'
import UsMap from '@/components/UsMap.vue'

const { outlines, error } = useOutlines()
const map = computed(() => (outlines.value.size ? drawNationalMap(outlines.value) : undefined))
const byCode = new Map(STATES.map((s) => [s.code, s]))
const stateHref = (code: string) => hrefOf({ page: 'state', state: byCode.get(code)! })

/**
 * Whether the list of names is shown. Hidden, it's still in the page (`hidden="until-found"`), so
 * find-in-page reaches it and a match opens it.
 */
const listOpen = useStoredFlag('stateListOpen')
const listId = useId()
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

    <button
      type="button"
      class="toggle"
      :aria-expanded="listOpen"
      :aria-controls="listId"
      @click="listOpen = !listOpen"
    >
      {{ listOpen ? 'Hide the list' : 'List all 50 states' }}
      <span aria-hidden="true">{{ listOpen ? '▴' : '▾' }}</span>
    </button>
    <!-- "until-found": browsers without it treat it as plain hidden. -->
    <ul
      :id="listId"
      class="names"
      :hidden.attr="listOpen ? undefined : 'until-found'"
      @beforematch="listOpen = true"
    >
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
.toggle {
  margin-top: 1rem;
  padding: 0.3rem 0.8rem;
  border: 0;
  border-radius: 6px;
  background: var(--color-control);
  color: inherit;
  font: inherit;
  cursor: pointer;
}
.toggle:hover {
  background: var(--color-control-hover);
}
.names {
  columns: 10rem;
  column-gap: 1.5rem;
  margin: 0.75rem 0 0;
  padding: 0;
  list-style: none;
}
.names li {
  padding: 0.1rem 0;
  break-inside: avoid;
}
a {
  color: inherit;
}
</style>
