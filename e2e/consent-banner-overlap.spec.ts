import { test, expect, type Page } from '@playwright/test'
import { START_READING } from './fixtures/tarot'

/**
 * 첫 방문 쿠키 배너가 각 페이지의 메인 동작을 덮지 않는다.
 *
 * 배너(z-index 1000, 화면 아래 고정)가 떠 있는 동안 — 실사이트 측정(iPhone 14, 390×664):
 *  - 운명 상담사 · 궁합 상담사의 질문 칸과 보내기 버튼이 배너 밑에 깔려, 탭이 배너로 갔다.
 *  - 생년월일 모달(/calendar · /destiny · /2027)의 'See my reading' / Cancel 이 배너 밑이었다.
 *  - 홈 'Explore readings' 가 sticky 입력창 밑에 37px 깔렸다.
 *  - 데스크톱 홈 · 상담사 입력창 가운데를 누르면 배너가 눌렸다.
 *  - 궁합 상담사에서 보내기를 누르면 뜨는 두 사람 정보 창의 'Analyze' 버튼이 배너 밑이었다.
 *  - 처음 온 /calendar 의 페이지 안 생년월일 카드(예시 달 옆) — 1440×900 에서 Cancel · 'See my calendar'
 *    가 배너 밑이었다(대화창이던 때는 배너가 비켜 섰다).
 * 이제 입력창은 배너 위로 서고(--bottom-overlay-h), 대화창(aria-modal)과 그 자리에 선 페이지 안
 * 생년월일 카드(data-bottom-cards-aside)가 떠 있는 동안 배너는 비켜 섰다가 사라지면 돌아온다. 낮은 데스크톱 홈(1366×657 · 1280×640)은 배너가 떠 있는 동안
 * 히어로를 더 줄여 'Explore readings' 가 입력창 밑에 깔리지 않는다. 여기서는 각 컨트롤의
 * 가운데와 양 끝을 elementFromPoint 로 찍어 그 컨트롤이 잡히는지, 배너가 여전히 보이고 두
 * 버튼이 눌리는지 본다.
 */

const BANNER = '[data-bottom-card="consent"]'
const MODAL = '[role="dialog"][aria-modal="true"]'
/** 두 상담 화면(src/components/counselor/chat)의 보내기 버튼. */
const CHAT_SEND = '[class*="sendPlace"] button'

/**
 * 마지막으로 보이는 `selector` 요소의 왼끝 · 가운데 · 오른끝이 그 요소로 잡히면 'ok'.
 * `edges` 면 가운데 세로줄의 위끝 · 아래끝(3px 안쪽)도 찍는다 — 아래 몇 px 만 다른 것에 덮인 버튼
 * (예: 입력창 윗테두리에 잘린 'Today's Tarot')도 잡아낸다.
 */
function hitTest(page: Page, selector: string, edges = false): Promise<string> {
  return page.evaluate(
    ([sel, withEdges]) => {
      const els = [...document.querySelectorAll(sel)].filter(
        (e) => e.getBoundingClientRect().width > 0
      )
      const el = els[els.length - 1]
      if (!el) return 'missing'
      const b = el.getBoundingClientRect()
      const y = b.top + b.height / 2
      const x = b.left + b.width / 2
      const points: Array<[number, number]> = [
        [b.left + 3, y],
        [x, y],
        [b.right - 3, y],
      ]
      if (withEdges) points.push([x, b.top + 3], [x, b.bottom - 3])
      for (const [px, py] of points) {
        const hit = px < innerWidth && py < innerHeight ? document.elementFromPoint(px, py) : null
        if (!hit || !(hit === el || el.contains(hit))) {
          const who = hit?.closest('[data-bottom-card]') ? 'the cookie banner' : hit?.tagName
          return `covered at (${Math.round(px)}, ${Math.round(py)}) by ${who ?? 'nothing (off screen)'}`
        }
      }
      return 'ok'
    },
    [selector, edges] as const
  )
}

async function expectTappable(page: Page, selector: string, edges = false) {
  // 배너가 뜬 뒤 높이를 재서(ResizeObserver) 입력창이 올라서기까지 한 박자 걸린다.
  await expect.poll(() => hitTest(page, selector, edges), { message: selector }).toBe('ok')
}

async function expectBannerWorks(page: Page) {
  const banner = page.locator(BANNER)
  await expect(banner).toBeVisible()
  await expectTappable(page, `${BANNER} button:first-of-type`)
  await expectTappable(page, `${BANNER} button:last-of-type`)
}

