import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { getMetric, type ParamValues, type ProjectionId } from '@/lib'
import ParamControls from '../ParamControls.vue'

const mountControls = (metricId: string, projection: ProjectionId, values: ParamValues = {}) => {
  const w = mount(ParamControls, {
    props: {
      params: getMetric(metricId as never).params,
      projection,
      modelValue: values,
      'onUpdate:modelValue': (v: ParamValues) => void w.setProps({ modelValue: v }),
    },
  })
  return w
}
const optionValues = (w: ReturnType<typeof mountControls>, label: string) =>
  w
    .findAll('label')
    .find((l) => l.text().startsWith(label))!
    .findAll('option')
    .map((o) => o.attributes('value'))

describe('ParamControls', () => {
  it('offers only the options that apply in the projection', () => {
    const flat = optionValues(mountControls('bbox-fill', 'local'), 'Box type')
    const globe = optionValues(mountControls('bbox-fill', 'geodesic'), 'Box type')
    expect(flat).not.toContain('rectangle')
    expect(globe).toEqual(expect.arrayContaining(['bounds', 'rectangle', 'saccheri']))
  })

  it('sets one value, keeping the others', async () => {
    const w = mountControls('bbox-fill', 'local', { orientation: 'rotated', other: 'kept' })
    const select = w
      .findAll('label')
      .find((l) => l.text().startsWith('Box type'))!
      .find('select')
    await select.setValue('widest')
    expect(w.props('modelValue')).toEqual({
      orientation: 'rotated',
      other: 'kept',
      boxType: 'widest',
    })
  })

  it("shows a chosen option that doesn't apply here as the default, keeping its value", () => {
    const w = mountControls('bbox-fill', 'local', { boxType: 'trapezoid' })
    const select = w
      .findAll('label')
      .find((l) => l.text().startsWith('Box type'))!
      .find('select')
    expect((select.element as HTMLSelectElement).value).toBe('bounds')
    expect(w.props('modelValue')).toEqual({ boxType: 'trapezoid' })
  })

  it("shows the selected option's hint and formula", () => {
    const w = mountControls('diagonal-test', 'local', { diagonalScore: 'diagonalLengths' })
    expect(w.find('.hint').exists()).toBe(true)
    expect(w.find('.katex').exists()).toBe(true)
  })
})
