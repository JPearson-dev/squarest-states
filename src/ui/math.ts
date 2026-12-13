/** Formulas rendered with KaTeX: HTML for the eye plus MathML for screen readers. */
import katex from 'katex'
import 'katex/dist/katex.min.css'

const cache = new Map<string, string>()

/** HTML for a LaTeX formula, as a display (block) equation unless `inline`. */
export function renderMath(tex: string, inline = false): string {
  const key = `${inline ? 'i' : 'd'}:${tex}`
  let html = cache.get(key)
  if (html === undefined) {
    html = katex.renderToString(tex, { displayMode: !inline, throwOnError: true })
    cache.set(key, html)
  }
  return html
}
