import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwind from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'
const r = (p: string) => fileURLToPath(new URL(p, import.meta.url))
export default defineConfig({
  root: r('src/renderer'), base: './', plugins: [react(), tailwind()],
  resolve: { alias: { '@shared': r('src/shared'), '@': r('src/renderer') } },
  build: { outDir: r('dist/renderer'), emptyOutDir: true, target: 'chrome140', chunkSizeWarningLimit: 2500 }
})
