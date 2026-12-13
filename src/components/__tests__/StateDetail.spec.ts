import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { getMetric, getProjection, type MetricResult } from '@/lib'
import StateDetail from '../StateDetail.vue'

const result = (box?: MetricResult['box']): MetricResult => ({
  state: { code: 'CO', name: 'Colorado' },
  score: 0.5,
  details: { area: 1e9 },
  ...(box && { box }),
})
const mountDetail = (r = result()) =>
  mount(StateDetail, {
    props: {
      result: r,
      metric: getMetric('border-vs-square'),
      projectionInfo: getProjection('local'),
      projectionParams: {},
      graticule: false,
      angles: false,
      sideTypes: false,
      units: 'us',
    },
    attachTo: document.body,
  })

describe('StateDetail', () => {
  it('closes on a backdrop click, but not when a press starts inside and ends there', async () => {
    const w = mountDetail()
    const dialog = w.find('dialog')
    await dialog.trigger('pointerdown')
    await dialog.trigger('click')
    expect(w.emitted('close')).toHaveLength(1)
    // A text selection: pressed on the content, released on the backdrop.
    await w.find('.content').trigger('pointerdown')
    await dialog.trigger('click')
    expect(w.emitted('close')).toHaveLength(1)
    w.unmount()
  })

  it("asks to close once: the dialog's own close event after it has no result is ignored", async () => {
    const w = mountDetail()
    // Escape: the dialog closes itself, with the result still set, so it asks.
    await w.find('dialog').trigger('close')
    expect(w.emitted('close')).toHaveLength(1)
    await w.setProps({ result: undefined })
    await w.find('dialog').trigger('close')
    expect(w.emitted('close')).toHaveLength(1)
    w.unmount()
  })

  it('names what the drawing note covers: the outline alone without a box', () => {
    const none = mountDetail()
    expect(none.text()).toContain('The outline comes from the 1:500k data')
    none.unmount()
    const lines = mountDetail(
      result({ kind: 'lines', flat: true, lines: [], crossOnLong: 0.5, crossOnShort: 0.5 }),
    )
    expect(lines.text()).toContain('The outline and lines both come from')
    lines.unmount()
  })
})
