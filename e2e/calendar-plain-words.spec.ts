/**
 * Plain words (English) for /calendar, /calendar/preview and /2027, and the compact layout's word
 * budgets.
 *
 * What a US visitor sees must be plain English: no Hangul, no Hanja (not even on a seal), no
 * romanized saju terms (pyeongwan, cheoneul…) and no engine numbers (lift 6.2, 72 of 100). Text on
 * the first screen of a 390x844 phone counts, and so do aria-label, title, alt and placeholder text
 * there. The calendar pages are also checked end to end: the whole page, and today's day sheet with
 * every fold opened. The model-level check over many births and months is
 * tests/lib/calendar-engine/plain/plainEnglish.real.node.test.ts.
 *
 * Compact layout (K1r2r3), on an iPhone 14 viewport (390x664):
 * - First screen: the whole month grid is in view, nothing is fixed or sticky in the page, and the
 *   page chrome stays inside a word budget.
 * - Under the month stands the chosen day: one big picture, its name, a few things, the good hours and why
 *   (Korean astrology first, then Western astrology). All of it fits on one phone screen.
 * - Every day's sheet: the first reason (under 'Why', or 'Why:' in a month stored before the kinds of days)
 *   is in view without scrolling the sheet, the closed
 *   'More about this day' fold holds at least one reason row, and the sheet chrome stays inside a
 *   word budget.
 * - The sample page is at most two phone screens long: the month, then the day.
 * - The page and every sheet, with all folds open, carry no banned wording (the two systems
 *   'agree' or 'confirm' each other, money or health promises, come-back bait) and none of the
 *   engine words the gloss list replaces (plainGloss.ts, plan section 3.2).
 *
 * Word rule (the mockup's): visible words containing a letter, inside the viewport for the first
 * screen (the whole element for a sheet); text in closed folds (other than their summary), hidden
 * or visually hidden (clipped) text and the open sheet are not counted. Budgets apply to the page's
 * own words (chrome): the engine's day sentences, the grey note with the holiday and the hours, and
 * the counted lines above and under the month are marked data-engine-text and change from day to day
 * and from person to person — their length is held by the model tests (plainCalendar.test.ts,
 * dayActs.real.node.test.ts). The plan's totals were 72 (sample, now +2 for 'Example: a sample birthday'), 80 (own) and 90 (unknown
 * birth time) with 19 engine words in the mockup, so the chrome budgets are 55, 61 and 71. Sheets:
 * the sample's chrome budget is 28 and an own calendar's 31 ('Share this day' adds three words).
 *
 * Synthetic people only (1992-03-14 08:30 Austin; 1988-11-02 Chicago, birth time unknown;
 * 1975-07-30 19:10 Los Angeles; the preview's sample person). No database needed.
 */
import { test, expect, type Page } from '@playwright/test'
import { jargonHits } from '../tests/helpers/plainEnWords'

const V2 = !['off', '0', 'false'].includes((process.env.CALENDAR_V2 ?? '').trim().toLowerCase())

const AUSTIN_QUERY =
  'date=1992-03-14&time=08:30&gender=female&lat=30.2672&lng=-97.7431&tz=America/Chicago&place=Austin%2C+United+States'
/** Birth time unknown (tu=1): the page drops 'and hour' and shows the add-time line. */
const UNKNOWN_TIME_QUERY =
  'date=1988-11-02&tu=1&gender=male&lat=41.8781&lng=-87.6298&tz=America/Chicago&place=Chicago%2C+United+States'
/** A longer birthplace: on a phone the header must still stay at two lines. */
const LA_QUERY =
  'date=1975-07-30&time=19:10&gender=female&lat=34.0522&lng=-118.2437&tz=America/Los_Angeles&place=Los+Angeles%2C+United+States'

