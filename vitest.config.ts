import path from 'node:path'
import { compileLocale } from '@fairgarden/localization'
import { defineConfig, type TestProjectInlineConfiguration } from 'vitest/config'
import { MOMENTS } from './test/helpers/clock.ts'
import { Dealt } from './test/parts/dealt.ts'

/** What the Next.js plugin's loader does with a message file: an email's words are in one. */
const fluent = {
  name: 'fluent',
  enforce: 'pre' as const,
  transform: (code: string, id: string) =>
    id.endsWith('.ftl') ? { code: `export default ${JSON.stringify(compileLocale(code, id).compiled)}`, map: null } : undefined,
}

/** What goes by the day, the month and the year: on each of the days there are for it, and never on today's. */
const DATED = [
  'after-meeting', 'anything', 'asked', 'decisions', 'late', 'notice-times', 'over-midnight', 'places', 'referrals',
  'scheduled-notice', 'scheduling', 'season', 'which-place', 'year', 'year-agenda', 'year-live', 'year-planning',
].map(name => `test/${name}.test.ts`)

// Unit tests: test/**/*.test.ts. The browser tests are Playwright's, in e2e/.
const project = (test: TestProjectInlineConfiguration['test']): TestProjectInlineConfiguration => ({
  plugins: [fluent],
  resolve: {
    alias: { '@fairgarden/meetings': path.resolve(import.meta.dirname) },
  },
  test: {
    // Never the development database, whatever a test gets wrong.
    setupFiles: ['test/helpers/isolate.ts'],
    environment: 'node',
    // Transformed, as in a distribution, where it is the workspace's source:
    // its published build imports `next/link` without an extension, which
    // Node's own ESM resolution cannot find. The design system's is the same,
    // which an email is made of. And the policy, so that a test that loads the
    // app anew, as another release of it, has that anew as well.
    server: { deps: { inline: ['@fairgarden/monolith', '@fairgarden/design', '@fairgarden/policy'] } },
    // Each file gets its own process, so its own database and config.
    pool: 'forks',
    // For what hangs, and not for what is slow, as on a computer that has
    // other things to do.
    testTimeout: 60_000,
    hookTimeout: 60_000,
    ...test,
  },
})

const all = ['test/**/*.test.ts']

export default defineConfig({
  test: {
    sequence: { sequencer: Dealt },
    // With a TEST_NOW of your own, everything is on that day.
    projects: process.env.TEST_NOW
      ? [project({ name: process.env.TEST_NOW, include: all })]
      : [
          project({ name: 'meetings', include: all, exclude: DATED }),
          ...Object.entries(MOMENTS).map(([name, { at, zone }]) => project({ name, include: DATED, env: { TEST_NOW: at, TZ: zone } })),
        ],
  },
})
