<script setup lang="ts">
import { useId } from 'vue'
import type { Units } from '@/ui/format'

/** mi | km: a small segmented toggle, built from radio buttons for keyboard and screen readers. */
const units = defineModel<Units>({ required: true })
const OPTIONS: { value: Units; label: string }[] = [
  { value: 'us', label: 'mi' },
  { value: 'metric', label: 'km' },
]
// Each copy (sidebar, detail view settings) needs its own radio group.
const name = `units-${useId()}`
</script>

<template>
  <div class="units" role="radiogroup" aria-label="Units">
    <label v-for="u in OPTIONS" :key="u.value" :class="{ on: units === u.value }">
      <input v-model="units" type="radio" :name="name" :value="u.value" />
      {{ u.label }}
    </label>
  </div>
</template>

<style scoped>
.units {
  display: inline-flex;
  align-self: flex-start;
  border: 1px solid var(--color-border);
  border-radius: 6px;
  overflow: hidden;
  font-size: 0.8em;
}
.units label {
  position: relative;
  display: flex;
  flex-direction: row;
  padding: 0.15rem 0.65rem;
  font-weight: normal;
  color: var(--color-text-muted);
  cursor: pointer;
}
.units label + label {
  border-left: 1px solid var(--color-border);
}
.units label.on {
  /* Matches the dropdowns. */
  background: var(--color-control);
  color: var(--color-text);
  font-weight: 600;
}
.units input {
  position: absolute;
  opacity: 0;
  pointer-events: none;
}
.units label:has(input:focus-visible) {
  outline: 2px solid currentColor;
  outline-offset: -2px;
}
</style>
