<script setup lang="ts">
/**
 * A score that shows more digits while `expanded`, like the modal's angle labels: the number slides
 * left, its new digits coming out from behind the unit (or the end), and slides back after. The
 * last shown digit may change at once, where the rounded value differs (99.6% opens to 99.59%).
 * Screen readers get the value with all its digits.
 */
import { computed } from 'vue'
import type { Metric } from '@/lib'
import { formatScore } from '@/ui/format'

const props = defineProps<{
  score: number
  metric: Pick<Metric, 'percent'>
  expanded?: boolean
}>()

const parts = computed(() => {
  const short = formatScore(props.score, props.metric)
  const long = formatScore(props.score, props.metric, 'detail')
  const unit = props.metric.percent ? '%' : ''
  const shortDigits = short.slice(0, short.length - unit.length)
  const longDigits = long.slice(0, long.length - unit.length)
  return {
    short: shortDigits,
    // The longer number cut to the shorter one's length, then the rest: shown side by side, they
    // read as the longer number.
    prefix: longDigits.slice(0, shortDigits.length),
    extra: longDigits.slice(shortDigits.length),
    unit,
    long,
  }
})
</script>

<template>
  <span class="score-value">
    <span aria-hidden="true" class="shown"
      >{{ expanded ? parts.prefix : parts.short
      }}<span class="extra" :class="{ open: expanded }"
        ><span>{{ parts.extra }}</span></span
      >{{ parts.unit }}</span
    >
    <span class="visually-hidden">{{ parts.long }}</span>
  </span>
</template>

<style scoped>
.score-value {
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.shown {
  display: inline-flex;
}
/* A grid track that grows from nothing to the digits' width, so they come out from behind what
   follows them; the cell is right-aligned, so the number moves left as it grows. */
.extra {
  display: inline-grid;
  grid-template-columns: 0fr;
  transition: grid-template-columns 0.3s ease;
}
.extra.open {
  grid-template-columns: 1fr;
}
.extra > span {
  min-width: 0;
  overflow: hidden;
}
@media (prefers-reduced-motion: reduce) {
  .extra {
    transition: none;
  }
}
</style>
