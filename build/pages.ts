/**
 * Vite plugin giving each page of the site its own copy of `index.html` (`states/index.html`,
 * `states/ohio/index.html`, `rankings/box-fill/albers/land/index.html`, …), so its URL loads the app directly: GitHub Pages has no fallback to
 * `index.html`. Each copy gets its page's title, as `routeTitle` in `src/ui/routes.ts` sets it once
 * the app runs. A `404.html` copy lets the app show its own "not found" page for other paths.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import type { Plugin } from 'vite'
import { STATES, stateSlug } from '../src/lib/states.ts'
import type { MetricId } from '../src/lib/types.ts'
import { METRIC_NAMES } from '../src/lib/metricNames.ts'
import { PROJECTIONS } from '../src/lib/projections.ts'
import { BOUNDARY_SETS, DEFAULT_BOUNDARY } from '../src/lib/boundaries/source.ts'
import { BOUNDARY_SLUGS, METRIC_SLUGS, PROJECTION_SLUGS } from '../src/ui/publicNames.ts'

const SITE = 'Squarest States'

/** Each page's path under the output directory and its title. */
const PAGES: { path: string; title: string }[] = [
  { path: 'states/index.html', title: `States · ${SITE}` },
  ...STATES.map((s) => ({
    path: `states/${stateSlug(s)}/index.html`,
    title: `${s.name} · ${SITE}`,
  })),
  // The ranking page at each metric, projection and boundary set; `rankings/` and the first parts
  // alone load the page, which moves to its full path.
  { path: 'rankings/index.html', title: SITE },
  ...(Object.keys(METRIC_NAMES) as MetricId[]).flatMap((id) => [
    { path: `rankings/${METRIC_SLUGS[id]}/index.html`, title: SITE },
    ...PROJECTIONS.flatMap((p) => {
      const dir = `rankings/${METRIC_SLUGS[id]}/${PROJECTION_SLUGS[p.id]}`
      return [
        { path: `${dir}/index.html`, title: SITE },
        ...BOUNDARY_SETS.map((b) => ({
          path: `${dir}/${BOUNDARY_SLUGS[b.id]}/index.html`,
          // As `rankingsTitle` in src/ui/routes.ts, which the build can't import.
          title: [METRIC_NAMES[id], p.name, b.id === DEFAULT_BOUNDARY ? '' : b.name, SITE]
            .filter(Boolean)
            .join(' · '),
        })),
      ]
    }),
  ]),
  { path: '404.html', title: `Page not found · ${SITE}` },
]

export function pageCopies(): Plugin {
  let outDir = 'dist'
  return {
    name: 'squarest-states:page-copies',
    apply: 'build',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir)
    },
    writeBundle() {
      const html = readFileSync(join(outDir, 'index.html'), 'utf8')
      if (!html.includes(`<title>${SITE}</title>`))
        throw new Error(`index.html has no <title>${SITE}</title> to replace`)
      for (const page of PAGES) {
        const file = join(outDir, page.path)
        mkdirSync(dirname(file), { recursive: true })
        writeFileSync(file, html.replace(`<title>${SITE}</title>`, `<title>${page.title}</title>`))
      }
    },
  }
}
