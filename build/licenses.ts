/**
 * Vite plugin writing `third-party-licenses.txt` into the build: the license text of every npm
 * package whose code ends up in the bundle, Vite's own helpers included (MIT and ISC require their notices to ship with the
 * code, and minification strips the license comments). Only packages actually bundled are listed,
 * found from the chunks' modules, the compute worker's included.
 *
 * Use `main` in `plugins` and `worker` in `worker.plugins`. The worker is bundled while the main
 * build transforms its import, so its packages are collected before the main build writes the file.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import type { Plugin } from 'vite'

export const LICENSES_FILE = 'third-party-licenses.txt'

const NODE_MODULES = '/node_modules/'

/**
 * Code Vite adds to the bundle itself (e.g. its modulepreload polyfill) has ids like
 * `\0vite/modulepreload-polyfill.js`, outside node_modules; it's Vite's, under Vite's license.
 */
const VITE_HELPER = /^\0?vite\//
const viteDir = () => dirname(createRequire(import.meta.url).resolve('vite/package.json'))

/** The package directory a bundled module comes from, if it's from node_modules or Vite. */
function packageDir(id: string): string | undefined {
  if (VITE_HELPER.test(id)) return viteDir()
  const path = id.replace(/^\0/, '').split('?')[0]!.replaceAll('\\', '/')
  const i = path.lastIndexOf(NODE_MODULES)
  if (i < 0) return undefined
  const start = i + NODE_MODULES.length
  const parts = path.slice(start).split('/')
  return path.slice(0, start) + parts.slice(0, parts[0]!.startsWith('@') ? 2 : 1).join('/')
}

function notice(dir: string): string {
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'))
  const file = readdirSync(dir).find((f) => /^(licen[cs]e|copying)(\.|$)/i.test(f))
  // Fail the build rather than ship code without its notice.
  if (!file) throw new Error(`No license file in ${dir} (${pkg.name}, ${pkg.license})`)
  // Vite's (and Rollup's) license file goes on to list the dependencies bundled into the tool
  // itself, none of which reach the site; keep only the package's own license.
  const text = readFileSync(join(dir, file), 'utf8')
    .split(/^# Licenses of bundled dependencies/m)[0]!
    .trim()
  return `${pkg.name} ${pkg.version} (${pkg.license})\n${'-'.repeat(72)}\n${text}\n`
}

export function licenseNotices(): { main: Plugin; worker: Plugin } {
  const dirs = new Set<string>()
  const collect = (bundle: Record<string, { type: string; moduleIds?: readonly string[] }>) => {
    for (const out of Object.values(bundle))
      for (const id of out.type === 'chunk' ? (out.moduleIds ?? []) : []) {
        const dir = packageDir(id)
        if (dir) dirs.add(dir)
      }
  }
  return {
    worker: {
      name: 'license-notices:worker',
      apply: 'build',
      generateBundle(_, bundle) {
        collect(bundle)
      },
    },
    main: {
      name: 'license-notices',
      apply: 'build',
      generateBundle(_, bundle) {
        collect(bundle)
        const notices = [...dirs].map(notice).sort((a, b) => a.localeCompare(b))
        this.emitFile({
          type: 'asset',
          fileName: LICENSES_FILE,
          source: `Squarest States includes the following third-party software.\n\n${notices.join('\n\n')}`,
        })
      },
    },
  }
}
