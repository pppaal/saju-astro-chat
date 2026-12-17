import { test, expect } from '@playwright/test'

/**
 * Small-phone viewport visibility regressions.
 *
 * The default `mobile.spec.ts` only checks that `body` renders — it
 * passes even when the chat bar is positioned off-screen. These tests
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
  test('top bar and chat bar are both inside the viewport', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })

    const viewport = page.viewportSize()!

    // The hamburger button in the top bar must be tappable at the top.
    const hamburger = page.getByRole('button', { name: /메뉴 열기|Open menu/i })
    await expect(hamburger).toBeVisible()
    const topBox = await hamburger.boundingBox()
    expect(topBox).not.toBeNull()
    expect(topBox!.y).toBeGreaterThanOrEqual(0)
    expect(topBox!.y + topBox!.height).toBeLessThanOrEqual(viewport.height)

    // The chat textarea — the main CTA — must be inside the viewport,
    // not clipped at the bottom. This is the regression we hit on
    // smaller phones when the home was hard-locked to 100dvh.
    const textarea = page.locator('textarea').first()
    await expect(textarea).toBeVisible()
    const chatBox = await textarea.boundingBox()
    expect(chatBox).not.toBeNull()
    expect(chatBox!.y + chatBox!.height).toBeLessThanOrEqual(viewport.height + 1)
  })

  test('service chips and send button are reachable', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })

    const viewport = page.viewportSize()!

    // The send button (round arrow) lives in the bottom-right of the
    // chat bar. If the chat bar is clipped, this gets cut off entirely.
    // The home composer labels it "운명 상담사에게 질문하기" / "Ask the destiny
    // counselor" (it navigates to the counselor), so the old /보내기|Send/
    // regex never matched it (element not found) — match those labels too.
    const send = page.getByRole('button', { name: /보내기|Send|질문하기|counselor/i })
    await expect(send).toBeVisible()
    const sendBox = await send.boundingBox()
    expect(sendBox).not.toBeNull()
    expect(sendBox!.y + sendBox!.height).toBeLessThanOrEqual(viewport.height + 1)
    expect(sendBox!.x + sendBox!.width).toBeLessThanOrEqual(viewport.width + 1)
  })

  // A first-time visitor (cookie banner up) types a question and taps the send arrow.
  // On touch screens the bottom cards step aside while the user types. They used to come
  // back the moment the tap blurred the textarea (mousedown), land on top of the send
  // button, and take the first tap's click (on Android the first tap did nothing).
  test('one tap on send works while typing above the cookie banner', async ({ page }) => {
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
        /* storage blocked — the test below then fails loudly on the URL */
      }
    })
    await page.goto('/', { waitUntil: 'domcontentloaded' })

    const banner = page.locator('[data-bottom-card="consent"]')
    await expect(banner).toBeVisible()
    const textarea = page.locator('[data-bottom-composer] textarea')
    await textarea.tap()
    await page.keyboard.type('Will I change jobs next year?')
    // While typing on a touch screen the banner steps aside.
    await expect(banner).toBeHidden()

    // Android keyboard: the layout viewport shrinks to the space above it.
    const viewport = page.viewportSize()!
    await page.setViewportSize({
      width: viewport.width,
      height: Math.round(viewport.height * 0.55),
    })

    const send = page.getByRole('button', { name: /질문하기|counselor/i })
    await expect(send).toBeInViewport()
    const box = (await send.boundingBox())!
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2)
    await expect(page).toHaveURL(/destiny-counselor/)
  })

  test('no horizontal overflow at iPhone SE width', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const bodyWidth = await page.evaluate(() => document.body.scrollWidth)
    const viewportWidth = await page.evaluate(() => window.innerWidth)
    expect(bodyWidth).toBeLessThanOrEqual(viewportWidth + 1)
  })
})

test.describe('Main page — landscape short viewport', () => {
  test('chat bar still reachable in landscape (scroll allowed)', async ({ page }) => {
    // Force landscape — short height triggers the CSS branch that
    // releases the no-scroll lock so the user can scroll to the chat
    // bar. Verify the chat bar is actually reachable (visible after a
    // scroll-into-view, not permanently clipped).
    await page.setViewportSize({ width: 667, height: 375 })
    await page.goto('/', { waitUntil: 'domcontentloaded' })

    // Just after hydration the home subtree re-renders once (birth-info
    // read from localStorage + the overflow-lock effect), which briefly
    // detaches the textarea node. Retry the scroll+assert so that
    // transient detach doesn't fail the test — a real user never scrolls
    // within that sub-second window.
    const textarea = page.locator('textarea').first()
    await expect(async () => {
      await textarea.scrollIntoViewIfNeeded()
      await expect(textarea).toBeVisible()
    }).toPass({ timeout: 10_000 })
  })
})
