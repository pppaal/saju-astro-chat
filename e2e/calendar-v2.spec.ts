/**
 * Fortune calendar v2 (on by default) — the "real calendar" screen, end to end.
 *
 * Runs unless the server under test has the kill switch on (CALENDAR_V2=off). The calendar config
 * starts its own server and passes the flag through, so run it with:
 *   npm run test:e2e:calendar
 * With CALENDAR_V2=off these tests skip and e2e/calendar-flow.spec.ts covers the old screen.
 *
 * Checks the owner asked for: on a 390x844 phone the Today card comes first and the month grid still
 * sits above the fold, a day opens
 * as a sheet, month navigation goes through GET /api/calendar/month (built on tap, next month
 * prefetched when the page is idle), and the calendar files are all-day notes in plain words with
 * no birth details and the fixed "tendency, not a promise" line.
 *
 * Synthetic people only: the sample person (1995-02-09 06:40, Seoul) and one made-up US birth.
 * No database is needed: calendar caches fail soft and the engine builds on the request.
 */
import { test, expect, type Page } from '@playwright/test'
import { readFile } from 'node:fs/promises'

// On unless the kill switch is set (src/lib/config/calendarV2.ts).
const V2 = !['off', '0', 'false'].includes((process.env.CALENDAR_V2 ?? '').trim().toLowerCase())

const SAMPLE_QUERY = 'date=1995-02-09&time=06:40&gender=male&lat=37.5665&lng=126.978&tz=Asia/Seoul'
const US_QUERY =
  'date=1991-04-18&time=08:20&gender=female&lat=41.8781&lng=-87.6298&tz=America/Chicago'
const DISCLAIMER = 'A reading is a tendency, not a promise.'
const BIRTH_BITS = /1995|06:40|0640|37\.56|126\.97|Seoul|Asia\/Seoul/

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

async function openPreview(page: Page) {
  await prepare(page)
  await page.goto('/calendar/preview', { waitUntil: 'domcontentloaded' })
  await expect(title(page)).toBeVisible({ timeout: 60_000 })
  await dismissConsent(page)
}

