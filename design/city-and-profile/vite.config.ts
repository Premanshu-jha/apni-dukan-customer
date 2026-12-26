import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
/** The designs' own page: the app's real styles, components, icons, logo and words (../../src), with made-up salons. Never deployed. */
export default defineConfig({
  root: __dirname, publicDir: resolve(__dirname, '../../public'), envDir: resolve(__dirname, '../..'),
  plugins: [react(), tailwindcss()],
  build: { outDir: process.env.DESIGN_OUT ?? '/tmp/clozest-design', emptyOutDir: true, assetsInlineLimit: 0 },
  server: { fs: { allow: [resolve(__dirname, '../..')] } },
})
