/**
 * Fortune calendar — the previous screen, shown only with the kill switch CALENDAR_V2=off.
 *
 * The old version of this file drove a birth-year form and a /api/calendar?year= response that
 * no longer exist, so it could not pass against the app. It now covers what ships today with the
 * flag off: the birth gate for guests, the sample page (/calendar/preview) with its month of days,
 * a birth-query visit, and the day route's input checks. With the flag on these tests skip and
 * e2e/calendar-v2.spec.ts covers the new screen.
 *
 * Run: npm run test:e2e:calendar:off   (npm run test:e2e:calendar for the new screen, the default)
 * Synthetic people only. No database needed (calendar caches fail soft).
 */
import { test, expect, type Page } from '@playwright/test'

// On unless the kill switch is set (src/lib/config/calendarV2.ts).
const V2 = !['off', '0', 'false'].includes((process.env.CALENDAR_V2 ?? '').trim().toLowerCase())

const US_QUERY =
  'date=1991-04-18&time=08:20&gender=female&lat=41.8781&lng=-87.6298&tz=America/Chicago'

function todayIn(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())
}

async function prepare(page: Page) {
  await page.route('**/api/auth/session', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: 'null' })
  )
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort())
}

const dayButtons = (page: Page) => page.getByRole('button', { name: /^View day \d+$/ })

test.describe('Fortune calendar (CALENDAR_V2 off)', () => {
  test.skip(V2, 'CALENDAR_V2 is on for this server — see e2e/calendar-v2.spec.ts')

  test('a guest without birth details gets the birth gate, not a sample reading', async ({
    page,
  }) => {
    await prepare(page)
    await page.goto('/calendar', { waitUntil: 'domcontentloaded' })
    await expect(
      page.getByRole('heading', { name: 'Your good and take-it-easy days this month' })
    ).toBeVisible({ timeout: 60_000 })
    await expect(dayButtons(page)).toHaveCount(0)
  })

  test('the sample page shows a month of days', async ({ page }) => {
    await prepare(page)
    await page.goto('/calendar/preview', { waitUntil: 'domcontentloaded' })
    await expect(dayButtons(page).first()).toBeVisible({ timeout: 60_000 })
    const count = await dayButtons(page).count()
    expect(count).toBeGreaterThanOrEqual(28)
    expect(count).toBeLessThanOrEqual(31)
    await expect(page.locator('body')).toContainText('Sample')
  })

  test('tapping a day selects it', async ({ page }) => {
    await prepare(page)
    await page.goto('/calendar/preview', { waitUntil: 'domcontentloaded' })
    const day = page.getByRole('button', { name: 'View day 2', exact: true })
    await expect(day).toBeVisible({ timeout: 60_000 })
    // The days are part of the first HTML, so they can be seen before the page reacts to a tap.
    await expect(async () => {
      await day.click()
      await expect(day).toHaveAttribute('aria-pressed', 'true', { timeout: 1_000 })
    }).toPass({ timeout: 30_000 })
  })

  test('a birth query draws that person without a login', async ({ page }) => {
    await prepare(page)
    await page.goto(`/calendar?${US_QUERY}`, { waitUntil: 'domcontentloaded' })
    await expect(dayButtons(page).first()).toBeVisible({ timeout: 60_000 })
  })

  test('no sideways scroll on a small phone', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 })
    await prepare(page)
    await page.goto('/calendar/preview', { waitUntil: 'domcontentloaded' })
    await expect(dayButtons(page).first()).toBeVisible({ timeout: 60_000 })
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })

  test('GET /api/calendar/day checks its input', async ({ request }) => {
    const bad = await request.get(`/api/calendar/day?day=2026-02-31&${US_QUERY}`)
    expect(bad.status()).toBe(422)
    const anon = await request.get(`/api/calendar/day?day=${todayIn('America/Chicago')}`)
    expect(anon.status()).toBe(401)
    const ok = await request.get(`/api/calendar/day?day=${todayIn('America/Chicago')}&${US_QUERY}`)
    expect(ok.status()).toBe(200)
  })
})