/**
 * 궁합 상담사의 메인 동작 — 손님이 질문을 쓰고 보내면 두 사람 정보 창(PairWindow,
 * aria-modal 대화창)이 뜬다. 창이 떠 있는 동안 배너는 비켜 서서 창의 'Start the chat' 버튼을 덮지
 * 않고, 창을 닫으면 돌아온다(globals.css — 열린 aria-modal 대화창이면 어떤 것이든).
 */
async function expectPickerClearOfBanner(page: Page) {
  await page.goto('/compatibility/counselor', { waitUntil: 'domcontentloaded' })
  await expect(page.locator(BANNER)).toBeVisible()
  // 기다리는 화면에도 같은 입력창이 있지만 아직 쓸 수 없다 — 메뉴가 켜지면 채팅이 준비된 것.
  await expect(page.getByRole('button', { name: 'Menu' })).toBeEnabled({ timeout: 60_000 })
  await page.locator('textarea').last().fill('Where do we fit?')
  await page.locator(CHAT_SEND).last().click()
  await expect(page.locator(MODAL)).toBeVisible()
  await expect(page.locator(BANNER)).toBeHidden()
  const submit = page.locator(`${MODAL} button[type="submit"]`)
  await submit.scrollIntoViewIfNeeded()
  await expectTappable(page, `${MODAL} button[type="submit"]`)
  await page.locator(`${MODAL} button[aria-label="Cancel"]`).click()
  await expect(page.locator(MODAL)).toHaveCount(0)
  await expectBannerWorks(page)
  expect(await page.evaluate(() => localStorage.getItem('destinypal-consent'))).toBeNull()
}

/**
 * 처음 온 /calendar — 생년월일 폼은 대화창이 아니라 페이지 안의 한 단락이다(폰에선 예시 달 아래). 대화창일
 * 때처럼 폼이 서 있는 동안 배너는 (DOM 에 있지만) 비켜 서고, 예시 달력(/calendar/preview)에 가면 다시
 * 뜬다. 동의 상태는 그대로(답한 게 아니다).
 */
async function expectColdCalendarFormClear(page: Page) {
  const SUBMIT = '[data-bottom-cards-aside] form button[type="submit"]'
  await page.goto('/calendar', { waitUntil: 'domcontentloaded' })
  await expect(page.locator(SUBMIT)).toBeVisible({ timeout: 60_000 })
  await expect(page.locator(BANNER)).toHaveCount(1)
  await expect(page.locator(BANNER)).toBeHidden()
  await page.locator(SUBMIT).scrollIntoViewIfNeeded()
  await expectTappable(page, SUBMIT)
  await page.getByTestId('see-example').click()
  await page.waitForURL(/\/calendar\/preview/)
  await expectBannerWorks(page)
  expect(await page.evaluate(() => localStorage.getItem('destinypal-consent'))).toBeNull()
}

