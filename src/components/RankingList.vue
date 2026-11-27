<script setup lang="ts">
import type { RankedResult } from '@/lib'

defineProps<{ results: RankedResult[] }>()
</script>

<template>
  <ol class="ranking">
    <li v-for="r in results" :key="r.state.code">
      <span class="rank">{{ r.rank }}</span>
      <span class="name">{{ r.state.name }}</span>
      <span class="score">{{ r.score.toFixed(3) }}</span>
    </li>
  </ol>
</template>

<style scoped>
.ranking {
  list-style: none;
  padding: 0;
  margin: 0;
}
li {
  display: grid;
  grid-template-columns: 2.5rem 1fr auto;
  gap: 0.5rem;
  padding: 0.4rem 0.5rem;
  border-bottom: 1px solid var(--color-border);
}
.rank {
  color: var(--color-text-muted);
  text-align: right;
}
.score {
  font-variant-numeric: tabular-nums;
}
</style>
