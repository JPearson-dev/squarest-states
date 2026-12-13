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
  const isOpen = (w: ReturnType<typeof tips>[number]) => w.find('[role=tooltip]').exists()

  it('opens after a short delay', async () => {
    const [a] = tips()
    await a!.trigger('mouseenter')
    await vi.advanceTimersByTimeAsync(50)
    expect(isOpen(a!)).toBe(false)
    await vi.advanceTimersByTimeAsync(60)
    expect(isOpen(a!)).toBe(true)
  })

  it('skips the delay moving from one tip to another', async () => {
    const [a, b] = tips()
    await a!.trigger('mouseenter')
    await vi.advanceTimersByTimeAsync(150)
    await a!.trigger('mouseleave')
    await vi.advanceTimersByTimeAsync(20)
    await b!.trigger('mouseenter')
    await vi.advanceTimersByTimeAsync(0)
    expect(isOpen(b!)).toBe(true)
  })
})
