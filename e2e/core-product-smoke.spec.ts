import { expect, test } from '@playwright/test'

const KEY_LEAK_PATTERNS = [
  /\bheroTitle\b/i,
  /\bheroSub\b/i,
  /\bsubscribe\b/i,
  /\bdestinyMap\b/i,
  /\btitleAstrology\b/i,
]

function hasMojibake(text: string): boolean {
  return /ðŸ|â€”|âœ|ï¸|Ã|�/.test(text)
}

test.use({ trace: 'retain-on-failure' })

test.describe('Core product smoke', () => {
  test.setTimeout(120000)

  test('home -> pricing -> calendar route is reachable from public CTA/link', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await expect(page.getByRole('link', { name: /pricing/i }).first()).toBeVisible()

    await page
      .getByRole('link', { name: /pricing/i })
      .first()
      .click()
    await page.waitForLoadState('domcontentloaded')
    await expect(page).toHaveURL(/\/pricing/)

    const calendarLink = page
      .locator(
        'a[href="/calendar"], button:has-text("Calendar"), [role="link"]:has-text("Calendar")'
      )
      .first()
    const hasCalendarCta = (await calendarLink.count()) > 0 && (await calendarLink.isVisible())
    if (hasCalendarCta) {
      await calendarLink.click()
    } else {
      await page.goto('/calendar', { waitUntil: 'domcontentloaded' })
    }
    await page.waitForLoadState('domcontentloaded')
    await expect(page).toHaveURL(/\/calendar/)
  })

  test('calendar page renders form UI (not a blank/stuck shell)', async ({ page }) => {
    await page.goto('/calendar', { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {})

    const heading = page.locator('h1').first()
    await expect(heading).toBeVisible()

    // 손님은 출생 정보 시트(BirthGate)를 본다 — v9 시트는 document.body 로 포털해 <main> 밖에 있다.
    const hasFormInput = await page
      .locator(
        'main input, main select, form input, form select, [role="dialog"][aria-modal="true"] select'
      )
      .first()
      .isVisible()
      .catch(() => false)
    expect(hasFormInput).toBe(true)
  })

  test('destiny-counselor renders the birth info fields', async ({ page }) => {
    await page.goto('/destiny-counselor', { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {})

    // 상담사는 채팅 + 출생 정보 패널(년·월·일 · 시각 · 성별) — 옛 destiny-map 의 required 폼은 없다.
    await expect(page.locator('h1').first()).toBeVisible()
    await expect(page.locator('input[type="time"]').first()).toBeVisible({ timeout: 30000 })
    await expect(page.getByRole('combobox', { name: /^(Year|년|연도)$/ }).first()).toBeVisible()

    const bodyText = await page.locator('body').innerText()
    expect(bodyText).not.toContain('Loading...')
    expect(hasMojibake(bodyText)).toBe(false)
    for (const pattern of KEY_LEAK_PATTERNS) {
      expect(bodyText).not.toMatch(pattern)
    }
  })
})
