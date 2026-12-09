<script setup lang="ts">
import { computed } from 'vue'
import {
  paramLabel,
  type Param,
  type ParamContext,
  type ParamValues,
  type ProjectionId,
} from '@/lib'

const props = defineProps<{ params: Param[]; projection: ProjectionId }>()
const values = defineModel<ParamValues>({ required: true })

const ctx = computed<ParamContext>(() => ({ projection: props.projection, values: values.value }))
/** Options that apply here; hidden ones keep their values for when they apply again. */
const shown = computed(() => props.params.filter((p) => p.visible?.(ctx.value) ?? true))

/** The selected option's hint, if it has one. */
function hintOf(p: Extract<Param, { kind: 'choice' }>) {
  const hint = p.options.find((o) => o.value === (values.value[p.key] ?? p.default))?.hint
  return typeof hint === 'function' ? hint(ctx.value) : hint
}

function set(key: string, value: boolean | string) {
  values.value = { ...values.value, [key]: value }
}
</script>

<template>
  <template v-for="p in shown" :key="p.key">
    <label v-if="p.kind === 'boolean'" class="inline">
      <input
        type="checkbox"
        :checked="Boolean(values[p.key])"
        @change="set(p.key, ($event.target as HTMLInputElement).checked)"
      />
      {{ paramLabel(p, ctx) }}
    </label>
    <label v-else>
      {{ paramLabel(p, ctx) }}
      <select
        :value="values[p.key]"
        @change="set(p.key, ($event.target as HTMLSelectElement).value)"
      >
        <option v-for="o in p.options" :key="o.value" :value="o.value">{{ o.label }}</option>
      </select>
    </label>
    <p v-if="p.kind === 'choice' && hintOf(p)" class="hint">{{ hintOf(p) }}</p>
  </template>
</template>

<style scoped>
/* Matches the sidebar's other hints. */
.hint {
  margin: -0.25rem 0 0;
  font-size: 0.9em;
  color: var(--color-text-muted);
}
</style>
