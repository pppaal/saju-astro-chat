import { defineConfig, devices } from '@playwright/test'
import path from 'node:path'

// The new screen is on by default (e2e/calendar-v2.spec.ts); CALENDAR_V2=off (or 0/false), the
// kill switch, runs the old one (e2e/calendar-flow.spec.ts). The webServer inherits the flag from
// this process. Each mode gets its own port so a reused server never serves the other mode.
const calendarV2 = !['off', '0', 'false'].includes(
  (process.env.CALENDAR_V2 ?? '').trim().toLowerCase()
)
const port = calendarV2 ? 3006 : 3005
const baseURL = process.env.PLAYWRIGHT_BASE_URL || `http://localhost:${port}`
const mockedFontResponses = path.join(process.cwd(), 'tests', 'playwright', 'google-fonts-mock.js')
const distDir = process.env.NEXT_DIST_DIR || 'tmp/.next-playwright-calendar'

export default defineConfig({
  testDir: './e2e',
  outputDir: 'tmp/test-results/calendar',
  testMatch: [
    'calendar-flow.spec.ts',
    'calendar-v2.spec.ts',
    'calendar-check.spec.ts',
    'calendar-plain-words.spec.ts',
  ],
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  timeout: 90000,
  expect: {
    timeout: 15000,
  },
  reporter: [
    ['html', { open: 'never', outputFolder: 'tmp/playwright-report/calendar' }],
    ['list'],
    ['json', { outputFile: 'tmp/test-results/calendar/calendar-results.json' }],
  ],
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    navigationTimeout: 120000,
    actionTimeout: 20000,
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        launchOptions: {
          args: ['--disable-dev-shm-usage', '--no-sandbox', '--disable-setuid-sandbox'],
        },
      },
    },
  ],
  ...(process.env.PLAYWRIGHT_SKIP_WEBSERVER !== 'true' && {
    webServer: {
      command: `cross-env NEXT_DIST_DIR=${distDir} NEXT_FONT_GOOGLE_MOCKED_RESPONSES="${mockedFontResponses}" DEMO_TOKEN=demo-test-token SUPPORT_EMAIL=support@destinypal.com npx next dev --webpack --port ${port}`,
      url: baseURL,
      reuseExistingServer: true,
      timeout: 600 * 1000,
      stdout: 'pipe',
      stderr: 'pipe',
    },
  }),
})
