/** Formulas rendered with KaTeX: HTML for the eye plus MathML for screen readers. */
import katex from 'katex'
import 'katex/dist/katex.min.css'
// Copying selected math gives its LaTeX source ($…$) rather than jumbled pieces of the layout.
import 'katex/contrib/copy-tex'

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

/**
 * Splits text with `$…$` math into text and math segments, for tips that mix the two. Text
 * outside the dollars stays plain (escaped when shown); math is LaTeX for `renderMath`.
 */
export function mathSegments(text: string): { text: string; math: boolean }[] {
  return text
    .split('$')
    .map((t, i) => ({ text: t, math: i % 2 === 1 }))
    .filter((s) => s.text !== '')
}

/** A number for LaTeX: commas grouped so they don't get a list's space after them. */
export const texNumber = (s: string) => s.replace(/,/g, '{,}')
