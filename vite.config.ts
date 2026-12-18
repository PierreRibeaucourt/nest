/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import native from './native-version.json' with { type: 'json' }

/**
 * Numéro de cette construction de l'interface : l'app installée le compare à celui de
 * update.json pour savoir s'il y a plus récent (voir src/lib/updater.ts).
 */
const BUILD = Number(process.env.NEST_BUILD ?? Math.floor(Date.now() / 1000))
const VERSION = `${process.env.npm_package_version ?? '0'}${process.env.GITHUB_SHA ? ` · ${process.env.GITHUB_SHA.slice(0, 7)}` : ''}`

export default defineConfig({
  // Chemins relatifs : le même paquet sert sur GitHub Pages (/nest/) et dans l'app Android (/).
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(VERSION),
    __BUILD__: JSON.stringify(BUILD),
    __NATIVE__: JSON.stringify(native.code),
  },
  plugins: [
    react(),
    tailwindcss(),
    {
      // Le numéro de cette construction, pour scripts/make-update.mjs.
      name: 'nest-build-number',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'build.json', source: JSON.stringify({ build: BUILD, native: native.code }) })
      },
    },
  ],
  build: { chunkSizeWarningLimit: 900 },
  test: {
    include: ['src/**/*.test.ts'],
  },
})
