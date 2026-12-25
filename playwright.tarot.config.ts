import { defineConfig } from '@playwright/test'
import path from 'node:path'
import { tarotTableEnabled } from './src/lib/tarot/table/flag'

// The tarot table on a phone-sized screen, or the older page with TAROT_TABLE=off:
//   npm run test:e2e:tarot:table · npm run test:e2e:tarot:table:off
// The webServer inherits the flag from this process. Each position gets its own port so a reused
// server never serves the other one. With PLAYWRIGHT_BASE_URL the running server is used as it is.
const on = tarotTableEnabled()
const port = on ? 3008 : 3007
const baseURL = process.env.PLAYWRIGHT_BASE_URL || `http://localhost:${port}`
const mockedFontResponses = path.join(process.cwd(), 'tests', 'playwright', 'google-fonts-mock.js')
const distDir = process.env.NEXT_DIST_DIR || 'tmp/.next-playwright-tarot'

export default defineConfig({
  testDir: './e2e',
  outputDir: 'tmp/test-results/tarot-table',
  testMatch: ['tarot-table.spec.ts'],
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  timeout: 180000,
  expect: { timeout: 40000 },
  reporter: [['list']],
  use: {
    baseURL,
    trace: 'off',
    video: 'off',
    screenshot: 'only-on-failure',
    navigationTimeout: 120000,
    actionTimeout: 40000,
    launchOptions: { args: ['--disable-dev-shm-usage', '--no-sandbox'] },
  },
  projects: [{ name: 'chromium', use: { browserName: 'chromium' } }],
  ...(!process.env.PLAYWRIGHT_BASE_URL && {
    webServer: {
      command: `cross-env NEXT_DIST_DIR=${distDir} NEXT_FONT_GOOGLE_MOCKED_RESPONSES="${mockedFontResponses}" npx next dev --webpack --port ${port}`,
      url: baseURL,
      reuseExistingServer: true,
      timeout: 600 * 1000,
      stdout: 'pipe' as const,
      stderr: 'pipe' as const,
    },
  }),
})
