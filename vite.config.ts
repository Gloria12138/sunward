import { readFileSync, readdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
// Serve the worker and its exact language packs from this app, including in offline deployments.
function ocrFiles(): Plugin {
  const files = new Map<string, string>()
  function include(moduleFile: string, name = moduleFile.split('/').at(-1)!) {
    files.set('assets/ocr/' + name, resolve('node_modules', moduleFile))
  }
  for (const folder of ['cmaps', 'standard_fonts']) {
    for (const name of readdirSync('node_modules/pdfjs-dist/' + folder))
      files.set('assets/pdf/' + folder + '/' + name, resolve('node_modules/pdfjs-dist', folder, name))
  }
  include('tesseract.js/dist/worker.min.js')
  include('tesseract.js/dist/worker.min.js.LICENSE.txt')
  include('tesseract.js/LICENSE.md', 'LICENSE.txt')
  include('tesseract.js-core/LICENSE', 'core-LICENSE.txt')
  for (const variant of ['lstm', 'simd-lstm'])
    include('tesseract.js-core/tesseract-core-' + variant + '.wasm.js')
  for (const lang of ['chi_sim', 'eng'])
    include('@tesseract.js-data/' + lang + '/4.0.0_best_int/' + lang + '.traineddata.gz')
  return {
    name: 'sunward-ocr',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const file = files.get(req.url?.split('?')[0].slice(1) ?? '')
        if (!file) return next()
        res.setHeader(
          'Content-Type',
          file.endsWith('.js') ? 'text/javascript' : file.endsWith('.gz') ? 'application/gzip' : 'text/plain',
        )
        res.end(readFileSync(file))
      })
    },
    generateBundle() {
      for (const [fileName, path] of files)
        this.emitFile({ type: 'asset', fileName, source: readFileSync(path) })
    },
  }
}
export default defineConfig({
  plugins: [react(), tailwindcss(), ocrFiles()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('dnd-kit')) return 'drag'
            if (id.includes('luxon')) return 'calendar'
            if (id.includes('radix-ui')) return 'dialogs'
            if (id.includes('react-dom') || id.includes('/react/')) return 'react'
          }
        },
      },
    },
  },
  server: { proxy: { '/api': 'http://127.0.0.1:4317' } },
})
