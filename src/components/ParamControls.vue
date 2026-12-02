<script setup lang="ts">
import type { Param, ParamValues } from '@/lib'

defineProps<{ params: Param[] }>()
const values = defineModel<ParamValues>({ required: true })

function set(key: string, value: boolean | string) {
  values.value = { ...values.value, [key]: value }
}
</script>

<template>
  <template v-for="p in params" :key="p.key">
    <label v-if="p.kind === 'boolean'" class="inline">
      <input
        type="checkbox"
        :checked="Boolean(values[p.key])"
        @change="set(p.key, ($event.target as HTMLInputElement).checked)"
      />
      {{ p.label }}
    </label>
    <label v-else>
      {{ p.label }}
      <select
        :value="values[p.key]"
        @change="set(p.key, ($event.target as HTMLSelectElement).value)"
      >
        <option v-for="o in p.options" :key="o.value" :value="o.value">{{ o.label }}</option>
      </select>
    </label>
  </template>
</template>
