import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import UnitsToggle from '../UnitsToggle.vue'
import type { Units } from '@/ui/format'

const mountToggle = (modelValue: Units) =>
  mount(UnitsToggle, {
    props: {
      modelValue,
      'onUpdate:modelValue': (v: Units) => void w.setProps({ modelValue: v }),
    },
    attachTo: document.body,
  })
let w: ReturnType<typeof mountToggle>

describe('UnitsToggle', () => {
  it('is a radio group with the selected unit checked', () => {
    w = mountToggle('us')
    expect(w.find('[role=radiogroup]').attributes('aria-label')).toBe('Units')
    expect(w.find('input:checked').element.parentElement!.textContent!.trim()).toBe('mi')
    w.unmount()
  })

  it('steps to the next unit on Space or Enter, wrapping, with focus following', async () => {
    w = mountToggle('us')
    await w.find('input:checked').trigger('keydown', { key: ' ' })
    expect(w.props('modelValue')).toBe('metric')
    expect(document.activeElement).toBe(w.find('input:checked').element)
    await w.find('input:checked').trigger('keydown', { key: 'Enter' })
    expect(w.props('modelValue')).toBe('us')
    w.unmount()
  })

  it('gives each copy its own radio group', () => {
    // Two copies in one app, like the sidebar's and the detail view's.
    const both = mount({
      components: { UnitsToggle },
      data: () => ({ units: 'us' }),
      template: '<UnitsToggle v-model="units" /><UnitsToggle v-model="units" />',
    })
    const names = both.findAll('.units').map((g) => g.find('input').attributes('name'))
    expect(names[0]).not.toBe(names[1])
    both.unmount()
  })
})
