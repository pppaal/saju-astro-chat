import { test, expect, type Page, type Route } from '@playwright/test'

/**
 * prefers-reduced-motion: reduce regressions.
 *
 * iOS users with "Reduce Motion" in Accessibility settings (auto-enabled
 * by Low Power Mode on some versions) and some Android skins emit this
 * media query. Any UI that hides itself via `opacity: 0` + a forwards
 * animation will stay permanently invisible if the animation is killed
 * but the base style isn't pinned to the final visible state.
 *
 * We hit this exact bug on the tarot results page: the drawn cards never
 * appeared. So this test draws a card and looks at it, whatever the
 * classes are called. The answers of our own API are made up here: no
 * sign-in, no credits and no AI are needed.
 *
 * Runs under the `reduced-motion` Playwright project, which sets
 * `reducedMotion: 'reduce'` on the browser context.
 */

// The made-up answers below must reach the page, so no service worker may answer in between.
test.use({ serviceWorkers: 'block' })

const TAROT_ROUTE = '/tarot/general-insight/quick-reading?question=test'

const json = (route: Route, body: unknown) =>
  route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) })

const MEANING = { keywords: ['Doubt'], keywordsKo: ['의심'], meaning: '', meaningKo: '' }
const MOON = {
  id: 18,
  name: 'The Moon',
  nameKo: '달',
  arcana: 'major',
  suit: 'major',
  image: '/images/tarot/18-moon.webp',
  upright: MEANING,
  reversed: MEANING,
}

async function asMemberWithOneCard(page: Page) {
  await page.addInitScript(() => localStorage.setItem('destinypal-consent', 'denied'))
  await page.route('**/api/track/**', (route) => route.abort())
  await page.route('**/api/auth/session', (route) =>
    json(route, { user: { id: 'u_test', name: 'Test' }, expires: '2099-01-01T00:00:00.000Z' })
  )
  await page.route('**/api/me/legal-consent', (route) =>
    json(route, { data: { needsConsent: false } })
  )
  await page.route('**/api/me/credit-rewards', (route) => json(route, { rewards: [] }))
  await page.route('**/api/me/credits', (route) =>
    json(route, {
      success: true,
      data: {
        isLoggedIn: true,
        credits: { monthly: 0, used: 0, bonus: 9, remaining: 9, total: 9 },
      },
    })
  )
  await page.route('**/api/tarot/prefetch', (route) => json(route, {}))
  await page.route('**/api/tarot/save**', (route) =>
    json(route, { success: true, readingId: 'r1' })
  )
  await page.route('**/api/tarot', (route) =>
    json(route, {
      category: 'general-insight',
      spread: { id: 'quick-reading', title: 'One card', cardCount: 1, positions: [] },
      drawnCards: [{ card: MOON, isReversed: false }],
    })
  )
  const reading = JSON.stringify({
    overall: 'Wait for one more fact before you decide.',
    cards: [{ position: 'Your card', card: 'The Moon', interpretation: 'Something is not clear.' }],
    advice: [],
  })
  await page.route('**/api/tarot/interpret-stream**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: `data: ${JSON.stringify({ content: reading })}\n\ndata: [DONE]\n\n`,
    })
  )
}

/** What a person sees of the element: every step up to the page counts, not only its own style. */
const seen = (page: Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((element) => {
      let opacity = 1
      let shown = true
      for (let node: Element | null = element; node; node = node.parentElement) {
        const style = getComputedStyle(node)
        opacity *= Number(style.opacity)
        shown = shown && style.display !== 'none' && style.visibility !== 'hidden'
      }
      const { width, height } = element.getBoundingClientRect()
      return shown && width > 40 && height > 40 ? opacity : 0
    })

test.describe('Tarot under reduced motion', () => {
  test('the cards to pick, the drawn card and the reading are all visible', async ({ page }) => {
    await asMemberWithOneCard(page)
    await page.goto(TAROT_ROUTE, { waitUntil: 'domcontentloaded' })
    await page.getByTestId('tarot-start-reading').click()

    const back = page.getByRole('button', { name: 'Card 17', exact: true })
    await expect(back).toBeVisible()
    await expect.poll(() => seen(page, 'button[aria-label="Card 17"]')).toBe(1)
    await back.click({ position: { x: 14, y: 60 } })

    const drawn = 'main ol li img'
    await expect(page.locator(drawn).first()).toBeVisible({ timeout: 15_000 })
    await expect.poll(() => seen(page, drawn)).toBe(1)
    await expect(page.getByText('The Moon').first()).toBeVisible()
    await expect(page.getByText('Wait for one more fact before you decide.')).toBeVisible()
  })

  test('nothing keeps moving', async ({ page }) => {
    await page.goto(TAROT_ROUTE, { waitUntil: 'domcontentloaded' })
    await expect(page.getByTestId('tarot-start-reading')).toBeVisible()
    // Endless movement is what makes people ill; a change of colour that is over at once is not.
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            document
              .getAnimations()
              .filter((animation) => animation.effect?.getComputedTiming().iterations === Infinity)
              .length
        )
      )
      .toBe(0)
  })
})
