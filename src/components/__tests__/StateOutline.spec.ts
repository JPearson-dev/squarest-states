import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import type { MultiPolygon } from 'geojson'
import { computeMetric, drawState, type StateDrawing } from '@/lib'
import { rewindForD3 } from '@/lib/boundaries/normalize'
import StateOutline from '../StateOutline.vue'

/** A 2° × 1° state at 40°N: its 3D lat/long box has two parallels, so two geodesics. */
const geometry: MultiPolygon = rewindForD3({
  type: 'MultiPolygon',
  coordinates: [
    [
      [
        [-100, 40],
        [-98, 40],
        [-98, 41],
        [-100, 41],
        [-100, 40],
      ],
    ],
  ],
})
const drawing = (): StateDrawing => {
  const state = { state: { code: 'XX', name: 'Test' }, geometry, landArea: 0, waterArea: 0 }
  const ctx = { projection: 'geodesic' as const, projectionParams: {}, params: {} }
  const [r] = computeMetric('bbox-fill', [state], ctx)
  return drawState(geometry, r!, 'geodesic', {}, { angles: true, sides: true })
}

const mounted: { unmount(): void }[] = []
const mountOutline = (props: Record<string, unknown> = {}) => {
  const w = mount(StateOutline, {
    props: { drawing: drawing(), label: 'Outline of Test', units: 'us', ...props },
    attachTo: document.body,
  })
  mounted.push(w)
  return w
}
const touch = { pointerType: 'touch' }

describe('StateOutline', () => {
  beforeAll(() => {
    // jsdom doesn't lay out text; angle labels measure theirs.
    Object.assign(SVGElement.prototype, { getComputedTextLength: () => 10 })
  })
  afterEach(() => mounted.splice(0).forEach((w) => w.unmount()))

  it('is a labelled group whose parts are reachable and named', async () => {
    const w = mountOutline()
    await nextTick() // angle labels are measured once drawn
    const svg = w.find('svg')
    expect(svg.attributes('role')).toBe('group')
    expect(svg.attributes('aria-label')).toBe('Outline of Test')
    const gaps = w.findAll('.geodesic')
    expect(gaps).toHaveLength(2)
    for (const g of gaps) {
      expect(g.attributes('tabindex')).toBe('0')
      expect(g.attributes('aria-label')).toMatch(/^Gap between this side and the geodesic: /)
    }
    const angles = w.findAll('.hits rect[tabindex]')
    expect(angles).toHaveLength(4)
    expect(angles[0]!.attributes('aria-label')).toBe('Corner angle 90.000° on the globe')
    // Shown text that the named parts already cover is hidden from screen readers.
    const shown = w.findAll('.angles > g:not(.hits)')
    expect(shown).toHaveLength(4)
    for (const g of shown) expect(g.attributes('aria-hidden')).toBe('true')
  })

  it('is decorative without a label, with nothing to tab to', () => {
    const w = mountOutline({ label: undefined, compact: true, units: undefined })
    expect(w.find('svg').attributes('aria-hidden')).toBe('true')
    expect(w.find('[tabindex]').exists()).toBe(false)
  })

  it('toggles a tip with taps, and closes it on a tap elsewhere', async () => {
    const w = mountOutline()
    const gap = w.findAll('.geodesic')[0]!
    const tap = async (el: typeof gap) => {
      await el.trigger('pointerdown', touch)
      await el.trigger('click')
    }
    await tap(gap)
    expect(document.querySelector('.gap-tip')?.textContent).toMatch(/^Gap between/)
    expect(gap.classes()).toContain('active')
    await tap(gap)
    expect(document.querySelector('.gap-tip')).toBeNull()
    await tap(gap)
    await w.find('use.state').trigger('pointerdown', touch)
    expect(document.querySelector('.gap-tip')).toBeNull()
  })

  it('ignores the hover events that come with a tap', async () => {
    const w = mountOutline()
    const gap = w.findAll('.geodesic')[0]!
    await gap.trigger('pointermove', { ...touch, clientX: 5, clientY: 5 })
    expect(document.querySelector('.gap-tip')).toBeNull()
    await gap.trigger('pointermove', { pointerType: 'mouse', clientX: 5, clientY: 5 })
    expect(document.querySelector('.gap-tip')).not.toBeNull()
  })

  it('opens an angle label on a tap, and closes it on a tap elsewhere', async () => {
    const w = mountOutline()
    await nextTick()
    const expanded = () => w.findAll('.hits rect:not([tabindex])').length
    const label = w.findAll('.hits rect[tabindex]')[0]!
    await label.trigger('pointerdown', touch)
    await label.trigger('click')
    expect(expanded()).toBe(1)
    await w.find('use.state').trigger('pointerdown', touch)
    expect(expanded()).toBe(0)
  })

  it('clears a tip when the drawing changes under it', async () => {
    const w = mountOutline()
    await w.findAll('.geodesic')[0]!.trigger('pointermove', { clientX: 5, clientY: 5 })
    expect(document.querySelector('.gap-tip')).not.toBeNull()
    await w.setProps({ drawing: drawing() })
    expect(document.querySelector('.gap-tip')).toBeNull()
  })
})
