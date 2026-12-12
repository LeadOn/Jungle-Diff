import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

/**
 * Unit tests of the pure helpers (`app/utils`, `server/utils`), run by Node without Nuxt: the aliases are the
 * only part of Nuxt's resolution they need. The Playwright suite (`tests/*.spec.ts`) is apart.
 */
export default defineConfig({
  resolve: {
    alias: {
      '~': fileURLToPath(new URL('./app', import.meta.url)),
      '#shared': fileURLToPath(new URL('./shared', import.meta.url)),
    },
  },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
  },
})
