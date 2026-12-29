<script setup lang="ts">
/** The site's frame: header and navigation, the current page, and the footer. */
import logoUrl from '@/assets/logo.svg'
import { shallowRef, watchEffect } from 'vue'
import { BOUNDARY_SOURCE } from '@/lib'
import { followLink, hrefOf, useRoute, useVisits } from './composables/useRoute'
import { routeTitle } from './ui/routes'
import { sharedComputeClient, type DataInfo } from './worker/client'
import RankingPage from './pages/RankingPage.vue'
import StatesPage from './pages/StatesPage.vue'
import StatePage from './pages/StatePage.vue'

const route = useRoute()
const visits = useVisits()
watchEffect(() => (document.title = routeTitle(route.value)))

/** Every page measures in the worker or soon links to one that does, so it starts here. */
const dataInfo = shallowRef<DataInfo>()
sharedComputeClient().ready.then(
  (info) => (dataInfo.value = info),
  () => {}, // each page reports its own errors
)
/** Written into the build by build/licenses.ts (not served by the dev server). */
const licensesUrl = import.meta.env.BASE_URL + 'third-party-licenses.txt'
</script>

<template>
  <header>
    <a class="home" :href="hrefOf({ page: 'rankings' })" @click="followLink">
      <img class="logo" :src="logoUrl" alt="" width="34" height="56" />
      <span class="title">Squarest States</span>
    </a>
    <p class="tagline">Explore how square each US state is.</p>
    <nav aria-label="Site">
      <a
        :href="hrefOf({ page: 'rankings' })"
        :aria-current="route.page === 'rankings' ? 'page' : undefined"
        @click="followLink"
        >Rankings</a
      >
      <a
        :href="hrefOf({ page: 'states' })"
        :aria-current="route.page === 'states' || route.page === 'state' ? 'page' : undefined"
        @click="followLink"
        >States</a
      >
    </nav>
  </header>

  <main>
    <RankingPage v-if="route.page === 'rankings'" :key="visits" />
    <StatesPage v-else-if="route.page === 'states'" />
    <StatePage v-else-if="route.page === 'state'" :key="route.state.code" :state="route.state" />
    <template v-else>
      <h2>Page not found</h2>
      <p>
        There's no page here. Try the
        <a :href="hrefOf({ page: 'rankings' })" @click="followLink">rankings</a> or the
        <a :href="hrefOf({ page: 'states' })" @click="followLink">list of states</a>.
      </p>
    </template>
  </main>

  <footer>
    Boundaries: {{ BOUNDARY_SOURCE.name }}, {{ BOUNDARY_SOURCE.year }}, at
    {{ BOUNDARY_SOURCE.calculation.scale }} scale (detail ≈
    {{ BOUNDARY_SOURCE.calculation.detailMeters }} m, land border clipped at the coastline); list
    outlines {{ BOUNDARY_SOURCE.display.description }}. Boundaries with water add each state's water
    from the {{ BOUNDARY_SOURCE.water.name }} (<a
      :href="BOUNDARY_SOURCE.water.url"
      target="_blank"
      rel="noopener"
      >source</a
    >).
    <template v-if="dataInfo">
      {{ dataInfo.pointCount.toLocaleString() }} boundary points, loaded in
      {{ Math.round(dataInfo.loadMs) }} ms.
    </template>
    <a :href="BOUNDARY_SOURCE.url" target="_blank" rel="noopener">Source</a>.
    <a :href="licensesUrl">Third-party licenses</a>. Lengths are shown to whole units or 3
    significant figures, whichever is more precise, and areas to 3 significant figures; that's
    rounding for display, not the data's precision, and calculations use unrounded values. Hover
    over or tap a value in a state's details to see it with more digits. Not all digits shown are
    significant. Extra digits are provided to: demonstrate that we aren't rounding between
    calculations, allow someone to check when similar numbers aren't exactly the same, aid anyone
    trying to reproduce our calculations, and make the UI look nicer.
  </footer>
</template>

<style scoped>
/* The logo beside the title and tagline, the navigation below them. */
header {
  display: grid;
  grid-template-columns: auto 1fr;
  column-gap: 0.85rem;
  align-items: center;
}
.home {
  display: contents;
  color: inherit;
  text-decoration: none;
}
.home .logo {
  grid-row: span 2;
  width: auto;
  height: 3.5rem;
}
.title {
  align-self: end;
  font-size: 2em;
  font-weight: bold;
  line-height: 1.2;
}
.tagline {
  grid-column: 2;
  align-self: start;
  margin: 0;
}
nav {
  grid-column: 1 / -1;
  display: flex;
  gap: 0.25rem;
  margin-top: 0.75rem;
  border-bottom: 1px solid var(--color-border);
}
nav a {
  margin-bottom: -1px;
  padding: 0.3rem 0.75rem;
  border-bottom: 2px solid transparent;
  color: var(--color-text-muted);
  text-decoration: none;
}
nav a:hover {
  color: var(--color-text);
}
nav a[aria-current='page'] {
  border-bottom-color: var(--color-accent);
  color: var(--color-text);
}
main {
  margin-top: 1.5rem;
}
footer {
  margin-top: 2rem;
  font-size: 0.85em;
  color: var(--color-text-muted);
}
</style>