/** Wording no calendar screen uses: the systems agreeing or confirming each other, promises, bait. */
const BANNED: readonly RegExp[] = [
  /\bagree/i,
  /both bring up/i,
  /\bconfirm/i,
  /back each other/i,
  /\b(?:money|cash|wealth|income|invest\w*|lottery|jackpot|rich)\b/i,
  /\b(?:health|illness|sick|doctor|cure|heal\w*)\b/i,
  /\b(?:guarantee\w*|definitely|certainly|will (?:happen|bring|make))\b/i,
  /don['’]t miss/i,
  /come back tomorrow/i,
  /\bstreak/i,
  /\bunlock/i,
]

/**
 * Engine words the gloss list replaces on screen (plan 3.2). 'saju' stays only inside the brackets
 * of 'Korean astrology (saju…' (the fold's group label and the footer gloss) and in 'saju pillars'
 * of the unknown-birth-time note, whose wording the plan keeps as it is (plan 5.1).
 */
const RESIDUE: readonly RegExp[] = [
  /(?<!\()\bsaju\b(?! (?:hour )?pillars?\b)/i,
  /\bastrology\b(?<!Korean astrology)(?<!Korean-astrology)(?<!Western astrology)(?<!Korean and Western astrology)/,
  /\bpush and pull\b/,
  /\b(?:big|medium|small) (?:lift|pull)\b/,
  /\bpull(?:s|ed)? (?:the day |it )?down\b/,
  // Fine when the same line says what it stands for: 'your birth-year Goat (family)', 'It’s easy to argue with
  // family: it’s a Pig day, which clashes with your birth-year Pig.'
  /^(?!.*\bfamily\b).*\bbirth-year (?:Rat|Ox|Tiger|Rabbit|Dragon|Snake|Horse|Goat|Monkey|Rooster|Dog|Pig)\b/i,
  // A birth planet is fine only with what it stands for right behind it: 'your birth Venus (love)', or in the
  // line that names the thing itself: 'it is also a good day for family time (Moon and your birth Moon, 10 pm)'.
  /^(?!.*\b(?:it is also a good day for|is better another day)\b).*\byour (?:birth )?(?:Sun|Moon|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto|Chiron)\b(?! sign)(?! \([a-z])/,
  /\byour chart\b/,
]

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

/** Banned wording and gloss residue in text pieces; each hit names the rule and the text. */
function expectNoBannedOrResidue(words: string[], where: string) {
  const hits: string[] = []
  for (const w of words) {
    for (const re of BANNED) if (re.test(w)) hits.push(`banned ${re}  <-  ${w.slice(0, 140)}`)
    for (const re of RESIDUE) if (re.test(w)) hits.push(`residue ${re}  <-  ${w.slice(0, 140)}`)
  }
  expect(hits, `${where}: banned wording or engine words the gloss list replaces`).toEqual([])
}

interface WordCount {
  engine: number
  chrome: number
  chromeText: string[]
}

/**
 * The word rule (see the file comment). `root` null is the page body; `exclude` drops a subtree
 * (the sheet, when counting the page); `whole` counts the whole root, not only the viewport.
 */
async function countWords(
  page: Page,
  opts: { root?: string; exclude?: string; whole?: boolean }
): Promise<WordCount> {
  return page.evaluate(({ root: rootSel, exclude, whole }) => {
    const root = rootSel ? document.querySelector(rootSel) : document.body
    const out = { engine: 0, chrome: 0, chromeText: [] as string[] }
    if (!root) return out
    const vh = innerHeight
    const vw = innerWidth
    const hidden = (el: Element) => {
      for (let e: Element | null = el; e && e !== document.documentElement; e = e.parentElement) {
        if (e.hasAttribute('hidden')) return true
        const cs = getComputedStyle(e)
        if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0)
          return true
        // Visually hidden (screen-reader only): clipped to nothing.
        if (/rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)/.test(cs.clip)) return true
      }
      return false
    }
    const inClosedFold = (el: Element) => {
      for (let d = el.closest('details'); d; d = d.parentElement?.closest('details') ?? null) {
        if (!d.open) {
          const s = d.querySelector(':scope > summary')
          if (!s || !s.contains(el)) return true
        }
      }
      return false
    }
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
    while (walker.nextNode()) {
      const node = walker.currentNode as Text
      const text = (node.textContent ?? '').replace(/\s+/g, ' ').trim()
      const el = node.parentElement
      if (!text || !el || el.closest('script,style,noscript,template,svg')) continue
      if (exclude && el.closest(exclude)) continue
      if (hidden(el) || inClosedFold(el)) continue
      const range = document.createRange()
      range.selectNodeContents(node)
      const shown = Array.from(range.getClientRects()).some(
        (b) =>
          b.width > 1 &&
          b.height > 1 &&
          (whole || (b.bottom > 0 && b.top < vh && b.right > 0 && b.left < vw))
      )
      if (!shown) continue
      const n = text
        .replace(/\u00AD/g, '')
        .split(/\s+/)
        .filter((t) => /[A-Za-z]/.test(t)).length
      if (!n) continue
      if (el.closest('[data-engine-text]')) out.engine += n
      else {
        out.chrome += n
        out.chromeText.push(text)
      }
    }
    return out
  }, opts)
}

const grid = (page: Page) => page.locator('section[aria-labelledby="fc-mtitle"]:visible')
const title = (page: Page) => page.locator('#fc-mtitle:visible')
// `:visible` skips the hidden copy React can hold for a moment while the first response streams.
const todayCard = (page: Page) => page.locator('section[aria-label="Today"]:visible')
const sheet = (page: Page) => page.getByRole('dialog', { name: /Day reading/ })

/** Open every fold inside a root (the page or a sheet). */
async function openAllFolds(page: Page, rootSel: string) {
  await page.evaluate((sel) => {
    const root = document.querySelector(sel)
    for (const d of Array.from(root?.querySelectorAll('details') ?? [])) d.open = true
  }, rootSel)
}

/** The day under the month: a picture, then at most three things and two reasons, all on one phone screen. */
async function expectDay(page: Page) {
  const day = page.getByTestId('day-card')
  await expect(day.locator('[data-kind][data-state]')).toBeVisible()
  await expect(day).not.toContainText(/\bagree/i)
  const why = (await day.locator('[class*="whys"] p').allInnerTexts()).map((x) => x.trim())
  expect(why.length, 'one or two reasons').toBeGreaterThan(0)
  expect(why.length, 'one or two reasons').toBeLessThanOrEqual(2)
  if (why.length === 2) {
    expect(why[0]).toMatch(/^Korean astrology \(saju\)/)
    expect(why[1]).toMatch(/^(?:By )?Western astrology/)
  }
  const top = (await day.boundingBox())!.y
  const last = (await day.locator('[class*="whys"] p').last().boundingBox())!
  expect(last.y + last.height - top, 'picture to reasons on one screen').toBeLessThanOrEqual(664)
}

async function checkCalendarPhone(page: Page, where: string) {
  await expect(title(page)).toBeVisible({ timeout: 90_000 })
  await dismissConsent(page)

  // Today first: the Today card is above the grid, and every day of the month is still on screen.
  await expect(todayCard(page)).toBeVisible()
  // It says what today is good for in a picture and a few words. Why stands with the day under the month:
  // Korean astrology first, then Western astrology, and neither line says that the two agree.
  await expect(todayCard(page).locator('[data-kind][data-state]')).toBeVisible()
  await expect(todayCard(page)).not.toContainText(/Why/)
  await expectDay(page)
  await expect(todayCard(page).getByRole('img', { name: /^What set/ })).toHaveCount(0)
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

  // Today's day sheet with every fold open.
  await awake(page)
  await todayCard(page)
    .getByRole('button', { name: /^Today, / })
    .click()
  await expect(sheet(page)).toBeVisible()
  await openAllFolds(page, '[role="dialog"]')
  const sheetWords = await wordsOnScreen(page, '[role="dialog"]', true)
  expectPlain(sheetWords, `${where} day sheet (all folds open)`)
}

/** A press before the page has its scripts does nothing: wait until the cells of the month have theirs. */
async function awake(page: Page) {
  await expect
    .poll(
      () =>
        grid(page)
          .locator('[data-iso]')
          .first()
          .evaluate((el) => Object.keys(el).some((k) => k.startsWith('__reactProps'))),
      { timeout: 60_000 }
    )
    .toBe(true)
}

/** Step to a month whose grid needs six rows; the Today card and the whole grid still fit. */
async function sixRowMonth(page: Page, query: string) {
  await prepare(page)
  await page.goto(`/calendar?${query}`, { waitUntil: 'domcontentloaded' })
  await expect(title(page)).toBeVisible({ timeout: 90_000 })
  await dismissConsent(page)
  // Step forward (up to 6 months) to a month whose grid needs six rows.
  for (let i = 0; i < 6; i++) {
    const rows = await grid(page).evaluate((g) => {
      const cells = g.querySelectorAll('[role="group"] > *').length
      return Math.ceil(cells / 7)
    })
    if (rows === 6) break
    const before = await title(page).textContent()
    await page.getByRole('button', { name: 'Next month' }).click()
    await expect(title(page)).not.toHaveText(before ?? '', { timeout: 60_000 })
  }
  await expect(todayCard(page)).toBeVisible()
  const card = await todayCard(page).boundingBox()
  const g = await grid(page).boundingBox()
  expect(card!.y + card!.height, 'Today card stays above the grid').toBeLessThanOrEqual(g!.y)
  const last = await grid(page).locator('[data-iso]').last().boundingBox()
  expect(last!.y + last!.height, 'last day on the first screen').toBeLessThanOrEqual(844)
  // Any month: one best day at most, drawn from the engine's pick.
  expect(await grid(page).locator('[data-iso][data-mark="best"]').count()).toBeLessThanOrEqual(1)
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

    // A Los Angeles person seen on a Los Angeles phone: a longer birthplace in the header, and the
    // six rows must still fit.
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
      // The promise line, the labeled example month and the form are drawn.
      await expect(page.getByTestId('sample-peek').filter({ visible: true })).toBeVisible({
        timeout: 60_000,
      })
      await expect(page.getByRole('button', { name: 'See my calendar' })).toBeVisible()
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
    await openAllFolds(page, PANEL)
    expectPlain(
      await wordsOnScreen(page, PANEL, true),
      '/calendar/preview laptop panel (all folds open)'
    )
  })
})

