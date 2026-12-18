/**
 * First-screen word check (English) for /calendar, /calendar/preview and /2027.
 *
 * What a US visitor sees first must be plain English: no Hangul, no Hanja (not even on a seal), no
 * romanized saju terms (pyeongwan, cheoneul…) and no engine numbers (lift 6.2, 72 of 100). Text on
 * the first screen of a 390x844 phone counts, and so do aria-label, title, alt and placeholder text
 * there. The calendar pages are also checked end to end: the whole page, and today's day sheet with
 * every fold opened (the almanac fold included). The model-level check over many births and months
 * is tests/lib/calendar-engine/plain/plainEnglish.real.node.test.ts.
 *
 * Phones: the Today card sits above the month grid with a plain 'Why:' sentence and the ten
 * 'What set today' dots, the whole grid is still on the first screen, and the header names the best
 * day left (never a day that has passed).
 *
 * Synthetic people only (1992-03-14 08:30 Austin; 1975-07-30 19:10 Los Angeles; the preview's
 * sample person). No database needed.
 */
import { test, expect, type Page } from '@playwright/test'
import { jargonHits } from '../tests/helpers/plainEnWords'

const V2 = !['off', '0', 'false'].includes((process.env.CALENDAR_V2 ?? '').trim().toLowerCase())

const AUSTIN_QUERY =
  'date=1992-03-14&time=08:30&gender=female&lat=30.2672&lng=-97.7431&tz=America/Chicago&place=Austin%2C+United+States'
/** A longer birthplace: on a phone the header must still stay at two lines. */
const LA_QUERY =
  'date=1975-07-30&time=19:10&gender=female&lat=34.0522&lng=-118.2437&tz=America/Los_Angeles&place=Los+Angeles%2C+United+States'

/**
 * Signed out, fonts blocked (offline and stable), analytics choice already made, and the device
 * clock already known to the server (dp_tz, as the page itself stores it) — so the page does not
 * refresh itself once mid-check to switch clocks, which could swap the Today card out from under a
 * measurement. That first-visit switch is covered in calendar-v2.spec.ts (date basis).
 */
async function prepare(page: Page) {
  const zone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone)
  const baseURL = test.info().project.use.baseURL
  if (baseURL)
    await page
      .context()
      .addCookies([{ name: 'dp_tz', value: encodeURIComponent(zone), url: baseURL }])
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('destinypal-consent', 'denied')
    } catch {
      // storage blocked: the banner may show; it is dismissed below
    }
  })
  await page.route('**/api/auth/session', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: 'null' })
  )
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort())
}

async function dismissConsent(page: Page) {
  const consent = page.getByRole('dialog', { name: /Help us improve|Privacy choices/i })
  if (await consent.isVisible().catch(() => false)) {
    const reject = consent.getByRole('button', { name: /No thanks|Reject/i })
    if (await reject.isVisible().catch(() => false)) await reject.click()
  }
}

/**
 * Visible text and label attributes inside the given box (default: the first screen). Each entry is
 * one text node or one attribute, so a failure names the exact words.
 */
async function wordsOnScreen(page: Page, scope?: string, wholePage = false): Promise<string[]> {
  return page.evaluate(
    ({ scope, wholePage }) => {
      const root = (scope ? document.querySelector(scope) : document.body) as HTMLElement | null
      if (!root) return []
      const H = window.innerHeight
      const W = window.innerWidth
      const onScreen = (r: DOMRect) =>
        r.width > 0 &&
        r.height > 0 &&
        (wholePage || (r.bottom > 0 && r.top < H && r.right > 0 && r.left < W))
      const out: string[] = []
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
      while (walker.nextNode()) {
        const node = walker.currentNode as Text
        const text = (node.textContent ?? '').replace(/\s+/g, ' ').trim()
        const el = node.parentElement
        if (!text || !el || el.closest('script,style,noscript,template')) continue
        const cs = getComputedStyle(el)
        if (cs.visibility === 'hidden' || cs.display === 'none') continue
        const range = document.createRange()
        range.selectNodeContents(node)
        if (Array.from(range.getClientRects()).some(onScreen)) out.push(text)
      }
      const ATTRS = ['aria-label', 'title', 'alt', 'placeholder'] as const
      for (const el of Array.from(root.querySelectorAll<HTMLElement>('*'))) {
        if (!ATTRS.some((a) => el.hasAttribute(a))) continue
        if (!onScreen(el.getBoundingClientRect())) continue
        for (const a of ATTRS) {
          const v = el.getAttribute(a)
          if (v) out.push(`[${a}] ${v}`)
        }
      }
      if (!scope) out.push(`[title] ${document.title}`)
      return out
    },
    { scope, wholePage }
  )
}

