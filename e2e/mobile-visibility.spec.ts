import { test, expect } from '@playwright/test'

/**
 * Small-phone viewport visibility regressions.
 *
 * The default `mobile.spec.ts` only checks that `body` renders. These tests
 * assert that specific UI controls actually fit inside the visible
 * viewport on the smallest realistic phones.
 *
 * Runs under TWO Playwright projects:
 *  - `mobile-visibility`: iPhone SE (375x667), smallest mainstream iOS
 *  - `narrow-viewport`:   Galaxy Z Fold outer screen (280x653)
 * Both projects exercise the same assertions, so a regression that
 * only shows up on the narrowest screens is also caught.
 */

test.describe('Main page — controls reachable on small phones', () => {
  test('the menu button and every band can be reached', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const viewport = page.viewportSize()!

    const menu = page.getByRole('button', { name: /메뉴 열기|Open menu/i })
    await expect(menu).toBeVisible()
    const box = (await menu.boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height)

    const bands = page.locator('main nav a')
    expect(await bands.count()).toBeGreaterThanOrEqual(4)
    // The first band, with what to do in it, is on the screen without a scroll.
    await expect(bands.first()).toBeInViewport({ ratio: 1 })
    for (const band of await bands.all()) {
      await band.scrollIntoViewIfNeeded()
      const one = (await band.boundingBox())!
      expect(one.height).toBeGreaterThanOrEqual(44)
      expect(one.x).toBeGreaterThanOrEqual(0)
      expect(one.x + one.width).toBeLessThanOrEqual(viewport.width + 1)
    }
  })

  test('a birthday on this phone shows the second face, with a way to change and remove it', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      try {
        window.localStorage.setItem(
          'destinypal:birthInfo:v1',
          JSON.stringify({
            birthDate: '1990-05-15',
            birthTime: '14:30',
            gender: 'female',
            city: 'New York',
            latitude: 40.7128,
            longitude: -74.006,
            timeZone: 'America/New_York',
            savedAt: '2026-12-01T00:00:00.000Z',
          })
        )
      } catch {
        /* storage blocked: the test below then fails on the face */
      }
    })
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('[data-face]')).toHaveAttribute('data-face', 'back')
    await expect(page.getByRole('button', { name: /Change|바꾸기/ })).toBeVisible()
    await expect(page.getByRole('button', { name: /Remove|지우기/ })).toBeVisible()
    await expect(page.locator('main nav a').first()).toHaveAttribute('href', /date=1990-05-15/)
  })

  test('no horizontal overflow at iPhone SE width', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const bodyWidth = await page.evaluate(() => document.body.scrollWidth)
    const viewportWidth = await page.evaluate(() => window.innerWidth)
    expect(bodyWidth).toBeLessThanOrEqual(viewportWidth + 1)
  })
})

test.describe('Main page — landscape short viewport', () => {
  test('the last band can be reached in landscape', async ({ page }) => {
    await page.setViewportSize({ width: 667, height: 375 })
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const last = page.locator('main nav a').last()
    await last.scrollIntoViewIfNeeded()
    await expect(last).toBeInViewport()
  })
})
