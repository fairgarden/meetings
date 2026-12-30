import path from 'node:path'
import { compileLocale } from '@fairgarden/localization'
import { defineConfig } from 'vitest/config'

/** What the Next.js plugin's loader does with a message file: an email's words are in one. */
const fluent = {
  name: 'fluent',
  enforce: 'pre' as const,
  transform: (code: string, id: string) =>
    id.endsWith('.ftl') ? { code: `export default ${JSON.stringify(compileLocale(code, id).compiled)}`, map: null } : undefined,
}

// Unit tests: test/**/*.test.ts. The browser tests are Playwright's, in e2e/.
export default defineConfig({
  plugins: [fluent],
  resolve: {
    alias: { '@fairgarden/meetings': path.resolve(import.meta.dirname) },
  },
  test: {
    include: ['test/**/*.test.ts'],
    // Never the development database, whatever a test gets wrong.
    setupFiles: ['test/helpers/isolate.ts'],
    environment: 'node',
    // Transformed, as in a distribution, where it is the workspace's source:
    // its published build imports `next/link` without an extension, which
    // Node's own ESM resolution cannot find. The design system's is the same,
    // which an email is made of.
    server: { deps: { inline: ['@fairgarden/monolith', '@fairgarden/design'] } },
    // Each file gets its own process, so its own database and config.
    pool: 'forks',
    testTimeout: 20_000,
    hookTimeout: 30_000,
  },
})