function expectPlain(words: string[], where: string, allow: string[] = []) {
  const bad = words.flatMap((w) => jargonHits(w, allow).map((h) => `${h}  <-  ${w.slice(0, 120)}`))
  expect(bad, `${where}: words a US visitor cannot read`).toEqual([])
  expect(words.length, `${where}: found text to check`).toBeGreaterThan(3)
}

const grid = (page: Page) => page.locator('section[aria-labelledby="fc-mtitle"]:visible')
const title = (page: Page) => page.locator('#fc-mtitle:visible')
// `:visible` skips the hidden copy React can hold for a moment while the first response streams.
const todayCard = (page: Page) => page.locator('section[aria-label="Today"]:visible')

async function checkCalendarPhone(page: Page, where: string) {
  await expect(title(page)).toBeVisible({ timeout: 90_000 })
  await dismissConsent(page)
  // The header names the best day left, or says plainly that none is left (never a passed day).
  await expect(grid(page)).toContainText(/Best day left: |No good days left in /)

  // Today first: the Today card is above the grid, and every day of the month is still on screen.
  await expect(todayCard(page)).toBeVisible()
  // Why, in one plain sentence, and what set the mark, as ten dots (Korean saju vs planets).
  await expect(todayCard(page)).toContainText(/Why: In saju, /)
  await expect(todayCard(page).getByRole('img', { name: /^What set today: / })).toBeVisible()
  await expect(todayCard(page)).not.toContainText(/\bagree/i)
  const card = await todayCard(page).boundingBox()
  const g = await grid(page).boundingBox()
  expect(card, 'Today card is laid out').not.toBeNull()
  expect(card!.y).toBeGreaterThanOrEqual(0)
  expect(card!.y + card!.height, 'Today card above the month grid').toBeLessThanOrEqual(g!.y)
  const last = await grid(page).locator('[data-iso]').last().boundingBox()
  expect(last!.y + last!.height, 'last day of the month on the first screen').toBeLessThanOrEqual(
    844
  )

  expectPlain(await wordsOnScreen(page), `${where} first screen`)
  expectPlain(await wordsOnScreen(page, undefined, true), `${where} whole page`)

  // Today's day sheet with every fold open — the almanac fold is where the jargon used to be.
  await todayCard(page)
    .getByRole('button', { name: /Read today in full/ })
    .click()
  const sheet = page.getByRole('dialog', { name: /Day reading/ })
  await expect(sheet).toBeVisible()
  await sheet.evaluate((el) => {
    for (const d of Array.from(el.querySelectorAll('details'))) d.open = true
  })
  await expect(sheet).toContainText('For checking against an almanac')
  const sheetWords = await wordsOnScreen(page, '[role="dialog"]', true)
  expectPlain(sheetWords, `${where} day sheet (all folds open)`)
  // No Hanja hides in data attributes either (row keys are URI-encoded).
  const dkeys = await sheet.evaluate((el) =>
    Array.from(el.querySelectorAll<HTMLElement>('[data-dkey]')).map((x) => x.dataset.dkey ?? '')
  )
  expect(dkeys.filter((k) => jargonHits(k).length)).toEqual([])
}

