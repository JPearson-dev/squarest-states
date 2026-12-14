<script setup lang="ts">
import { computed } from 'vue'
import {
  availableOptions,
  choiceValue,
  optionLabel,
  paramLabel,
  type Param,
  type ParamContext,
  type ParamValues,
  type ProjectionId,
} from '@/lib'
import MathFormula from './MathFormula.vue'

const props = defineProps<{ params: Param[]; projection: ProjectionId }>()
const values = defineModel<ParamValues>({ required: true })

const ctx = computed<ParamContext>(() => ({ projection: props.projection, values: values.value }))
/** Options that apply here; hidden ones keep their values for when they apply again. */
const shown = computed(() => props.params.filter((p) => p.visible?.(ctx.value) ?? true))

const selected = (p: Extract<Param, { kind: 'choice' }>) =>
  p.options.find((o) => o.value === choiceValue(p, ctx.value))

/** The selected option's hint, if it has one. */
function hintOf(p: Extract<Param, { kind: 'choice' }>) {
  const hint = selected(p)?.hint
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
      <!-- Only the options that apply here; a chosen one that doesn't shows as the default. -->
      <select
        :value="choiceValue(p, ctx)"
        @change="set(p.key, ($event.target as HTMLSelectElement).value)"
      >
        <option v-for="o in availableOptions(p, ctx)" :key="o.value" :value="o.value">
          {{ optionLabel(o, ctx) }}
        </option>
      </select>
    </label>
    <p v-if="p.kind === 'choice' && hintOf(p)" class="hint">{{ hintOf(p) }}</p>
    <MathFormula v-if="p.kind === 'choice' && selected(p)?.formula" :tex="selected(p)!.formula!" />
  </template>
</template>

<style scoped>
/* Match the sidebar's other settings and hints (ControlsPanel). */
label {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  font-weight: 600;
}
label.inline {
  flex-direction: row;
  align-items: center;
  font-weight: normal;
}
.hint {
  margin: -0.25rem 0 0;
  font-size: 0.9em;
  color: var(--color-text-muted);
}
</style>
