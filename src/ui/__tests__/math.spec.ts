import { describe, expect, it } from 'vitest'
import { defaultParams, METRICS, metricFormula } from '@/lib'
import { renderMath } from '../math'

describe('renderMath', () => {
  it.each(
    METRICS.map((m) => [
      m.id,
      metricFormula(m, { projection: 'geodesic', values: defaultParams(m) }),
    ]),
  )("renders %s's formula", (_, formula) => {
    expect(formula).toBeDefined()
    const html = renderMath(formula!)
    expect(html).toContain('katex-display')
    // MathML for screen readers.
    expect(html).toContain('<math')
  })

  it.each(
    METRICS.flatMap((m) =>
      m.params.flatMap((p) =>
        p.kind === 'choice'
          ? p.options.flatMap((o) => (o.formula ? [[o.value, o.formula]] : []))
          : [],
      ),
    ),
  )("renders the %s option's formula", (_, formula) => {
    expect(renderMath(formula!)).toContain('katex-display')
  })

  it("shows the diagonal test's average only when scored by it", () => {
    const m = METRICS.find((m) => m.id === 'diagonal-test')!
    const at = (diagonalScore: string) =>
      metricFormula(m, { projection: 'geodesic', values: { diagonalScore } })
    expect(at('average')).toContain('crossing')
    expect(at('lengths')).toBeUndefined()
  })

  it('throws on bad LaTeX rather than showing it raw', () => {
    expect(() => renderMath(String.raw`\frac{1}`)).toThrow()
  })
})
