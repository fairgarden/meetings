import { defineConfig, devices } from '@playwright/test'

/**
 * Browser tests, run against a production build, with one stand-in for the id
 * service and for the apps beside it (e2e/mock-id.ts). Nothing outside this
 * repository is needed: `pnpm test:e2e`.
 */

const MEETINGS = 'http://localhost:3160'
const MOCK_ID = 'http://localhost:3161'

export default defineConfig({
  testDir: 'e2e',
  workers: 4,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  // A meeting goes through many presses, and four of them are held at once here.
  timeout: 90_000,
  expect: { timeout: 8_000 },
  // What isn't there to be pressed is said by its name, long before the test is out of time.
  use: { baseURL: MEETINGS, trace: 'retain-on-failure', actionTimeout: 20_000 },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: [
    {
      command: 'node e2e/mock-id.ts',
      url: `${MOCK_ID}/health`,
      env: { MOCK_ID_PORT: '3161', MEETINGS_URL: MEETINGS },
      reuseExistingServer: !process.env.CI,
    },
    {
      command: 'node e2e/serve.ts',
      url: MEETINGS,
      timeout: 300_000,
      reuseExistingServer: !process.env.CI,
      env: {
        // One tenant, so nothing has a tenant in its path.
        FG_TENANT: 'localhost',
        // What it goes by, built in: the id service here would say something else.
        FG_BRAND_DIR: 'e2e/brand',
        FG_MEETINGS_ID_URL: MOCK_ID,
        FG_MEETINGS_URL: MEETINGS,
        FG_MEETINGS_SECRET: 'e2e-session-secret',
        FG_MEETINGS_MEMBERS_URL: `${MOCK_ID}/members`,
        FG_MEETINGS_PROCEDURE_URL: `${MOCK_ID}/procedure`,
        FG_MEETINGS_DELIVERY_URL: `${MOCK_ID}/delivery`,
        FG_MEETINGS_DATA_DIR: 'e2e/.data',
        FG_MEETINGS_EMBEDDED_DATABASE_PORT: '54450',
        FG_MEETINGS_EMBEDDED_S3_PORT: '54451',
      },
    },
  ],
})
