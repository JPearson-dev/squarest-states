import { fileURLToPath, URL } from 'node:url'

import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import { licenseNotices } from './build/licenses.ts'
import { pageCopies } from './build/pages.ts'

const licenses = licenseNotices()

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue(), vueDevTools(), licenses.main, pageCopies()],
  worker: {
    plugins: () => [licenses.worker],
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
