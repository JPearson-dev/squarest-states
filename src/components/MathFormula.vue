<script setup lang="ts">
/** A LaTeX formula under a sidebar hint, rendered with KaTeX at the hint's text size. */
import { renderMath } from '@/ui/math'

defineProps<{ tex: string }>()
</script>

<template>
  <!-- Built from our own LaTeX strings (metrics and their options), not user input. -->
  <!-- eslint-disable-next-line vue/no-v-html -->
  <div class="formula" v-html="renderMath(tex)" />
</template>

<style scoped>
/* Scrolls sideways rather than overflowing the panel if it's too wide. */
.formula {
  margin: -0.5rem 0 0;
  font-size: 0.9em;
  overflow-x: auto;
  overflow-y: hidden;
  color: var(--color-text-muted);
}
.formula :deep(.katex-display) {
  margin: 0.25rem 0;
}
/* KaTeX's default is 1.21× the text around it; match the hint text instead. */
.formula :deep(.katex) {
  font-size: 1em;
}
</style>
