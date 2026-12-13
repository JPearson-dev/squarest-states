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

  it('hides rows past the collapsed count but keeps them in the page', async () => {
    const results = ['OH', 'CO', 'WY'].map((code, i) => ({
      state: { code, name: code },
      score: 1 - i / 10,
      details: {},
      rank: i + 1,
    }))
    const wrapper = mount(RankingList, { props: { results, collapsedRows: 2 } })
    const rows = () => wrapper.findAll('li')
    expect(rows()).toHaveLength(3)
    // Hidden until found: find-in-page still searches the row.
    expect(rows().map((r) => r.attributes('hidden'))).toEqual([undefined, undefined, 'until-found'])
    const more = wrapper.find('button.more')
    expect(more.find('.label').text()).toMatch(/^Show all 3\b/)
    await more.trigger('click')
    expect(wrapper.emitted('update:expanded')).toEqual([[true]])
    await wrapper.setProps({ expanded: true })
    expect(rows().every((r) => r.attributes('hidden') === undefined)).toBe(true)
    expect(wrapper.find('button.more .label').text()).toMatch(/^Show top 2\b/)
  })

  it('shows every row when find-in-page matches a hidden one', async () => {
    const results = ['OH', 'CO', 'WY'].map((code, i) => ({
      state: { code, name: code },
      score: 1 - i / 10,
      details: {},
      rank: i + 1,
    }))
    const wrapper = mount(RankingList, { props: { results, collapsedRows: 2 } })
    await wrapper.findAll('li')[2]!.trigger('beforematch')
    expect(wrapper.emitted('update:expanded')).toEqual([[true]])
  })
})