test.describe('cookie banner never covers the main action — phone (iPhone 14 viewport)', () => {
  test.use({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true })

  test('home: the first three bands are tappable above the banner', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await expect(page.locator(BANNER)).toBeVisible()
    for (const place of ['/calendar', '/destiny-counselor', '/tarot/daily']) {
      await expectTappable(page, `main nav a[href^="${place}"]`)
    }
    await expectBannerWorks(page)
  })

  for (const [path, send] of [
    ['/destiny-counselor', CHAT_SEND],
    ['/compatibility/counselor', CHAT_SEND],
  ]) {
    test(`${path}: question box and send button sit above the banner`, async ({ page }) => {
      await page.goto(path, { waitUntil: 'domcontentloaded' })
      await expect(page.locator(BANNER)).toBeVisible()
      await expectTappable(page, 'textarea')
      await expectTappable(page, send)
      await expectBannerWorks(page)
    })
  }

  for (const path of ['/destiny-counselor', '/compatibility/counselor']) {
    test(`${path}: on its side as well`, async ({ page }) => {
      await page.setViewportSize({ width: 844, height: 390 })
      await page.goto(path, { waitUntil: 'domcontentloaded' })
      await expect(page.locator(BANNER)).toBeVisible()
      await expectTappable(page, 'textarea')
      await expectTappable(page, CHAT_SEND)
      await expectBannerWorks(page)
    })
  }

  // /tarot 는 여느 페이지처럼 스크롤된다: 배너가 떠 있어도 질문 칸 · 보내기를 그 위로 올려 누를 수 있다.
  test('/tarot: question box and send can be brought above the banner', async ({ page }) => {
    await page.goto('/tarot', { waitUntil: 'domcontentloaded' })
    await expect(page.locator(BANNER)).toBeVisible()
    await page.locator('textarea').fill('Should I move?')
    await page.getByRole('button', { name: START_READING }).evaluate((button) => {
      button.setAttribute('data-e2e-send', '')
      button.scrollIntoView({ block: 'center' })
    })
    await expectTappable(page, '[data-e2e-send]')
    await expectBannerWorks(page)
  })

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
    await page.locator(`${MODAL} button[type="submit"]`).scrollIntoViewIfNeeded()
    await expectTappable(page, `${MODAL} button[type="submit"]`)
    await expectTappable(page, `${MODAL} button[type="submit"] ~ button`)
    await page.locator(`${MODAL} button[type="submit"] ~ button`).first().click()
    await expect(page.locator(MODAL)).toHaveCount(0)
    await expectBannerWorks(page)
    expect(await page.evaluate(() => localStorage.getItem('destinypal-consent'))).toBeNull()
  })

  test('/compatibility/counselor: the person picker opened by Send is never covered', async ({
    page,
  }) => {
    await expectPickerClearOfBanner(page)
  })

  test('/calendar first visit: the in-page birth form is never covered, the banner returns after', async ({
    page,
  }) => {
    await expectColdCalendarFormClear(page)
  })

  // 규칙 자체(globals.css)를 실제 브라우저로 — 닫힌 채 DOM 에 남는 대화창(자신이 hidden:
  // FortuneCalendar 날짜 시트, 조상이 hidden: ClockChoice)은 배너를 숨기지 않고, 열린 대화창만
  // 숨긴다. 이게 어긋나면 /calendar 에서 배너가 영영 안 뜨거나, 대화창 버튼을 덮는다.
  test('the banner steps aside only while a modal dialog is actually open', async ({ page }) => {
    await page.goto('/policy/privacy', { waitUntil: 'domcontentloaded' })
    await expect(page.locator(BANNER)).toBeVisible()
    /** state: 'hidden-self' | 'hidden-parent' | 'open' — 그 상태의 aria-modal 대화창을 붙인다. */
    const addDialog = (state: string) =>
      page.evaluate((s) => {
        const d = document.createElement('div')
        d.setAttribute('role', 'dialog')
        d.setAttribute('aria-modal', 'true')
        d.id = `e2e-dialog-${s}`
        if (s === 'hidden-self') d.hidden = true
        if (s === 'hidden-parent') {
          const wrap = document.createElement('div')
          wrap.hidden = true
          wrap.append(d)
          document.body.append(wrap)
        } else {
          document.body.append(d)
        }
      }, state)
    await addDialog('hidden-self')
    await addDialog('hidden-parent')
    await expect(page.locator(BANNER)).toBeVisible()
    await addDialog('open')
    await expect(page.locator(BANNER)).toBeHidden()
    await page.evaluate(() => document.getElementById('e2e-dialog-open')?.remove())
    await expectBannerWorks(page)
  })
})

// 1366×657 은 1366×768 노트북의 크롬 창.
const DESKTOPS = [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 1280, height: 689 },
  { width: 1366, height: 657 },
  { width: 1280, height: 640 },
]

for (const viewport of DESKTOPS) {
  test.describe(`cookie banner never covers the main action — desktop ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport })

    test('home: every band can be opened with the banner up, and answering it moves nothing', async ({
      page,
    }) => {
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      await expect(page.locator(BANNER)).toBeVisible()
      const bands = page.locator('main nav a')
      const tops = () =>
        bands.evaluateAll((all) =>
          all.map((a) => Math.round(a.getBoundingClientRect().top + window.scrollY))
        )
      for (const place of ['/calendar', '/destiny-counselor', '/tarot/daily']) {
        await expectTappable(page, `main nav a[href^="${place}"]`)
      }
      const before = await tops()
      expect(before.length).toBeGreaterThanOrEqual(4)
      await expectBannerWorks(page)
      await page.locator(`${BANNER} button`).first().click()
      await expect(page.locator(BANNER)).toHaveCount(0)
      expect(await tops()).toEqual(before)
    })

    test('/calendar first visit: the in-page birth form is never covered, the banner returns after', async ({
      page,
    }) => {
      await expectColdCalendarFormClear(page)
    })

    if (viewport.height === 800) {
      test('/destiny-counselor: the whole composer sits above the banner', async ({ page }) => {
        await page.goto('/destiny-counselor', { waitUntil: 'domcontentloaded' })
        await expect(page.locator(BANNER)).toBeVisible()
        await expectTappable(page, 'textarea')
        await expectTappable(page, CHAT_SEND)
        await expectBannerWorks(page)
      })

      test('/compatibility/counselor: the person picker opened by Send is never covered', async ({
        page,
      }) => {
        await expectPickerClearOfBanner(page)
      })
    }
  })
}