test.describe('Fortune calendar v2', () => {
  test.skip(!V2, 'CALENDAR_V2 is off for this server — see e2e/calendar-flow.spec.ts')
  // Days follow where the viewer is now (date basis). The sample person was born in Seoul, so a
  // browser on Seoul time sees the same days as the birthplace — the checks below compute today
  // in Seoul. The date-basis describe at the end moves the browser to Los Angeles.
  test.use({ timezoneId: 'Asia/Seoul' })

  test.describe('on a 390x844 phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })

    test('Today card first, then the whole month grid above the fold, with the month title in full', async ({
      page,
    }) => {
      await openPreview(page)
      const t = todayIn('Asia/Seoul')
      await expect(title(page)).toHaveText(new RegExp(`^${t.name}\\s+\\d{4}$`))

      // Phones: the Today card comes first (audit F6), above the month card.
      const todayCard = page.locator('section[aria-label="Today"]:visible')
      await expect(todayCard).toBeVisible()
      const today = await todayCard.boundingBox()
      const box = await grid(page).boundingBox()
      expect(today, 'Today card is laid out').not.toBeNull()
      expect(box, 'month grid card is laid out').not.toBeNull()
      expect(today!.y).toBeGreaterThanOrEqual(0)
      expect(today!.y + today!.height).toBeLessThanOrEqual(box!.y)

      // Every day of the month (the grid of days) is on the first screen; the key below may not be.
      const days = await grid(page).getByRole('group').boundingBox()
      expect(
        days!.y + days!.height,
        'day grid bottom edge within the first screen'
      ).toBeLessThanOrEqual(844)

      // The last day of the month (the lowest row) is on the first screen too.
      const lastCell = grid(page).locator('[data-iso]').last()
      const last = await lastCell.boundingBox()
      expect(last!.y + last!.height).toBeLessThanOrEqual(844)

      // The title is not cut off ('January 2…').
      const clipped = await title(page).evaluate((el) =>
        Array.from(el.querySelectorAll('span')).some((s) => s.scrollWidth > s.clientWidth + 1)
      )
      expect(clipped).toBe(false)

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - window.innerWidth
      )
      expect(overflow).toBeLessThanOrEqual(0)
    })

    test('a tapped day opens as a sheet; Escape closes it and returns focus', async ({ page }) => {
      await openPreview(page)
      const t = todayIn('Asia/Seoul')
      const today = page.locator(`[data-iso="${t.iso}"]`)
      await expect(today).toHaveAttribute('aria-current', 'date')
      await today.click()

      const sheet = page.getByRole('dialog', { name: /Day reading/ })
      await expect(sheet).toBeVisible()
      await expect(sheet.getByRole('button', { name: 'Close' })).toBeFocused()
      await expect(sheet).toContainText('Why this day?')
      // Right under the day sentence: one plain 'Why:' sentence and the 'What set' dots. The
      // evidence card waits in a closed 'See every reason' fold that the keyboard opens.
      await expect(sheet).toContainText(/Why: In saju, /)
      await expect(sheet.getByRole('img', { name: /^What set today: / })).toBeVisible()
      await expect(sheet.getByRole('region', { name: 'See every reason' })).toBeHidden()
      const every = sheet.locator('summary', { hasText: 'See every reason' })
      await every.focus()
      await page.keyboard.press('Enter')
      await expect(sheet.getByRole('region', { name: 'See every reason' })).toBeVisible()
      await expect(sheet).not.toContainText(/\bagree/i)
      await expect(sheet).toContainText(/Good for/)
      await expect(sheet).toContainText(/Try not to/)
      await expect(sheet).not.toContainText(/Go easy on/)

      // The sheet sits on the bottom edge (a global mobile dialog rule once pinned it to the top).
      await page.waitForTimeout(400)
      const sb = await sheet.boundingBox()
      expect(
        Math.abs(sb!.y + sb!.height - 844),
        'sheet bottom = screen bottom'
      ).toBeLessThanOrEqual(1)
      expect(sb!.y, 'sheet does not start at the top edge').toBeGreaterThan(0)
      // The page behind is inert and does not scroll.
      expect(await page.evaluate(() => document.body.style.overflow)).toBe('hidden')
      // The calendar body behind the sheet is inert (the site layout owns the one <main>).
      expect(await title(page).evaluate((el) => !!el.closest('[inert]'))).toBe(true)
      expect(await page.locator('main').count(), 'one main landmark').toBe(1)

      await page.keyboard.press('Escape')
      await expect(sheet).toBeHidden()
      await expect(today).toBeFocused()
    })

    test('grid cells keep their own padding: holiday names and day words are not clipped', async ({
      page,
    }) => {
      await openPreview(page)
      const cells = grid(page).locator('[data-iso]')
      const pad = await cells.first().evaluate((el) => getComputedStyle(el).paddingLeft)
      expect(pad).toBe('0px')
      const clippedSpans = () =>
        grid(page).evaluate((g) =>
          Array.from(g.querySelectorAll<HTMLElement>('[data-iso] span'))
            .filter(
              (s) =>
                s.offsetParent !== null &&
                (s.scrollWidth > s.clientWidth + 1 || s.scrollHeight > s.clientHeight + 1)
            )
            .map((s) => s.textContent)
        )
      expect(await clippedSpans(), '390px, this month').toEqual([])
      await page.setViewportSize({ width: 320, height: 640 })
      expect(await clippedSpans(), '320px, this month').toEqual([])
      // The next month too (from December this is January, with "New Year's" and "MLK Day").
      const next = monthName(todayIn('Asia/Seoul').nextYm)
      await page.getByRole('button', { name: 'Next month' }).click()
      await expect(title(page)).toHaveText(new RegExp(`^${next}\\s`), { timeout: 30_000 })
      expect(await clippedSpans(), `320px, ${next}`).toEqual([])
      await page.setViewportSize({ width: 390, height: 844 })
      expect(await clippedSpans(), `390px, ${next}`).toEqual([])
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

    await page.getByRole('button', { name: 'Today' }).click()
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
    const panel = page.locator('aside[aria-label="Day reading"]')
    await panel.getByRole('button', { name: 'Add to calendar' }).click()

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

  test("month export: the month's good days as one calendar file", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 })
    await openPreview(page)
    const t = todayIn('Asia/Seoul')
    const add = page.getByRole('button', { name: `Add ${t.name}'s good days to my calendar` })
    test.skip(await add.isDisabled(), 'no good days left this month')
    const [download] = await Promise.all([page.waitForEvent('download'), add.click()])
    expect(download.suggestedFilename()).toBe(`destinypal-good-days-${t.ym}.ics`)
    const ics = await readFile((await download.path())!, 'utf8')
    const starts = [...ics.matchAll(/DTSTART;VALUE=DATE:(\d{8})/g)].map((x) => x[1])
    expect(starts.length).toBeGreaterThan(0)
    // Only this month, from today on, in order.
    const todayCompact = t.iso.replace(/-/g, '')
    for (const d of starts) {
      expect(d.slice(0, 6)).toBe(t.ym.replace('-', ''))
      expect(d >= todayCompact).toBe(true)
    }
    expect([...starts].sort()).toEqual(starts)
    const unfolded = ics.replace(/\r\n /g, '')
    expect(unfolded.split('A reading is a tendency\\, not a promise.').length - 1).toBe(
      starts.length
    )
    expect(ics).not.toMatch(BIRTH_BITS)
  })

  test.describe('a Chicago-born person on Chicago time', () => {
    test.use({ timezoneId: 'America/Chicago' })

    test('/calendar with a birth query draws that person in the new design', async ({ page }) => {
      await prepare(page)
      await page.goto(`/calendar?${US_QUERY}`, { waitUntil: 'domcontentloaded' })
      await expect(title(page)).toBeVisible({ timeout: 60_000 })
      const t = todayIn('America/Chicago')
      await expect(title(page)).toHaveText(new RegExp(`^${t.name}\\s`))
      await expect(page.locator('footer')).toContainText(
        'Dates and hours follow Chicago time, where you were born.'
      )
      // Same place as the birthplace: nothing to switch.
      await expect(page.getByRole('button', { name: /Change which clock/ })).toHaveCount(0)
    })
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
    const peek = page.getByTestId('sample-peek')
    await expect(peek.getByText('Example', { exact: true })).toBeVisible({ timeout: 60_000 })
    await expect(peek.getByTestId('see-example')).toHaveAttribute('href', '/calendar/preview')
    await expect(page.getByRole('button', { name: 'See my calendar' })).toBeVisible()
    await expect(title(page)).toHaveCount(0)
    await page.getByRole('button', { name: 'Cancel' }).click()
    await expect(page).toHaveURL(/\/calendar\/preview$/)
  })

  test('GET /api/calendar/month validates before building', async ({ request }) => {
    const t = todayIn('America/Chicago')
    const bad = await request.get(`/api/calendar/month?ym=2026-13&${US_QUERY}`)
    expect(bad.status()).toBe(422)
    const badBirth = await request.get(`/api/calendar/month?ym=${t.ym}&date=1850-01-01`)
    expect(badBirth.status()).toBe(422)
    const [y] = t.ym.split('-').map(Number)
    const far = await request.get(`/api/calendar/month?ym=${y + 2}-01&${US_QUERY}`)
    expect(far.status()).toBe(422)
    const anon = await request.get(`/api/calendar/month?ym=${t.ym}`)
    expect(anon.status()).toBe(401)
    const ok = await request.get(`/api/calendar/month?ym=${t.ym}&${US_QUERY}`)
    expect(ok.status()).toBe(200)
    const text = await ok.text()
    expect(text).not.toMatch(/1991-04-18|08:20|41\.87|-87\.62/)
  })
  test.describe('date basis: the Seoul-born sample viewed from Los Angeles', () => {
    test.use({ timezoneId: 'America/Los_Angeles' })

    const footer = (page: Page) => page.locator('footer')
    const change = (page: Page) => page.getByRole('button', { name: /Change which clock/ })

    test('days follow Los Angeles time, and the birthplace switch sticks', async ({
      page,
      context,
    }) => {
      await openPreview(page)
      // First paint has no cookie yet (birthplace); the page writes dp_tz from the browser and
      // refreshes once into Los Angeles time.
      await expect(footer(page)).toContainText(
        'Days and hours follow Los Angeles time, where you are now. Your birth chart uses Seoul, where you were born.',
        { timeout: 60_000 }
      )
      await expect(page.getByText('Los Angeles time', { exact: false }).first()).toBeVisible()
      const la = todayIn('America/Los_Angeles')
      await expect(page.locator(`[data-iso="${la.iso}"]`).first()).toHaveAttribute(
        'aria-current',
        'date'
      )
      // The page stores the zone URL-encoded (document.cookie); the server decodes it.
      const tzCookie = (await context.cookies()).find((c) => c.name === 'dp_tz')?.value ?? ''
      expect(decodeURIComponent(tzCookie)).toBe('America/Los_Angeles')

      // Switch to birthplace time.
      await change(page).click()
      const dialog = page.getByRole('dialog', { name: 'Which clock should your calendar use?' })
      await expect(dialog).toBeVisible()
      await dialog.getByRole('radio', { name: 'Where I was born (Seoul)' }).check()
      await dialog.getByRole('button', { name: 'Done', exact: true }).click()
      await expect(footer(page)).toContainText(
        'Dates and hours follow Seoul time, where you were born.',
        { timeout: 60_000 }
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
        'Dates and hours follow Seoul time, where you were born.',
        { timeout: 60_000 }
      )

      // And switches back.
      await change(page).click()
      const again = page.getByRole('dialog', { name: 'Which clock should your calendar use?' })
      await again.getByRole('radio', { name: 'Where I am now (Los Angeles)' }).check()
      await again.getByRole('button', { name: 'Done', exact: true }).click()
      await expect(footer(page)).toContainText('Days and hours follow Los Angeles time', {
        timeout: 60_000,
      })
    })

    test('other months come back in the same clock', async ({ page }) => {
      const zones: (string | null)[] = []
      page.on('request', (r) => {
        if (r.url().includes('/api/calendar/month?')) {
          zones.push(new URL(r.url()).searchParams.get('vtz'))
        }
      })
      await openPreview(page)
      await expect(footer(page)).toContainText('where you are now', { timeout: 60_000 })
      await page.getByRole('button', { name: 'Next month' }).click()
      // Clicked or prefetched when idle — either way the request names the Los Angeles clock.
      await expect.poll(() => zones.includes('America/Los_Angeles'), { timeout: 60_000 }).toBe(true)
    })
  })
})
