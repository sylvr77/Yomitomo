import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'watch-extension-files',
      buildStart() {
        for (const file of ['manifest.json', 'contentScript.js']) {
          this.addWatchFile('public/' + file)
        }
      }
    }
  ],
  build: {
    outDir: "dist",
    rollupOptions: {
      input: {
        background: "src/background.ts",
        popup: "src/popup/index.html",
        anki: "src/anki/index.html",
        overlay: "src/overlay/overlay.html"
      },
      output: {
        // Name the bundles so you can refer to them in your manifest and content script
        entryFileNames: chunk => chunk.name === 'background' ? 'background.js' : '[name].bundle.js'
      }
    }
  },
  server: {
    open: "/src/overlay/overlay.html" // Change this to overlay.html
  }
})
