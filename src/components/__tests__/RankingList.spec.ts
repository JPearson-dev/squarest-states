import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import RankingList from '../RankingList.vue'

describe('RankingList', () => {
  it('renders one row per result', () => {
    const wrapper = mount(RankingList, {
      props: {
        results: [
          { state: { code: 'OH', name: 'Ohio' }, score: 0.987, details: {}, rank: 1 },
          { state: { code: 'CO', name: 'Colorado' }, score: 0.75, details: {}, rank: 2 },
        ],
      },
    })
    const rows = wrapper.findAll('li')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.text()).toContain('Ohio')
    expect(rows[0]!.text()).toContain('0.987')
  })

  it('emits the state code when a row is clicked', async () => {
    const wrapper = mount(RankingList, {
      props: {
        results: [{ state: { code: 'OH', name: 'Ohio' }, score: 1, details: {}, rank: 1 }],
      },
    })
    await wrapper.find('button').trigger('click')
    expect(wrapper.emitted('select')).toEqual([['OH']])
  })
})
