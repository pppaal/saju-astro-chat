/**
 * Fortune calendar v2 (on by default), compact layout K1r2r3 — the "real calendar" screen, end to end.
 *
 * Runs unless the server under test has the kill switch on (CALENDAR_V2=off). The calendar config
 * starts its own server and passes the flag through, so run it with:
 *   npm run test:e2e:calendar
 * With CALENDAR_V2=off these tests skip and e2e/calendar-flow.spec.ts covers the old screen.
 *
 * Checks: on a phone the Today card (one button) comes first and the whole month grid still sits
 * above the fold; marks come only from the engine kind (data-k keeps the kind, data-mark is what is
 * drawn: good, best, take it easy, or none for in-between days); best has its own tint and past days
 * fade but keep their marks; the key line stays on one row at 360/375/390 in light and dark; a day
 * opens as a sheet with one big picture, a few things, the good hours and why, and a closed 'More about
 * this day' fold that holds 'Reasons in detail'; month navigation goes through GET /api/calendar/month (built on tap, next month
 * prefetched when idle); the calendar files are all-day notes in plain words with no birth details
 * and the fixed "tendency, not a promise" line; own calendars get the month action row (Share my
 * month, Add the good days) under the month and the chosen day; the laptop day panel sits on the left; and the
 * funnel events fire from their places.
 *
 * Synthetic people only: the sample person (1995-02-09 06:40, Seoul), one made-up Chicago birth and
 * one made-up Austin birth. No database is needed: calendar caches fail soft and the engine builds
 * on the request.
 */
import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

// On unless the kill switch is set (src/lib/config/calendarV2.ts).
const V2 = !['off', '0', 'false'].includes((process.env.CALENDAR_V2 ?? '').trim().toLowerCase())

const US_QUERY =
  'date=1991-04-18&time=08:20&gender=female&lat=41.8781&lng=-87.6298&tz=America/Chicago'
const AUSTIN_QUERY =
  'date=1992-03-14&time=08:30&gender=female&lat=30.2672&lng=-97.7431&tz=America/Chicago&place=Austin%2C+United+States'
const DISCLAIMER = 'A reading is a tendency, not a promise.'
const BIRTH_BITS = /1995|06:40|0640|37\.56|126\.97|Seoul|Asia\/Seoul/
const AUSTIN_BITS = /1992-03-14|08:30|30\.26|-97\.74/
const NO_TINT = /rgba\(0, 0, 0, 0\)|transparent/

/** What a cell draws for each engine kind (calendarView.drawnState). */
const DRAWN: Record<string, string> = {
  good: 'good',
  best: 'best',
  easy: 'easy',
  mixed: 'none',
  ordinary: 'none',
}

/** Today and next month in a zone, as the server computes them ('YYYY-MM-DD', 'YYYY-MM'). */
function todayIn(timeZone: string): { iso: string; ym: string; nextYm: string; name: string } {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? ''
  const y = Number(get('year'))
  const m = Number(get('month'))
  const iso = `${get('year')}-${get('month')}-${get('day')}`
  const next = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
  const name = new Date(Date.UTC(y, m - 1, 15)).toLocaleString('en-US', {
    month: 'long',
    timeZone: 'UTC',
  })
  return { iso, ym: iso.slice(0, 7), nextYm: next, name }
}

function monthName(ym: string): string {
  const [y, m] = ym.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, 15)).toLocaleString('en-US', {
    month: 'long',
    timeZone: 'UTC',
  })
}

/**
 * Signed out, fonts from the network blocked (fallback fonts keep the run offline and stable), and
 * the analytics choice already made ('denied'), so the cookie banner never covers the footer.
 */
