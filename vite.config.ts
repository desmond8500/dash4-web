/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: { '@': decodeURIComponent(new URL('./src', import.meta.url).pathname) },
  },
  server: { port: 5173 },
  test: {
    environment: 'jsdom',
    // Les parcours dans un navigateur se lancent avec `npm run test:e2e`
    exclude: ['tests/e2e/**', 'node_modules/**'],
  },
})