/** Step to a month whose grid needs six rows; the Today card and the whole grid still fit. */
async function sixRowMonth(page: Page, query: string) {
  await prepare(page)
  await page.goto(`/calendar?${query}`, { waitUntil: 'domcontentloaded' })
  await expect(title(page)).toBeVisible({ timeout: 90_000 })
  await dismissConsent(page)
  // Step forward (up to 6 months) to a month whose grid needs six rows.
  let stepped = false
  for (let i = 0; i < 6; i++) {
    const rows = await grid(page).evaluate((g) => {
      const cells = g.querySelectorAll('[role="group"] > *').length
      return Math.ceil(cells / 7)
    })
    if (rows === 6) break
    const before = await title(page).textContent()
    await page.getByRole('button', { name: 'Next month' }).click()
    await expect(title(page)).not.toHaveText(before ?? '', { timeout: 60_000 })
    stepped = true
  }
  await expect(todayCard(page)).toBeVisible()
  const card = await todayCard(page).boundingBox()
  const g = await grid(page).boundingBox()
  expect(card!.y + card!.height, 'Today card stays above the grid').toBeLessThanOrEqual(g!.y)
  const last = await grid(page).locator('[data-iso]').last().boundingBox()
  expect(last!.y + last!.height, 'last day on the first screen').toBeLessThanOrEqual(844)
  // A month ahead names its count and best day (all still to come), never 'left'.
  if (stepped) await expect(grid(page)).not.toContainText('Best day left')
  expectPlain(await wordsOnScreen(page), 'six-row month, first screen')
}

test.describe('First-screen words (English)', () => {
  test.skip(!V2, 'CALENDAR_V2 is off for this server')
  test.use({ timezoneId: 'America/Chicago', locale: 'en-US' })

  test.describe('on a 390x844 phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

    test('/calendar/preview', async ({ page }) => {
      await prepare(page)
      await page.goto('/calendar/preview', { waitUntil: 'domcontentloaded' })
      await checkCalendarPhone(page, '/calendar/preview')
    })

    test('/calendar with a birth (Austin)', async ({ page }) => {
      await prepare(page)
      await page.goto(`/calendar?${AUSTIN_QUERY}`, { waitUntil: 'domcontentloaded' })
      await checkCalendarPhone(page, '/calendar (Austin)')
    })

    test('a six-row month still fits under the Today card, and its words are plain (Austin)', async ({
      page,
    }) => {
      await sixRowMonth(page, AUSTIN_QUERY)
    })

    // A Los Angeles person seen on a Los Angeles phone: the longer zone name ('· Los Angeles time')
    // can push the month line to two lines, and the six rows must still fit.
    test.describe('seen from Los Angeles', () => {
      test.use({ timezoneId: 'America/Los_Angeles' })

      test('a six-row month still fits under the Today card, and its words are plain (Los Angeles)', async ({
        page,
      }) => {
        await sixRowMonth(page, LA_QUERY)
      })
    })

    test('/calendar before a birth is entered', async ({ page }) => {
      await prepare(page)
      await page.goto('/calendar', { waitUntil: 'domcontentloaded' })
      await page.waitForLoadState('load')
      await expect(page.locator('body')).toContainText(/birth/i, { timeout: 60_000 })
      await dismissConsent(page)
      expectPlain(await wordsOnScreen(page), '/calendar (no birth yet) first screen')
    })

    test('/2027', async ({ page }) => {
      await prepare(page)
      await page.goto('/2027', { waitUntil: 'domcontentloaded' })
      await page.waitForLoadState('load')
      await expect(page.locator('h1').first()).toBeVisible({ timeout: 60_000 })
      await dismissConsent(page)
      // 'Ipchun' is glossed on this page ("the Korean new year (Ipchun)").
      expectPlain(await wordsOnScreen(page), '/2027 first screen', ['Ipchun'])
    })
  })

  test('/calendar/preview on a laptop: the side panel reads in plain words too', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1366, height: 800 })
    await prepare(page)
    await page.goto('/calendar/preview', { waitUntil: 'domcontentloaded' })
    await expect(title(page)).toBeVisible({ timeout: 90_000 })
    await dismissConsent(page)
    expectPlain(await wordsOnScreen(page), '/calendar/preview laptop first screen')
    // The side panel (the phone sheet is another, hidden <aside> with the same name).
    const PANEL = 'aside[aria-label="Day reading"]:not([role="dialog"])'
    const panel = page.locator(PANEL)
    await panel.evaluate((el) => {
      for (const d of Array.from(el.querySelectorAll('details'))) d.open = true
    })
    await expect(panel).toContainText('For checking against an almanac')
    expectPlain(
      await wordsOnScreen(page, PANEL, true),
      '/calendar/preview laptop panel (all folds open)'
    )
  })
})