test.describe('Compact layout word budgets (iPhone 14, 390x664)', () => {
  test.skip(!V2, 'CALENDAR_V2 is off for this server')
  test.use({
    timezoneId: 'America/Chicago',
    locale: 'en-US',
    viewport: { width: 390, height: 664 },
    isMobile: true,
    hasTouch: true,
  })

  const PAGES = [
    // The name of today counts as chrome: two words ('Good day') to six ('A day to ask for help').
    { name: 'sample', path: '/calendar/preview', firstScreen: 57, sheet: 28 },
    { name: 'own (Austin)', path: `/calendar?${AUSTIN_QUERY}`, firstScreen: 61, sheet: 31 },
    { name: 'unknown birth time', path: `/calendar?${UNKNOWN_TIME_QUERY}`, firstScreen: 71 },
  ] as const

  for (const p of PAGES) {
    test(`first screen: ${p.name} — whole grid in view, nothing fixed, chrome ≤ ${p.firstScreen} words`, async ({
      page,
    }) => {
      await prepare(page)
      await page.goto(p.path, { waitUntil: 'domcontentloaded' })
      await expect(title(page)).toBeVisible({ timeout: 90_000 })
      await dismissConsent(page)

      const last = await grid(page).locator('[data-iso]').last().boundingBox()
      expect(last!.y + last!.height, 'the whole grid is on the first screen').toBeLessThanOrEqual(
        664
      )
      const fixed = await page.evaluate(() => {
        let r = document.querySelector('#fc-mtitle') as HTMLElement | null
        while (r && !r.querySelector('[data-testid="calendar-foot"]')) r = r.parentElement
        if (!r) return ['no page root']
        return Array.from(r.querySelectorAll<HTMLElement>('*'))
          .filter((e) => /fixed|sticky/.test(getComputedStyle(e).position))
          .map((e) => `${e.tagName}.${e.className}`)
      })
      expect(fixed, 'no fixed or sticky parts in the calendar page').toEqual([])

      const w = await countWords(page, { exclude: '[role="dialog"]' })
      test.info().annotations.push({
        type: 'words',
        description: `${p.name}: ${w.chrome} chrome + ${w.engine} engine = ${w.chrome + w.engine}`,
      })
      expect(
        w.chrome,
        `first-screen chrome words: ${w.chromeText.join(' | ')}`
      ).toBeLessThanOrEqual(p.firstScreen)
      expect(w.engine, 'the Today card shows its engine sentences').toBeGreaterThan(0)

      if (p.name === 'sample') {
        // Down to the end of the calendar; the site's own footer comes after it on every page.
        const foot = await page.getByTestId('calendar-foot').boundingBox()
        const screens = (foot!.y + foot!.height) / 664
        expect(screens, 'the sample is at most two phone screens').toBeLessThanOrEqual(2)
      }

      // The page with every fold open: no banned wording, no gloss residue, no jargon.
      await openAllFolds(page, 'body')
      // The part of the calendar only: the footer below it is the same on every page of the site.
      const all = await wordsOnScreen(page, 'main', true)
      expectNoBannedOrResidue(
        all.filter((t) => !t.startsWith('[title]')),
        `${p.name} page (all folds open)`
      )
      expectPlain(all, `${p.name} page (all folds open)`)
    })
  }

  for (const p of PAGES.filter((x) => 'sheet' in x)) {
    test(`every day's sheet: ${p.name} — the reason in view, a reason row, chrome ≤ ${'sheet' in p ? p.sheet : 0} words, plain`, async ({
      page,
    }) => {
      test.setTimeout(240_000)
      await prepare(page)
      await page.goto(p.path, { waitUntil: 'domcontentloaded' })
      await expect(title(page)).toBeVisible({ timeout: 90_000 })
      await dismissConsent(page)
      await awake(page)
      const budget = 'sheet' in p ? p.sheet : 0

      const cells = grid(page).locator('[data-iso]')
      const n = await cells.count()
      expect(n).toBeGreaterThanOrEqual(28)
      for (let i = 0; i < n; i++) {
        const cell = cells.nth(i)
        const iso = (await cell.getAttribute('data-iso')) ?? String(i)
        await cell.click()
        await expect(sheet(page)).toBeVisible()
        await page.waitForTimeout(350)

        // The first reason is on screen with the sheet unscrolled: the one under 'Why', else (a month stored
        // before the kinds of days) the 'Why:' line of a marked day or the reason under the first thing.
        const why = await sheet(page).evaluate((d) => {
          const b = Array.from(d.querySelectorAll('b')).find((x) =>
            /^Why(?: no mark)?:$/.test(x.textContent?.trim() ?? '')
          )
          const first =
            d.querySelector('[class*="whys"] p') ??
            b?.parentElement ??
            d.querySelector('ul[class*="acts"] [class*="because"]')
          const line = first?.getBoundingClientRect()
          return {
            found: !!line,
            bottom: line ? line.bottom : Infinity,
            scrolled: d.scrollTop,
            vh: innerHeight,
          }
        })
        expect(why.found, `${iso}: a reason`).toBe(true)
        expect(why.scrolled, `${iso}: sheet opens unscrolled`).toBe(0)
        expect(why.bottom, `${iso}: the reason is in view without scrolling`).toBeLessThanOrEqual(
          why.vh
        )

        // The closed fold holds the reasons.
        const every = sheet(page).getByRole('region', {
          name: 'Reasons in detail',
          includeHidden: true,
        })
        await expect(every).toBeHidden()
        expect(await every.locator('li').count(), `${iso}: a reason row`).toBeGreaterThan(0)

        const w = await countWords(page, { root: '[role="dialog"]', whole: true })
        expect(w.chrome, `${iso} sheet chrome: ${w.chromeText.join(' | ')}`).toBeLessThanOrEqual(
          budget
        )

        await openAllFolds(page, '[role="dialog"]')
        const words = await wordsOnScreen(page, '[role="dialog"]', true)
        expectNoBannedOrResidue(words, `${iso} sheet (all folds open)`)
        expectPlain(words, `${iso} sheet (all folds open)`)

        await page.keyboard.press('Escape')
        await expect(sheet(page)).toBeHidden()
        await page.waitForTimeout(250)
      }
    })
  }
})
