import { describe, expect, it } from 'vitest'
import { sideLegend } from '../sideLegend'

const gap = { line: '', side: '', gap: '', area: 1, outward: [0, 1] as [number, number] }
const text = (parts: ReturnType<typeof sideLegend>) => parts.map((p) => p.text).join('')

describe('sideLegend', () => {
  it('names groups by direction, with tips on the terms', () => {
    const parts = sideLegend({
      sides: [
        { kind: 'parallel', direction: 'ew' },
        { kind: 'meridian', direction: 'ns' },
        { kind: 'parallel', direction: 'ew' },
        { kind: 'meridian', direction: 'ns' },
      ],
      geodesics: [gap, gap],
    })
    expect(text(parts)).toBe(
      'N–S sides: meridians (geodesics) · E–W sides: parallels (constant latitude). Thin lines show the geodesic between the ends of each side that isn’t one.',
    )
    expect(parts.find((p) => p.text === 'geodesics')?.title).toMatch(/^The shortest path/)
  })

  it('says "All sides" for one kind, and describes a wedge’s single curved side', () => {
    expect(
      text(
        sideLegend({ sides: Array(4).fill({ kind: 'geodesic', direction: 'ns' }), geodesics: [] }),
      ),
    ).toBe('All sides: geodesics.')
    const wedge = sideLegend({
      sides: [
        { kind: 'pole-meridian', direction: 'ns' },
        { kind: 'pole-circle', direction: 'ew' },
        { kind: 'pole-meridian', direction: 'ew' },
      ],
      geodesics: [gap],
    })
    expect(text(wedge)).toBe(
      '2 sides: geodesics through the moved pole · E–W side: a circle around the moved pole. A thin line shows the geodesic between the ends of the side that isn’t one.',
    )
  })
})
