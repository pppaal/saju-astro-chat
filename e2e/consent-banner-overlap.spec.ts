import { test, expect, type Page } from '@playwright/test'

/**
 * 첫 방문 쿠키 배너가 각 페이지의 메인 동작을 덮지 않는다.
 *
 * 배너(z-index 1000, 화면 아래 고정)가 떠 있는 동안 — 실사이트 측정(iPhone 14, 390×664):
 *  - 타로 · 운명 상담사 · 궁합 상담사의 질문 칸과 보내기 버튼이 배너 밑에 깔려, 탭이 배너로 갔다.
 *  - 생년월일 모달(/calendar · /destiny · /2027)의 'See my reading' / Cancel 이 배너 밑이었다.
 *  - 홈 'Explore readings' 가 sticky 입력창 밑에 37px 깔렸다.
 *  - 데스크톱 홈 · 상담사 입력창 가운데를 누르면 배너가 눌렸다.
 * 이제 입력창은 배너 위로 서고(--bottom-overlay-h), 모달이 떠 있는 동안 배너는 비켜 섰다가 모달이
 * 닫히면 돌아온다. 여기서는 각 컨트롤의 가운데와 양 끝을 elementFromPoint 로 찍어 그 컨트롤이
 * 잡히는지, 배너가 여전히 보이고 두 버튼이 눌리는지 본다.
 */

const BANNER = '[data-bottom-card="consent"]'
const MODAL = '[role="dialog"][aria-modal="true"]'
const SEND = 'button[class*="sendButton"]'

/** 마지막으로 보이는 `selector` 요소의 왼끝 · 가운데 · 오른끝이 그 요소로 잡히면 'ok'. */
function hitTest(page: Page, selector: string): Promise<string> {
  return page.evaluate((sel) => {
    const els = [...document.querySelectorAll(sel)].filter(
      (e) => e.getBoundingClientRect().width > 0
    )
    const el = els[els.length - 1]
    if (!el) return 'missing'
    const b = el.getBoundingClientRect()
    const y = b.top + b.height / 2
    for (const x of [b.left + 3, b.left + b.width / 2, b.right - 3]) {
      const hit = x < innerWidth && y < innerHeight ? document.elementFromPoint(x, y) : null
      if (!hit || !(hit === el || el.contains(hit))) {
        const who = hit?.closest('[data-bottom-card]') ? 'the cookie banner' : hit?.tagName
        return `covered at (${Math.round(x)}, ${Math.round(y)}) by ${who ?? 'nothing (off screen)'}`
      }
    }
    return 'ok'
  }, selector)
}

async function expectTappable(page: Page, selector: string) {
  // 배너가 뜬 뒤 높이를 재서(ResizeObserver) 입력창이 올라서기까지 한 박자 걸린다.
  await expect.poll(() => hitTest(page, selector), { message: selector }).toBe('ok')
}

async function expectBannerWorks(page: Page) {
  const banner = page.locator(BANNER)
  await expect(banner).toBeVisible()
  await expectTappable(page, `${BANNER} button:first-of-type`)
  await expectTappable(page, `${BANNER} button:last-of-type`)
}

test.describe('cookie banner never covers the main action — phone (iPhone 14 viewport)', () => {
  test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true })

  test('home: composer and both hero buttons are tappable above the banner', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await expect(page.locator(BANNER)).toBeVisible()
    await expectTappable(page, '[data-bottom-composer] textarea')
    await expectTappable(page, `[data-bottom-composer] ${SEND}`)
    await expectTappable(page, 'button[class*="homeBirthCta"]')
    await expectTappable(page, 'button[class*="homeServiceMore"]')
    await expectBannerWorks(page)
  })

  for (const path of ['/tarot', '/destiny-counselor', '/compatibility/counselor']) {
    test(`${path}: question box and send button sit above the banner`, async ({ page }) => {
      await page.goto(path, { waitUntil: 'domcontentloaded' })
      await expect(page.locator(BANNER)).toBeVisible()
      await expectTappable(page, 'textarea')
      await expectTappable(page, SEND)
      await expectBannerWorks(page)
    })
  }

  test('/2027: the birth form is never covered and the banner returns after it closes', async ({
    page,
  }) => {
    await page.goto('/2027', { waitUntil: 'domcontentloaded' })
    await expect(page.locator(BANNER)).toBeVisible()
    await page
      .getByRole('button', { name: /free preview|birth/i })
      .first()
      .click()
    await expect(page.locator(MODAL)).toBeVisible()
    // 모달이 떠 있는 동안 배너는 비켜 선다(동의 상태는 그대로 — 답한 게 아니다).
    await expect(page.locator(BANNER)).toBeHidden()
    await expectTappable(page, `${MODAL} button[class*="modalSave"]`)
    await expectTappable(page, `${MODAL} button[class*="modalCancel"]`)
    await page.locator(`${MODAL} button[class*="modalCancel"]`).click()
    await expect(page.locator(MODAL)).toHaveCount(0)
    await expectBannerWorks(page)
    expect(await page.evaluate(() => localStorage.getItem('destinypal-consent'))).toBeNull()
  })
})

test.describe('cookie banner never covers the main action — desktop 1280×800', () => {
  test.use({ viewport: { width: 1280, height: 800 } })

  for (const path of ['/', '/destiny-counselor']) {
    test(`${path}: the whole composer sits above the banner`, async ({ page }) => {
      await page.goto(path, { waitUntil: 'domcontentloaded' })
      await expect(page.locator(BANNER)).toBeVisible()
      await expectTappable(page, 'textarea')
      await expectTappable(page, SEND)
      await expectBannerWorks(page)
    })
  }
})
