import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import HoverTip from '../HoverTip.vue'

describe('HoverTip', () => {
  const mounted: { unmount(): void }[] = []
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] })
    // Well past any earlier tip's closing, so only this test's tips count.
    vi.advanceTimersByTime(10_000)
  })
  afterEach(() => {
    mounted.splice(0).forEach((w) => w.unmount())
    vi.useRealTimers()
  })

  const tips = () =>
    [1, 2].map((n) => {
      const w = mount(HoverTip, { props: { tip: `Tip ${n}` }, attachTo: document.body })
      mounted.push(w)
      return w
    })
  type Tip = ReturnType<typeof tips>[number]
  const isOpen = (w: Tip) => w.find('[role=tooltip]').exists()
  /** The text the tip is on, which takes the pointer and focus. */
  const text = (w: Tip) => w.find('.tip-anchor')

  it('opens after a short delay', async () => {
    const [a] = tips()
    await text(a!).trigger('mouseenter')
    await vi.advanceTimersByTimeAsync(50)
    expect(isOpen(a!)).toBe(false)
    await vi.advanceTimersByTimeAsync(60)
    expect(isOpen(a!)).toBe(true)
  })

  it('skips the delay moving from one tip to another', async () => {
    const [a, b] = tips()
    await text(a!).trigger('mouseenter')
    await vi.advanceTimersByTimeAsync(150)
    await text(a!).trigger('mouseleave')
    await vi.advanceTimersByTimeAsync(20)
    await text(b!).trigger('mouseenter')
    await vi.advanceTimersByTimeAsync(0)
    expect(isOpen(b!)).toBe(true)
  })

  it('pins open from the keyboard, with the tip outside the focusable text', async () => {
    const [a] = tips()
    await text(a!).trigger('keydown', { key: 'Enter' })
    expect(isOpen(a!)).toBe(true)
    expect(text(a!).find('[role=tooltip]').exists()).toBe(false)
    expect(text(a!).classes()).toContain('pinned')
    await text(a!).trigger('keydown', { key: ' ' })
    expect(isOpen(a!)).toBe(false)
  })
})
