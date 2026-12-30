import { fileURLToPath, URL } from 'node:url'

import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { licenseNotices } from './build/licenses.ts'
import { pageCopies } from './build/pages.ts'

const licenses = licenseNotices()

/**
 * GeographicLib is CommonJS, so the bundler can't tell that loading it does nothing else and keeps
 * it in the page's bundle, which imports the measuring code but never runs it (the compute worker
 * does). Saying it has no side effects lets the page leave it out.
 */
const pureGeographicLib: Plugin = {
  name: 'squarest-states:pure-geographiclib',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    if (source !== 'geographiclib-geodesic') return null
    const resolved = await this.resolve(source, importer, { ...options, skipSelf: true })
    return resolved && { ...resolved, moduleSideEffects: false }
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue(), vueDevTools(), pureGeographicLib, licenses.main, pageCopies()],
  worker: {
    plugins: () => [licenses.worker],
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