async function prepare(page: Page) {
  await page.addInitScript(() => {
    try {
      window.localStorage.setItem('destinypal-consent', 'denied')
    } catch {
      // storage blocked: dismissConsent below still closes the banner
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

// `:visible` skips the hidden copy React can hold for a moment while the first cold response streams.
const grid = (page: Page) => page.locator('section[aria-labelledby="fc-mtitle"]:visible')
const title = (page: Page) => page.locator('#fc-mtitle:visible')
const todayCard = (page: Page) => page.locator('section[aria-label="Today"]:visible')
const keyLine = (page: Page) => grid(page).getByRole('list', { name: 'Key' })
const sheet = (page: Page) => page.getByRole('dialog', { name: /Day reading/ })
/** The laptop side panel (the phone sheet is another <aside> with the same name). */
const PANEL = 'aside[aria-label="Day reading"]:not([role="dialog"])'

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

async function openPreview(page: Page) {
  await prepare(page)
  await page.goto('/calendar/preview', { waitUntil: 'domcontentloaded' })
  await expect(title(page)).toBeVisible({ timeout: 60_000 })
  await dismissConsent(page)
  await awake(page)
}

async function openOwn(page: Page, query = AUSTIN_QUERY) {
  await prepare(page)
  await page.goto(`/calendar?${query}`, { waitUntil: 'domcontentloaded' })
  await expect(title(page)).toBeVisible({ timeout: 90_000 })
  await dismissConsent(page)
  await awake(page)
}

/** Every cell: data-mark is drawnState(data-k); only marked cells carry an icon; at most one best. */
async function expectMarksFromKinds(page: Page) {
  const cells = await grid(page)
    .locator('[data-iso]')
    .evaluateAll((els) =>
      els.map((el) => ({
        iso: el.getAttribute('data-iso') ?? '',
        k: el.getAttribute('data-k') ?? '',
        mark: el.getAttribute('data-mark') ?? '',
        icons: el.querySelectorAll('svg').length,
        text: (el.textContent ?? '').trim(),
      }))
    )
  expect(cells.length).toBeGreaterThanOrEqual(28)
  for (const c of cells) {
    expect(Object.keys(DRAWN), `${c.iso} kind`).toContain(c.k)
    expect(c.mark, `${c.iso} (${c.k})`).toBe(DRAWN[c.k])
    expect(c.icons, `${c.iso} icon`).toBe(c.mark === 'none' ? 0 : 1)
    // The cell shows the date only; the kind is in its name for screen readers.
    expect(c.text, c.iso).toBe(String(Number(c.iso.slice(8))))
  }
  expect(cells.filter((c) => c.mark === 'best').length).toBeLessThanOrEqual(1)
  return cells
}

test.describe('Fortune calendar v2', () => {
  test.skip(!V2, 'CALENDAR_V2 is off for this server — see e2e/calendar-flow.spec.ts')
  // Days follow where the viewer is now (date basis). The sample person was born in Seoul, so a
  // browser on Seoul time sees the same days as the birthplace — the checks below compute today
  // in Seoul. The date-basis describe at the end moves the browser to Los Angeles.
  test.use({ timezoneId: 'Asia/Seoul' })

  test.describe('on a 390x844 phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

    test('Today card first (one button), then the whole month grid above the fold, with the month title in full', async ({
      page,
    }) => {
      await openPreview(page)
      const t = todayIn('Asia/Seoul')
      await expect(title(page)).toHaveText(new RegExp(`^${t.name}\\s+\\d{4}$`))

      // Phones: the Today card comes first, above the month card.
      await expect(todayCard(page)).toBeVisible()
      // The whole card is one button whose name reads the day ('Today, Sunday December 20: …').
      const open = todayCard(page).getByRole('button', { name: /^Today, / })
      await expect(open).toHaveCount(1)
      await expect(open).toHaveAccessibleName(/^Today, \w+ \w+ \d+: .+\. Open the full reading$/)
      // No control nests inside it; the only other button is the 'Next good day' sibling.
      expect(await open.locator('button, a').count()).toBe(0)
      const others = todayCard(page).locator('button:not([aria-label^="Today,"])')
      for (const b of await others.all()) await expect(b).toHaveAttribute('data-next-good', /\d/)
      // Owner T4: exactly one chevron on the whole card, also when 'Next good day' shows.
      expect(await todayCard(page).locator('svg[class*="chev"]').count()).toBe(1)
      expect(await open.locator('svg[class*="chev"]').count()).toBe(1)
      // What today is good for is a picture; the reasons stand with the day under the month.
      await expect(todayCard(page).locator('[data-kind][data-state]')).toBeVisible()
      await expect(page.getByTestId('day-card')).toContainText(/Korean astrology|Western astrology/)

      const today = await todayCard(page).boundingBox()
      const box = await grid(page).boundingBox()
      expect(today, 'Today card is laid out').not.toBeNull()
      expect(box, 'month grid card is laid out').not.toBeNull()
      expect(today!.y).toBeGreaterThanOrEqual(0)
      expect(today!.y + today!.height).toBeLessThanOrEqual(box!.y)

      // Every day of the month (the grid of days) is on the first screen.
      const days = await grid(page).getByRole('group').boundingBox()
      expect(
        days!.y + days!.height,
        'day grid bottom edge within the first screen'
      ).toBeLessThanOrEqual(844)
      const last = await grid(page).locator('[data-iso]').last().boundingBox()
      expect(last!.y + last!.height).toBeLessThanOrEqual(844)

      // The title is not cut off ('January 2…').
      const clipped = await title(page).evaluate((el) =>
        Array.from(el.querySelectorAll('span')).some((s) => s.scrollWidth > s.clientWidth + 1)
      )
      expect(clipped).toBe(false)

      // The removed sections stay removed: no week strip, best-days list, month report or
      // 'What set' dots.
      await expect(page.getByRole('img', { name: /^What set/ })).toHaveCount(0)
      await expect(page.getByText(/Best day left|Your best days|This month in short/)).toHaveCount(
        0
      )

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      )
      expect(overflow).toBeLessThanOrEqual(0)
    })

    test('marks come from the engine kind: data-k keeps the kind, data-mark is what is drawn', async ({
      page,
    }) => {
      const t = todayIn('Asia/Seoul')
      const next = page.waitForResponse(
        (res) => res.url().includes('/api/calendar/month') && res.url().includes(`ym=${t.nextYm}`),
        { timeout: 60_000 }
      )
      await openPreview(page)
      const cells = await expectMarksFromKinds(page)
      // Today is marked as the current date; passed days keep their marks and say so.
      await expect(grid(page).locator(`[data-iso="${t.iso}"]`)).toHaveAttribute(
        'aria-current',
        'date'
      )
      const passed = cells.filter((c) => c.iso < t.iso && c.mark !== 'none')
      for (const c of passed.slice(0, 3)) {
        await expect(grid(page).locator(`[data-iso="${c.iso}"]`)).toHaveAccessibleName(/, passed: /)
      }

      // The key names the four states, in order.
      await expect(keyLine(page).getByRole('listitem')).toHaveText([
        'Good',
        'Best',
        'Take it easy',
        'No mark: in-between',
      ])

      // The next month's kinds equal the month API's kinds (prefetched when idle, then opened).
      const body = (await (await next).json()) as {
        data?: { month?: { best?: number | null; days?: { iso: string; k: string }[] } }
      }
      await page.getByRole('button', { name: 'Next month' }).click()
      await expect(title(page)).toHaveText(new RegExp(`^${monthName(t.nextYm)}\\s`))
      const apiDays = body.data?.month?.days ?? []
      expect(apiDays.length).toBeGreaterThanOrEqual(28)
      const drawn = await expectMarksFromKinds(page)
      expect(drawn.map((c) => [c.iso, c.k])).toEqual(apiDays.map((d) => [d.iso, d.k]))
      // The star sits on the month's best day only (PlainMonth.best is the day of the month).
      const best = body.data?.month?.best ?? null
      const bestIso = best ? `${t.nextYm}-${String(best).padStart(2, '0')}` : null
      expect(drawn.filter((c) => c.mark === 'best').map((c) => c.iso)).toEqual(
        bestIso ? [bestIso] : []
      )
    })

    test('best has its own tint, and past days fade but keep their mark (owner T1, T2)', async ({
      page,
    }) => {
      await openPreview(page)
      const t = todayIn('Asia/Seoul')
      const look = async () =>
        grid(page)
          .locator('[data-iso]')
          .evaluateAll(
            (els, todayIso) =>
              els.map((el) => {
                const icon = el.querySelector('svg')
                const iso = el.getAttribute('data-iso') ?? ''
                return {
                  iso,
                  mark: el.getAttribute('data-mark') ?? '',
                  past: iso < todayIso,
                  bg: getComputedStyle(el).backgroundColor,
                  iconOpacity: icon ? Number(getComputedStyle(icon).opacity) : 1,
                }
              }),
            t.iso
          )
      for (const c of (await look()).filter((x) => x.past && x.mark !== 'none')) {
        expect(c.bg, `${c.iso} passed: no tint`).toMatch(NO_TINT)
        expect(c.iconOpacity, `${c.iso} passed: the mark stays, faded`).toBeLessThan(1)
      }
      // One month ahead every day is still to come.
      await page.getByRole('button', { name: 'Next month' }).click()
      await expect(title(page)).toHaveText(new RegExp(`^${monthName(t.nextYm)}\\s`), {
        timeout: 60_000,
      })
      const cells = await look()
      const good = cells.find((c) => c.mark === 'good')
      const best = cells.find((c) => c.mark === 'best')
      test.skip(!good || !best, 'next month has no good or no best day')
      expect(good!.bg).not.toMatch(NO_TINT)
      expect(best!.bg).not.toMatch(NO_TINT)
      expect(best!.bg, 'best tint differs from good tint').not.toBe(good!.bg)
      expect(best!.iconOpacity).toBe(1)
    })

    test('a tapped day opens as a sheet; Escape closes it and returns focus', async ({ page }) => {
      await openPreview(page)
      const t = todayIn('Asia/Seoul')
      const today = grid(page).locator(`[data-iso="${t.iso}"]`)
      await expect(today).toHaveAttribute('aria-current', 'date')
      await today.click()

      await expect(sheet(page)).toBeVisible()
      await expect(sheet(page).getByRole('button', { name: 'Close' })).toBeFocused()
      // One big picture, then why: one line for each system, never the same line twice. What to do and to
      // leave with their reasons, and the evidence card (region 'Reasons in detail'), wait in a closed
      // 'More about this day' fold that the keyboard opens.
      await expect(sheet(page).locator('[data-kind][data-state]')).toBeVisible()
      await expect(sheet(page).getByRole('heading', { name: 'Why', exact: true })).toBeVisible()
      const said = await sheet(page).locator('[class*="whys"] p').allInnerTexts()
      expect(said.length, 'at least one reason').toBeGreaterThan(0)
      const rows = sheet(page).locator('ul[class*="acts"] > li')
      await expect(rows.first()).toBeHidden()
      for (const line of said) expect(line).toMatch(/\w+ \w+.*\.$/)
      expect(new Set(said).size, 'no reason twice').toBe(said.length)
      await expect(sheet(page).getByRole('img', { name: /^What set/ })).toHaveCount(0)
      const every = sheet(page).getByRole('region', { name: 'Reasons in detail' })
      await expect(every).toBeHidden()
      const more = sheet(page).locator('summary', { hasText: 'More about this day' })
      await more.focus()
      await page.keyboard.press('Enter')
      await expect(every).toBeVisible()
      expect(await rows.count(), 'one or two lines').toBeGreaterThan(0)
      expect(await every.locator('ul li').count(), 'at least one reason row').toBeGreaterThan(0)
      await expect(sheet(page)).not.toContainText(/\bagree|both bring up/i)
      // The older 'Good for / Try not to' would only say the two lines again.
      await expect(sheet(page)).not.toContainText(/Good for|Try not to/)
      await expect(sheet(page)).not.toContainText(/Go easy on/)
      // The sample is everyone's example: no 'Share this day' on it.
      await expect(sheet(page).locator('[data-share="day"]')).toHaveCount(0)

      // The sheet sits on the bottom edge (a global mobile dialog rule once pinned it to the top).
      await page.waitForTimeout(400)
      const sb = await sheet(page).boundingBox()
      expect(
        Math.abs(sb!.y + sb!.height - 844),
        'sheet bottom = screen bottom'
      ).toBeLessThanOrEqual(1)
      expect(sb!.y, 'sheet does not start at the top edge').toBeGreaterThan(0)
      // The page behind is inert and does not scroll. The lock is on <html>, which is what scrolls:
      // on <body> (100% high) it would cut the page to one screen and lose the visitor's place.
      expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe('hidden')
      expect(await title(page).evaluate((el) => !!el.closest('[inert]'))).toBe(true)
      expect(await page.locator('main').count(), 'one main landmark').toBe(1)

      await page.keyboard.press('Escape')
      await expect(sheet(page)).toBeHidden()
      await expect(today).toBeFocused()
    })

    test('grid cells keep their own padding: numbers and marks stay inside the cell', async ({
      page,
    }) => {
      await openPreview(page)
      const cells = grid(page).locator('[data-iso]')
      const pad = await cells.first().evaluate((el) => getComputedStyle(el).paddingLeft)
      expect(pad).toBe('0px')
      const outside = () =>
        grid(page).evaluate((g) =>
          Array.from(g.querySelectorAll<HTMLElement>('[data-iso] span, [data-iso] svg'))
            .filter((s) => {
              const r = s.getBoundingClientRect()
              const c = (s.closest('[data-iso]') as HTMLElement).getBoundingClientRect()
              return (
                r.width > 0 &&
                (r.left < c.left - 0.5 ||
                  r.right > c.right + 0.5 ||
                  r.top < c.top - 0.5 ||
                  r.bottom > c.bottom + 0.5)
              )
            })
            .map((s) => s.closest('[data-iso]')?.getAttribute('data-iso'))
        )
      expect(await outside(), '390px, this month').toEqual([])
      await page.setViewportSize({ width: 320, height: 640 })
      expect(await outside(), '320px, this month').toEqual([])
      const next = monthName(todayIn('Asia/Seoul').nextYm)
      await page.getByRole('button', { name: 'Next month' }).click()
      await expect(title(page)).toHaveText(new RegExp(`^${next}\\s`), { timeout: 30_000 })
      expect(await outside(), `320px, ${next}`).toEqual([])
    })

    test('no sideways scroll at 320px either', async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 640 })
      await openPreview(page)
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      )
      expect(overflow).toBeLessThanOrEqual(0)
    })
  })

  test.describe('the key line stays on one row (owner T6)', () => {
    for (const colorScheme of ['light', 'dark'] as const) {
      for (const width of [360, 375, 390]) {
        test(`${width}px, ${colorScheme}`, async ({ page }) => {
          await page.setViewportSize({ width, height: 800 })
          await page.emulateMedia({ colorScheme })
          await openPreview(page)
          await expect(keyLine(page).getByRole('listitem')).toHaveCount(4)
          const fit = await keyLine(page).evaluate((key) => {
            const its = Array.from(key.querySelectorAll<HTMLElement>('[role="listitem"]'))
            const tops = its.map((i) => i.getBoundingClientRect().top)
            const card = (key.closest('section') as HTMLElement).getBoundingClientRect()
            return {
              spread: Math.max(...tops) - Math.min(...tops),
              keyOverflow: key.scrollWidth - key.clientWidth,
              rightEdge: Math.max(...its.map((i) => i.getBoundingClientRect().right)) - card.right,
              // The key line must not stretch the card past the page's 16px side gutter.
              cardPastGutter: card.right - (document.documentElement.clientWidth - 16),
              clipped: its.filter((i) => i.scrollWidth > i.clientWidth + 1).length,
              heights: its.map((i) => i.getBoundingClientRect().height),
            }
          })
          expect(fit.spread, 'all four items on one row').toBeLessThanOrEqual(1)
          expect(fit.keyOverflow, 'no scroll inside the key').toBeLessThanOrEqual(0)
          expect(fit.rightEdge, 'last item inside the month card').toBeLessThanOrEqual(0)
          expect(fit.cardPastGutter, 'month card inside the side gutter').toBeLessThanOrEqual(0.5)
          expect(fit.clipped).toBe(0)
          // One line of text each (a wrapped label would double the height).
          for (const h of fit.heights) expect(h).toBeLessThan(26)
          const overflow = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth
          )
          expect(overflow).toBeLessThanOrEqual(0)
        })
      }
    }
  })

  test('laptop: the day panel sits on the left of the month', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 })
    await openPreview(page)
    const panel = page.locator(PANEL)
    await expect(panel).toBeVisible()
    await expect(todayCard(page)).toBeHidden()
    const p = await panel.boundingBox()
    const g = await grid(page).boundingBox()
    expect(p!.x + p!.width, 'panel ends before the month starts').toBeLessThanOrEqual(g!.x + 0.5)
    // A tapped day shows in the panel; the panel offers the way back to today and has no Close.
    const t = todayIn('Asia/Seoul')
    await grid(page).locator(`[data-iso]:not([data-iso="${t.iso}"])`).first().click()
    await expect(panel.getByRole('button', { name: /Back to today/ })).toBeVisible()
    await expect(panel.getByRole('button', { name: 'Close' })).toHaveCount(0)
  })

  test('next month is prefetched once the page is idle, then opens without a new request', async ({
    page,
  }) => {
    const t = todayIn('Asia/Seoul')
    const monthCalls: string[] = []
    page.on('request', (req) => {
      if (req.url().includes('/api/calendar/month')) monthCalls.push(req.url())
    })
    const prefetched = page.waitForResponse(
      (res) => res.url().includes('/api/calendar/month') && res.url().includes(`ym=${t.nextYm}`),
      { timeout: 60_000 }
    )
    await openPreview(page)
    const res = await prefetched
    expect(res.status()).toBe(200)
    const body = (await res.json()) as { data?: { month?: { ym?: string; days?: unknown[] } } }
    expect(body.data?.month?.ym).toBe(t.nextYm)
    expect(body.data?.month?.days?.length).toBeGreaterThanOrEqual(28)
    // The sample page asks for the sample person, never the viewer's session.
    const url = new URL(res.url())
    expect(url.searchParams.get('date')).toBe('1995-02-09')
    // No birth details come back.
    expect(JSON.stringify(body)).not.toMatch(/1995-02-09|06:40/)

    const before = monthCalls.length
    await page.getByRole('button', { name: 'Next month' }).click()
    await expect(title(page)).toHaveText(new RegExp(`^${monthName(t.nextYm)}\\s`))
    expect(monthCalls.length).toBe(before)

    await page.getByRole('button', { name: 'Today', exact: true }).click()
    await expect(title(page)).toHaveText(new RegExp(`^${t.name}\\s`))
  })

  test('a month further out is built on tap', async ({ page }) => {
    const t = todayIn('Asia/Seoul')
    await openPreview(page)
    const next = page.getByRole('button', { name: 'Next month' })
    await next.click()
    await expect(title(page)).toHaveText(new RegExp(`^${monthName(t.nextYm)}\\s`), {
      timeout: 60_000,
    })
    const [y, m] = t.nextYm.split('-').map(Number)
    const after = m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`
    const built = page.waitForResponse(
      (res) => res.url().includes('/api/calendar/month') && res.url().includes(`ym=${after}`),
      { timeout: 60_000 }
    )
    await next.click()
    expect((await built).status()).toBe(200)
    await expect(title(page)).toHaveText(new RegExp(`^${monthName(after)}\\s`))
  })

  test('single day: Google link and an all-day .ics, plain words, no birth details', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await openPreview(page)
    const panel = page.locator(PANEL)
    // 'Add this day to my calendar' sits inside the 'More about this day' fold.
    await panel.locator('summary', { hasText: 'More about this day' }).click()
    await panel.getByRole('button', { name: 'Add this day to my calendar' }).click()

    const google = panel.getByRole('link', { name: /Google Calendar/ })
    const href = (await google.getAttribute('href')) ?? ''
    expect(href.startsWith('https://calendar.google.com/calendar/render?')).toBe(true)
    const q = new URL(href).searchParams
    expect(q.get('dates')).toMatch(/^\d{8}\/\d{8}$/)
    const details = (q.get('details') ?? '').split('\n')
    expect(details).toContain(DISCLAIMER)
    // The last line links back to the whole month, with no birth values (.ics backlinks).
    expect(details.at(-1)).toBe('Your full month: destinypal.com/calendar?utm_source=ics')
    expect(decodeURIComponent(href)).not.toMatch(BIRTH_BITS)

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      panel.getByRole('button', { name: /Apple or Outlook/ }).click(),
    ])
    expect(download.suggestedFilename()).toMatch(/^destinypal-\d{4}-\d{2}-\d{2}\.ics$/)
    const ics = await readFile((await download.path())!, 'utf8')
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true)
    expect(ics).toMatch(/DTSTART;VALUE=DATE:\d{8}\r\n/)
    expect(ics).toMatch(/DTEND;VALUE=DATE:\d{8}\r\n/)
    expect(ics.replace(/\r\n /g, '')).toContain('A reading is a tendency\\, not a promise.')
    expect(ics).not.toMatch(BIRTH_BITS)
  })

  test.describe('own calendar (Austin, on Chicago time)', () => {
    test.use({ timezoneId: 'America/Chicago' })

    test('the month action row sits right under the grid, never over it', async ({ page }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await openOwn(page)
      const share = page.locator('[data-share="month"]:visible')
      await expect(share).toHaveText(/^Share my [A-Z]\w+$/)
      const add = page.locator('[data-add="month"]:visible')
      // One or two good days left: the button names them. None left: the row is about the next month, once
      // that is loaded; until then there is no button (never a dead one).
      if (await add.count())
        await expect(add).toHaveText(/^Add \w+('s good days| \d+( and \d+)?) to my calendar$/)
      // Under the month card stands the chosen day, then the closed question "What do you need a day for?",
      // then the action row.
      const row = await share.evaluate((el) => {
        const before = (r: Element) => r.previousElementSibling as HTMLElement | null
        let r: HTMLElement | null = el.parentElement
        while (r && before(r)?.dataset.testid !== 'purpose') r = r.parentElement
        const day = r && before(before(r)!)
        const card = day?.dataset.testid === 'day-card' ? before(day) : null
        return card?.getAttribute('aria-labelledby') === 'fc-mtitle'
          ? r!.getBoundingClientRect().top
          : null
      })
      expect(row, 'month card, day, question, action row').not.toBeNull()
      const g = await grid(page).boundingBox()
      expect(row!, 'action row starts below the month card').toBeGreaterThanOrEqual(
        g!.y + g!.height - 0.5
      )
      // Own calendar: the header names the chart, not an example.
      // Phones: the birthday line alone says whose calendar this is.
      await expect(page.getByText(/^Born Austin · /).filter({ visible: true })).toBeVisible()
      await expect(page.getByTestId('make-mine')).toHaveCount(0)
    })

    test('"What do you need a day for?" is closed until tapped, and a date opens the window of that day', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await openOwn(page)
      const need = page.getByTestId('purpose')
      const things = need.locator('[data-purpose]')
      await expect(things.first()).toBeHidden()
      expect((await need.boundingBox())!.height, 'one line while closed').toBeLessThan(72)
      await need.getByText('What do you need a day for?').click()
      await expect(things).toHaveCount(8)
      // Every thing has an answer: dates, or an honest sentence. None of the dates is a day to take it easy.
      for (const thing of await things.all()) {
        await thing.click()
        await expect(thing).toHaveAttribute('aria-pressed', 'true')
        const rows = need.locator('[data-purpose-day]')
        if (!(await rows.count()))
          await expect(need).toContainText(/No pick (left )?for this in \w+/)
        for (const row of await rows.filter({ hasNotText: 'Better not' }).all()) {
          const cell = grid(page).locator(
            `[data-iso="${await row.getAttribute('data-purpose-day')}"]`
          )
          if (await cell.count()) await expect(cell).not.toHaveAttribute('data-k', 'easy')
        }
      }
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth),
        'no sideways scrolling'
      ).toBeLessThanOrEqual(0)
      for (const thing of await things.all()) {
        await thing.click()
        const row = need.locator('[data-purpose-day]').first()
        if (!(await row.count())) continue
        await row.click()
        await expect(sheet(page)).toBeVisible()
        await page.keyboard.press('Escape')
        await expect(row).toBeFocused()
        break
      }
    })

    for (const size of [
      { width: 390, height: 844 },
      { width: 360, height: 740 },
    ])
      test(`closing a day opened from the list keeps the visitor's place (${size.width}x${size.height})`, async ({
        page,
      }) => {
        await page.setViewportSize(size)
        await openOwn(page)
        const need = page.getByTestId('purpose')
        await need.getByText('What do you need a day for?').click()
        const rows = need.locator('[data-purpose-day]')
        for (const thing of await need.locator('[data-purpose]').all()) {
          await thing.click()
          if (await rows.count()) break
        }
        const row = rows.first()
        await row.scrollIntoViewIfNeeded()
        const y = () => page.evaluate(() => Math.round(window.scrollY))
        await page.evaluate(() => window.scrollBy(0, 120))
        const at = await y()
        expect(at, 'the list stands below the first screen').toBeGreaterThan(0)
        const url = page.url()
        for (const close of ['X', 'Escape', 'Back'] as const) {
          await row.click()
          await expect(sheet(page).getByRole('button', { name: 'Close' })).toBeFocused()
          // The window answers for the thing that was picked, with the reason of the list.
          await expect(sheet(page).getByTestId('day-pick')).toBeVisible()
          // Two things keep the place: the lock is on <html>, and the browser puts the page back when the
          // window's history entry goes. This line is for the first one.
          expect(await y(), 'the page behind the open window stands still').toBe(at)
          if (close === 'X') await sheet(page).getByRole('button', { name: 'Close' }).click()
          else if (close === 'Escape') await page.keyboard.press('Escape')
          else await page.goBack()
          await expect(sheet(page)).toBeHidden()
          await page.waitForTimeout(300)
          expect(await y(), `page position after ${close}`).toBe(at)
          await expect(row).toBeFocused()
          expect(page.url(), `still the calendar after ${close}`).toBe(url)
        }
      })

    test("month export: the month's good days as one calendar file, the same days the grid marks", async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 900 })
      await openOwn(page)
      const t = todayIn('America/Chicago')
      const add = page.locator('[data-add="month"]:visible')
      test.skip(await add.isDisabled(), 'no good days left this month')
      // The drawn good and best days from today on.
      const marked = await grid(page)
        .locator('[data-iso]')
        .evaluateAll(
          (els, todayIso) =>
            els
              .filter((el) => /^(good|best)$/.test(el.getAttribute('data-mark') ?? ''))
              .map((el) => el.getAttribute('data-iso') ?? '')
              .filter((iso) => iso >= todayIso)
              .map((iso) => iso.replace(/-/g, '')),
          t.iso
        )
      const [download] = await Promise.all([page.waitForEvent('download'), add.click()])
      expect(download.suggestedFilename()).toBe(`destinypal-good-days-${t.ym}.ics`)
      const ics = await readFile((await download.path())!, 'utf8')
      const starts = [...ics.matchAll(/DTSTART;VALUE=DATE:(\d{8})/g)].map((x) => x[1])
      expect(starts.length).toBeGreaterThan(0)
      // Exactly the grid's good and best days from today on, in order.
      expect(starts).toEqual(marked)
      const unfolded = ics.replace(/\r\n /g, '')
      expect(unfolded.split('A reading is a tendency\\, not a promise.').length - 1).toBe(
        starts.length
      )
      expect(ics).not.toMatch(AUSTIN_BITS)
      await expect(page.getByText(`Saved ${starts.length} good day`)).toBeVisible()
    })

    test('funnel events fire from their places', async ({ page, context, baseURL }) => {
      const events: string[] = []
      await page.route('**/api/track/funnel', async (route) => {
        try {
          events.push(String(JSON.parse(route.request().postData() ?? '{}').event))
        } catch {
          events.push('?')
        }
        await route.fulfill({ status: 204, body: '' })
      })
      // Pack 2's share routes (month: /api/calendar/share, day: /api/calendar/day/share), stubbed:
      // a link comes back; no share sheet, so the link is copied. Each link counts once.
      const shareBodies: string[] = []
      await page.route(/\/api\/calendar\/(day\/)?share$/, (route) => {
        shareBodies.push(route.request().postData() ?? '')
        const token = route.request().url().includes('/day/') ? 'e2eDayToken01' : 'e2eMonthToken01'
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ data: { url: `${baseURL ?? ''}/r/${token}` } }),
        })
      })
      await context.grantPermissions(['clipboard-read', 'clipboard-write'])
      await page.addInitScript(() => {
        Object.defineProperty(Navigator.prototype, 'share', {
          value: undefined,
          configurable: true,
        })
      })
      await page.setViewportSize({ width: 390, height: 844 })
      await openOwn(page)
      const count = (e: string) => events.filter((x) => x === e).length
      await expect.poll(() => count('calendar.shown'), { timeout: 30_000 }).toBe(1)

      // The Today card → day_open.
      await todayCard(page)
        .getByRole('button', { name: /^Today, / })
        .click()
      await expect(sheet(page)).toBeVisible()
      await expect.poll(() => count('calendar.day_open')).toBe(1)
      // The fold → why_open.
      await sheet(page).locator('summary', { hasText: 'More about this day' }).click()
      await expect.poll(() => count('calendar.why_open')).toBe(1)
      // Share this day (outside the fold) → share, once the link is copied.
      const shareDay = sheet(page).locator('[data-share="day"]')
      expect(
        await shareDay.evaluate((el) => !!el.closest('details')),
        'Share this day is not inside the fold'
      ).toBe(false)
      await shareDay.click()
      await expect.poll(() => count('calendar.share')).toBe(1)
      await expect(page.getByText('Link copied')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(sheet(page)).toBeHidden()
      await page.waitForTimeout(300)
      // A cell → day_open.
      const t = todayIn('America/Chicago')
      await grid(page).locator(`[data-iso]:not([data-iso="${t.iso}"])`).first().click()
      await expect(sheet(page)).toBeVisible()
      await expect.poll(() => count('calendar.day_open')).toBe(2)
      await page.keyboard.press('Escape')
      await expect(sheet(page)).toBeHidden()
      await page.waitForTimeout(300)

      // The month add → add_to_calendar.
      const add = page.locator('[data-add="month"]:visible')
      if (await add.count()) {
        await Promise.all([page.waitForEvent('download'), add.click()])
        await expect.poll(() => count('calendar.add_to_calendar')).toBe(1)
      }
      // 'Share my January' (in the month action row) → share, a second link.
      await page.locator('[data-share="month"]:visible').click()
      await expect.poll(() => count('calendar.share')).toBe(2)
      // What goes to the share routes is display text only, never the birth query.
      expect(shareBodies).toHaveLength(2)
      for (const b of shareBodies) expect(b).not.toMatch(AUSTIN_BITS)

      // Next month → month_switch.
      await page.getByRole('button', { name: 'Next month' }).click()
      await expect(title(page)).toHaveText(new RegExp(`^${monthName(t.nextYm)}\\s`), {
        timeout: 60_000,
      })
      await expect.poll(() => count('calendar.month_switch')).toBe(1)

      // The 2027 link lives in the footer only, outside the fold → year_click.
      const year = page.locator('[data-testid="calendar-foot"] a[data-cross="year"]')
      if (await year.count()) {
        expect(await year.evaluate((el) => !!el.closest('details'))).toBe(false)
        await page.route('**/2027', (route) =>
          route.fulfill({ status: 200, contentType: 'text/html', body: '<p>2027</p>' })
        )
        await year.click()
        await expect.poll(() => count('calendar.year_click')).toBe(1)
      }
      // Shown once per view, not once per action.
      expect(count('calendar.shown')).toBe(1)
    })
  })

  test.describe('a Chicago-born person on Chicago time', () => {
    test.use({ timezoneId: 'America/Chicago' })

    test('/calendar with a birth query draws that person in the new design', async ({ page }) => {
      await openOwn(page, US_QUERY)
      const t = todayIn('America/Chicago')
      await expect(title(page)).toHaveText(new RegExp(`^${t.name}\\s`))
      // The zone line lives in the closed 'How this calendar works' fold of the footer.
      await expect(page.getByTestId('calendar-foot')).toContainText(
        'Days and hours are in your local time (US Central).'
      )
      // Same place as the birthplace: nothing to switch.
      await expect(page.getByRole('button', { name: /Change which clock/ })).toHaveCount(0)
    })
  })

  test('/calendar/preview says it is a sample and links to your own (owner T5)', async ({
    page,
  }) => {
    // On a phone (the laptop's day panel is sticky beside the grid by design).
    await page.setViewportSize({ width: 390, height: 844 })
    await openPreview(page)
    await expect(
      page.getByText('Example: a sample birthday', { exact: true }).filter({ visible: true })
    ).toBeVisible()
    const mine = page.getByTestId('make-mine').filter({ visible: true })
    await expect(mine).toBeVisible()
    await expect(mine).toHaveText('Make yours')
    await expect(mine).toHaveAttribute('href', '/calendar')
    // The example has no month action row and nothing floating over the grid.
    await expect(page.locator('[data-share="month"], [data-add="month"]')).toHaveCount(0)
    const fixed = await page.evaluate(() => {
      let r = document.querySelector('#fc-mtitle') as HTMLElement | null
      while (r && !r.querySelector('[data-testid="calendar-foot"]')) r = r.parentElement
      if (!r) return ['no page root']
      return Array.from(r.querySelectorAll<HTMLElement>('*'))
        .filter((e) => /fixed|sticky/.test(getComputedStyle(e).position))
        .map((e) => e.tagName)
    })
    expect(fixed, 'no fixed or sticky parts on the calendar page').toEqual([])
  })

  // 성장 계획 #4 — 처음 온 사람: 약속 한 줄 · 'Example' 표가 붙은 예시 달 · 폼. 예시는 내 풀이처럼
  // 보이지 않는다(정식 달력 제목 없음, 'Example' 이름표, 예시 달력 전체로 가는 링크).
  test('/calendar without a birth shows a labeled example, then asks (no sample reading)', async ({
    page,
  }) => {
    await prepare(page)
    await page.goto('/calendar', { waitUntil: 'domcontentloaded' })
    await expect(
      page.getByRole('heading', {
        name: 'Your good and take-it-easy days this month, with the reason for each.',
      })
    ).toBeVisible({ timeout: 60_000 })
    await expect(page.getByText('Free, no sign-in.')).toBeVisible()
    // Visible: React can hold a second, hidden copy for a moment while the page streams.
    const peek = page.getByTestId('sample-peek').filter({ visible: true })
    await expect(peek.getByText('Example', { exact: true })).toBeVisible({ timeout: 60_000 })
    await expect(peek.getByTestId('see-example')).toHaveAttribute('href', '/calendar/preview')
    // One day of it stands under the month as its picture.
    await expect(peek.locator('[data-kind][data-state]')).toBeVisible()
    // The example month draws the same marks from the engine kind as the real grid.
    const marks = await peek
      .locator('[data-kind][data-mark]')
      .evaluateAll((els) =>
        els.map((el) => [el.getAttribute('data-kind') ?? '', el.getAttribute('data-mark') ?? ''])
      )
    expect(marks.length).toBeGreaterThanOrEqual(28)
    for (const [k, mark] of marks) expect(mark, k).toBe(DRAWN[k])
    await expect(page.getByRole('button', { name: 'See my calendar' })).toBeVisible()
    await expect(title(page)).toHaveCount(0)
    // The form is a part of the page, not a window: there is nothing to cancel, the example is one link.
    await peek.getByTestId('see-example').click()
    await expect(page).toHaveURL(/\/calendar\/preview$/, { timeout: 60_000 })
  })

  test('GET /api/calendar/month validates before building', async ({ request }) => {
    // The route allows 20 calls a minute per client; the browser tests above spend some of that.
    // Wait for the window once if it is used up, so this test checks validation, not the limit.
    const get = async (url: string) => {
      const res = await request.get(url)
      if (res.status() !== 429) return res
      const reset = Number(res.headers()['x-ratelimit-reset'] ?? 0) * 1000
      await new Promise((r) => setTimeout(r, Math.min(61_000, Math.max(1000, reset - Date.now()))))
      return request.get(url)
    }
    test.setTimeout(180_000)
    const t = todayIn('America/Chicago')
    const bad = await get(`/api/calendar/month?ym=2026-13&${US_QUERY}`)
    expect(bad.status()).toBe(422)
    const badBirth = await get(`/api/calendar/month?ym=${t.ym}&date=1850-01-01`)
    expect(badBirth.status()).toBe(422)
    const [y] = t.ym.split('-').map(Number)
    const far = await get(`/api/calendar/month?ym=${y + 2}-01&${US_QUERY}`)
    expect(far.status()).toBe(422)
    const anon = await get(`/api/calendar/month?ym=${t.ym}`)
    expect(anon.status()).toBe(401)
    const ok = await get(`/api/calendar/month?ym=${t.ym}&${US_QUERY}`)
    expect(ok.status()).toBe(200)
    const text = await ok.text()
    expect(text).not.toMatch(/1991-04-18|08:20|41\.87|-87\.62/)
  })

  test.describe('date basis: the Seoul-born sample viewed from Los Angeles', () => {
    test.use({ timezoneId: 'America/Los_Angeles' })

    const footer = (page: Page) => page.getByTestId('calendar-foot')
    const change = (page: Page) => page.getByRole('button', { name: /Change which clock/ })
    /** The zone line and 'Change' live in the footer's 'How this calendar works' fold. */
    const openHow = (page: Page) =>
      // A tap before the page has woken up can be lost, so look again until the button is there.
      expect(async () => {
        const how = footer(page).locator('details')
        if (!(await how.evaluate((d) => (d as HTMLDetailsElement).open)))
          await how.locator('summary').click()
        await expect(change(page)).toBeVisible({ timeout: 2_000 })
      }).toPass({ timeout: 30_000 })

    test('days follow Los Angeles time, and the birthplace switch sticks', async ({
      page,
      context,
    }) => {
      await openPreview(page)
      // First paint has no cookie yet (birthplace); the page writes dp_tz from the browser and
      // refreshes once into Los Angeles time.
      await expect(footer(page)).toContainText(
        'Days and hours are in your local time (US Pacific). The example’s birth chart uses the clock at the birthplace (Seoul time).',
        { timeout: 60_000 }
      )
      const la = todayIn('America/Los_Angeles')
      await expect(page.locator(`[data-iso="${la.iso}"]`).first()).toHaveAttribute(
        'aria-current',
        'date'
      )
      // The page stores the zone URL-encoded (document.cookie); the server decodes it.
      const tzCookie = (await context.cookies()).find((c) => c.name === 'dp_tz')?.value ?? ''
      expect(decodeURIComponent(tzCookie)).toBe('America/Los_Angeles')

      // Switch to birthplace time.
      await openHow(page)
      await change(page).click()
      const dialog = page.getByRole('dialog', { name: 'Which clock should your calendar use?' })
      await expect(dialog).toBeVisible()
      await dialog.getByRole('radio', { name: 'Where I was born (Seoul time)' }).check()
      await dialog.getByRole('button', { name: 'Done', exact: true }).click()
      // The example is counted on its birth city's clock; the page does not claim the viewer is there.
      await expect(footer(page)).toContainText(
        'Days follow Seoul time, where the example person was born.',
        {
          timeout: 60_000,
        }
      )
      const seoul = todayIn('Asia/Seoul')
      await expect(page.locator(`[data-iso="${seoul.iso}"]`).first()).toHaveAttribute(
        'aria-current',
        'date'
      )
      expect((await context.cookies()).find((c) => c.name === 'dp_basis')?.value).toBe('birth')

      // It persists across a reload.
      await page.reload({ waitUntil: 'domcontentloaded' })
      await expect(footer(page)).toContainText(
        'Days follow Seoul time, where the example person was born.',
        {
          timeout: 60_000,
        }
      )

      // And switches back.
      await openHow(page)
      const again = page.getByRole('dialog', { name: 'Which clock should your calendar use?' })
      // Right after a reload the first tap can come before the page has woken up.
      await expect(async () => {
        if (!(await again.isVisible())) await change(page).click()
        await expect(again).toBeVisible({ timeout: 2_000 })
      }).toPass({ timeout: 30_000 })
      await again.getByRole('radio', { name: 'Where I am now (US Pacific time)' }).check()
      await again.getByRole('button', { name: 'Done', exact: true }).click()
      await expect(footer(page)).toContainText(
        'Days and hours are in your local time (US Pacific).',
        {
          timeout: 60_000,
        }
      )
    })

    test('other months come back in the same clock', async ({ page }) => {
      const zones: (string | null)[] = []
      page.on('request', (r) => {
        if (r.url().includes('/api/calendar/month?')) {
          zones.push(new URL(r.url()).searchParams.get('vtz'))
        }
      })
      await openPreview(page)
      await expect(footer(page)).toContainText('in your local time', { timeout: 60_000 })
      await page.getByRole('button', { name: 'Next month' }).click()
      // Clicked or prefetched when idle — either way the request names the Los Angeles clock.
      await expect.poll(() => zones.includes('America/Los_Angeles'), { timeout: 60_000 }).toBe(true)
    })
  })
})
