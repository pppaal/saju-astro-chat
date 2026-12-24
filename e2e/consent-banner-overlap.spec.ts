import { test, expect, type Page } from '@playwright/test'

/**
 * 첫 방문 쿠키 배너가 각 페이지의 메인 동작을 덮지 않는다.
 *
 * 배너(z-index 1000, 화면 아래 고정)가 떠 있는 동안 — 실사이트 측정(iPhone 14, 390×664):
 *  - 타로 · 운명 상담사 · 궁합 상담사의 질문 칸과 보내기 버튼이 배너 밑에 깔려, 탭이 배너로 갔다.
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
const SEND = 'button[class*="sendButton"]'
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

/** `upper` 의 아래 끝에서 `lower` 의 위 끝까지(px). 음수면 둘이 겹친다. */
function gapBetween(page: Page, upper: string, lower: string): Promise<number> {
  return page.evaluate(
    ([u, l]) => {
      const a = document.querySelector(u)?.getBoundingClientRect()
      const b = document.querySelector(l)?.getBoundingClientRect()
      return a && b && a.height > 0 && b.height > 0 ? Math.floor(b.top - a.bottom) : -9999
    },
    [upper, lower]
  )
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
 * 처음 온 /calendar — 생년월일 대화창 대신 예시 달 옆(폰에선 아래)에 페이지 안 카드가 선다. 대화창일 때처럼
 * 그 카드가 떠 있는 동안 배너는 (DOM 에 있지만) 비켜 서고, 취소로 예시 달력(/calendar/preview)에 가면
 * 다시 뜬다. 동의 상태는 그대로(답한 게 아니다).
 */
async function expectColdCalendarFormClear(page: Page) {
  const CARD = '[data-bottom-cards-aside]'
  await page.goto('/calendar', { waitUntil: 'domcontentloaded' })
  await expect(page.locator(`${CARD} button[class*="modalSave"]`)).toBeVisible({ timeout: 60_000 })
  await expect(page.locator(BANNER)).toHaveCount(1)
  await expect(page.locator(BANNER)).toBeHidden()
  for (const sel of [
    `${CARD} button[class*="modalCancel"]`,
    `${CARD} button[class*="modalSave"]`,
  ]) {
    await page.locator(sel).scrollIntoViewIfNeeded()
    await expectTappable(page, sel)
  }
  await page.locator(`${CARD} button[class*="modalCancel"]`).click()
  await page.waitForURL(/\/calendar\/preview/)
  await expectBannerWorks(page)
  expect(await page.evaluate(() => localStorage.getItem('destinypal-consent'))).toBeNull()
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

  for (const [path, send] of [
    ['/tarot', SEND],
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

  test('/tarot: deck, heading, question chips and composer never overlap', async ({ page }) => {
    await expectTarotClearBeforeAndAfterBanner(page, 1)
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
    await expectTappable(page, `${MODAL} button[class*="modalSave"]`)
    await expectTappable(page, `${MODAL} button[class*="modalCancel"]`)
    await page.locator(`${MODAL} button[class*="modalCancel"]`).click()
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

/**
 * /tarot — 히어로(제목 · 오늘의 타로 · 덱 그림)와 추천 질문 칩 줄, 입력창이 서로 겹치지 않는다.
 *
 * 배너가 떠 있으면 입력창이 배너 높이(데스크톱 약 147px)만큼 올라서고 그만큼 히어로 칸이 준다.
 * 실사이트 1366×657(1366×768 노트북의 크롬 창)에선 덱 그림(y268-380)이 칩 줄(y319-363)을 덮어,
 * 'Will my ex reach out again?' 의 오른끝과 'Will it work out with this person?' 의 왼끝 · 가운데 ·
 * 오른끝이 덱으로 눌렸다. 이제 히어로가 남는 높이에 맞춰 접힌다(TarotChatScreen.module.css).
 * 칩 줄은 가로 스크롤이라, 스크롤 칸 안에 통째로 보이는 칩만 세 점(왼끝 · 가운데 · 오른끝)을 찍는다.
 * `deck: 'folded-ok'` — 아주 낮은 칸(가로로 눕힌 폰)에선 덱 그림이 접혀 숨는 게 맞다. 그땐 덱만 빼고
 * 본다(숨은 걸 '없음' 으로 치지 않는다). 데스크톱 목표 크기는 덱이 보여야 한다('required').
 */
function tarotLayout(
  page: Page,
  minWholeChips: number,
  deckRule: 'required' | 'folded-ok' = 'required'
): Promise<string> {
  return page.evaluate(
    ([minWhole, rule]) => {
      const box = (el: Element | null) => {
        const b = el?.getBoundingClientRect()
        return b && b.width > 0 && b.height > 0 ? b : null
      }
      const deckEl = document.querySelector('[data-tarot-deck]')
      const deck = box(deckEl)
      const h1 = box(document.querySelector('[data-tarot-hero] h1'))
      const scroller = document.querySelector('[data-tarot-chips]')
      const chips = box(scroller)
      const textarea = document.querySelector('textarea')
      const composer = box(textarea?.closest('[class*="inputBox"]') ?? null)
      if (!h1 || !chips || !composer) return 'missing heading, chips or composer'
      // 접혀 숨은 덱(display:none)만 봐준다 — 자리는 있는데 크기가 0 인 덱은 여전히 실패.
      const deckFolded = !!deckEl && getComputedStyle(deckEl).display === 'none'
      if (!deck && !(rule === 'folded-ok' && deckFolded)) return 'missing deck'
      // 위에서 아래로 제목 → 덱 → 칩 줄 → 입력 박스, 서로 겹치지 않게(0.5px 반올림 여유).
      const order: Array<[string, DOMRect]> = [
        ['heading', h1],
        ...(deck ? [['deck', deck] as [string, DOMRect]] : []),
        ['chips', chips],
        ['composer', composer],
      ]
      for (let i = 1; i < order.length; i++) {
        const [upper, a] = order[i - 1]
        const [lower, b] = order[i]
        if (b.top < a.bottom - 0.5)
          return `${upper} overlaps ${lower} by ${Math.round(a.bottom - b.top)}px`
      }
      // 덱 카드(절대 배치 · 살짝 기울임)도 칩 줄 위에서 끝난다.
      for (const card of document.querySelectorAll('[data-tarot-deck] > *')) {
        const c = card.getBoundingClientRect()
        if (c.bottom > chips.top + 0.5)
          return `a deck card reaches ${Math.round(c.bottom - chips.top)}px into the chips`
      }
      const hit = (el: Element, label: string) => {
        const b = el.getBoundingClientRect()
        const y = b.top + b.height / 2
        for (const x of [b.left + 3, b.left + b.width / 2, b.right - 3]) {
          const h = x < innerWidth && y < innerHeight ? document.elementFromPoint(x, y) : null
          if (!h || !(h === el || el.contains(h))) {
            const who = h?.closest('[data-bottom-card]')
              ? 'the cookie banner'
              : (h?.tagName ?? 'nothing')
            return `${label} covered at (${Math.round(x)}, ${Math.round(y)}) by ${who}`
          }
        }
        return null
      }
      const targets: Array<[Element, string]> = [
        [document.querySelector('[data-tarot-hero] h1')!, 'heading'],
        [textarea!, 'textarea'],
      ]
      if (deck) targets.push([deckEl!, 'deck'])
      const daily = [...document.querySelectorAll('[data-tarot-hero] button')][0]
      if (daily) targets.push([daily, 'daily tarot button'])
      const send = [...document.querySelectorAll('button[class*="sendButton"]')].pop()
      if (send) targets.push([send, 'send'])
      let whole = 0
      for (const chip of scroller!.querySelectorAll('button')) {
        const c = chip.getBoundingClientRect()
        if (c.left < chips.left - 0.5 || c.right > chips.right + 0.5) continue
        whole++
        targets.push([chip, `chip "${(chip as HTMLElement).innerText.trim()}"`])
      }
      if (whole < minWhole) return `only ${whole} question chip(s) fully inside the chip row`
      for (const [el, label] of targets) {
        const miss = hit(el, label)
        if (miss) return miss
      }
      return 'ok'
    },
    [minWholeChips, deckRule] as const
  )
}

async function expectTarotClear(
  page: Page,
  minWholeChips: number,
  deckRule: 'required' | 'folded-ok' = 'required'
) {
  // 히어로 등장 애니메이션(0.7초)과 배너 높이 반영(ResizeObserver)이 끝날 때까지 기다린다.
  await expect
    .poll(() => tarotLayout(page, minWholeChips, deckRule), { message: '/tarot layout' })
    .toBe('ok')
}

/** 배너가 떠 있을 때 한 번, 답한 뒤(입력창이 바닥으로 내려가고 히어로가 다시 펴진 뒤) 한 번. */
async function expectTarotClearBeforeAndAfterBanner(page: Page, minWholeChips: number) {
  await page.goto('/tarot', { waitUntil: 'domcontentloaded' })
  await expect(page.locator(BANNER)).toBeVisible()
  await expectTarotClear(page, minWholeChips)
  await expect.poll(() => gapBetween(page, 'textarea', BANNER)).toBeGreaterThanOrEqual(0)
  await expectBannerWorks(page)
  await page.locator(`${BANNER} button`).first().click()
  await expect(page.locator(BANNER)).toHaveCount(0)
  await expectTarotClear(page, minWholeChips)
}

// 데스크톱 한 화면 홈은 배너(약 140px)만큼 입력창이 올라선다 — 화면이 낮으면 그만큼 히어로가
// 줄어야 'Explore readings' 가 입력창 밑에 깔리지 않는다. 1366×657 은 1366×768 노트북의 크롬
// 창, 1280×640 은 한 화면 홈의 거의 바닥(621px 아래는 스크롤 홈).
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

    test('home: both hero buttons stay clear of the composer, which sits above the banner', async ({
      page,
    }) => {
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      await expect(page.locator(BANNER)).toBeVisible()
      await expectTappable(page, 'textarea')
      await expectTappable(page, SEND)
      await expectTappable(page, 'button[class*="homeBirthCta"]')
      await expectTappable(page, 'button[class*="homeServiceMore"]')
      // 가운데·양 끝 탭만이 아니라 겹침 자체가 0 — 라벨이 버튼 아래쪽 몇 px 만 덮어도 잡는다.
      await expect
        .poll(() => gapBetween(page, 'button[class*="homeServiceMore"]', '[data-bottom-composer]'))
        .toBeGreaterThanOrEqual(0)
      await expect
        .poll(() => gapBetween(page, '[data-bottom-composer]', BANNER))
        .toBeGreaterThanOrEqual(0)
      await expectBannerWorks(page)
    })

    // 배너에 답하는 순간 히어로가 다시 펴지면 1280×800 에서 'Explore readings' 가 87px(y323→410)
    // 밀리며 입력창과 함께 화면이 한꺼번에 움직였다. 이제 그 화면에선 줄인 히어로 그대로라 두 버튼은
    // 제자리, 입력창만 배너가 비운 자리(화면 바닥)로 내려가고 늘어난 칸은 서비스 목록이 쓴다.
    test('home: answering the banner moves only the composer, never the hero buttons', async ({
      page,
    }) => {
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      await expect(page.locator(BANNER)).toBeVisible()
      await expectTappable(page, 'button[class*="homeServiceMore"]')
      const top = (sel: string) =>
        page.evaluate((s) => {
          const b = document.querySelector(s)?.getBoundingClientRect()
          return b ? Math.round(b.top) : -9999
        }, sel)
      const listHeight = () =>
        page.evaluate(() => {
          const ul = document.querySelector('ul[class*="homeServiceDropList"]')
          return ul ? Math.round(ul.getBoundingClientRect().height) : 0
        })
      // 배너가 차지하던 자리(카드 높이 + 아래 여백) — 카드 글이나 크기가 바뀌어도 맞게 화면에서 읽는다.
      const room = await page.evaluate(() =>
        parseFloat(document.documentElement.style.getPropertyValue('--bottom-overlay-h'))
      )
      expect(room).toBeGreaterThan(60)
      const ctaBefore = await top('button[class*="homeBirthCta"]')
      const exploreBefore = await top('button[class*="homeServiceMore"]')
      const composerBefore = await top('[data-bottom-composer]')
      const listBefore = await listHeight()
      await page.locator(`${BANNER} button`).first().click()
      await expect(page.locator(BANNER)).toHaveCount(0)
      // 입력창은 화면 바닥으로(0.24초 전환).
      await expect
        .poll(() =>
          page.evaluate(() => {
            const b = document.querySelector('[data-bottom-composer]')!.getBoundingClientRect()
            return Math.round(innerHeight - b.bottom)
          })
        )
        .toBeLessThan(24)
      // 위의 24px 는 아직 끝나지 않은 전환이다 — 그만큼만 봐준다.
      expect(await top('[data-bottom-composer]')).toBeGreaterThan(composerBefore + room - 24)
      expect(await top('button[class*="homeBirthCta"]')).toBe(ctaBefore)
      expect(await top('button[class*="homeServiceMore"]')).toBe(exploreBefore)
      expect(await listHeight()).toBeGreaterThan(listBefore + room - 24)
      await expectTappable(page, 'textarea')
      await expectTappable(page, SEND)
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

// /tarot 데스크톱 — 낮은 노트북 창(1366×657 · 1280×640 · 1280×689 · 1280×720 · 1536×730)부터 넉넉한
// 화면(1280×800 · 1440×900)까지, 배너가 떠 있을 때와 답한 뒤 모두 겹침 0, 통째로 보이는 칩 두 개 이상.
const TAROT_DESKTOPS = [
  { width: 1366, height: 657 },
  { width: 1280, height: 640 },
  { width: 1280, height: 689 },
  { width: 1280, height: 720 },
  { width: 1536, height: 730 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
]

for (const viewport of TAROT_DESKTOPS) {
  test.describe(`/tarot hero never covers the question chips — desktop ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport })

    test('deck, heading, question chips and composer never overlap, banner up or answered', async ({
      page,
    }) => {
      await expectTarotClearBeforeAndAfterBanner(page, 2)
    })
  })
}

// /tarot 가로로 눕힌 폰(높이 290-440)과 아주 낮은 창 — 배너(100-139px)와 그 위 입력창만으로 화면이 거의 찬다.
// f64fd0c1f 에선 히어로가 0 까지 접혀(안쪽 높이 0 · 스크롤도 안 됨) 제목과 'Today's Tarot' 을 누를 수
// 없었고, 입력창이 헤더 바로 밑까지 올라서 위로 여는 덱 · 스프레드 메뉴의 'Deck' 이 화면 위로 잘렸다
// (Pixel 7 가로: y-31..21). #1737 은 히어로에 바닥 높이를 주고 입력창을 칩 줄 위끝에서 멈추게 했는데,
// 그러자 낮은 폰에선 보내기 버튼(Pixel 5 는 질문 칸까지)이 첫 화면에서 배너 밑에 깔렸다(iPhone SE 568×320 ·
// Galaxy S9+ 658×320: 버튼 y196-240, 배너 y207~). 이제 그 높이에선 입력 박스가 낮아진다 — 덱 · 스프레드
// 버튼이 보내기 줄로 내려가고(높이 440 이하), 345 이하에선 버튼 · 질문 칸 · 보내기가 한 줄이다. 입력창은
// 여전히 칩 줄 위끝(히어로 바로 밑)에서 멈춰, 첫 화면에서 제목 · 오늘의 타로를 덮지 않는다 — 그 둘은
// 다섯 점(가운데 줄 세 점 + 위끝 · 아래끝)으로 찍는다. 입력창을 풀어 배너 바로 위로 올렸더니 히어로를
// 덮었다: 안드로이드 크롬 가로(412×915 급 폰 — 주소창 · 상태 표시줄을 빼면 약 867×332)와 800×330 에선
// 'Today's Tarot' 아래끝이 입력창 윗테두리에 잘렸고, 1280×332 창도 같았다. 메뉴는 버튼 옆으로 열려 두 항목이
// 첫 화면에서 눌린다. 칩 줄은 입력창 뒤 — 화면을 끝까지 내리면 입력창 위로 나와 눌린다. 배너에 답한 뒤엔
// 칩 줄까지 한 화면에 다 보인다.
// 첫 화면에서 입력 박스 아래끝은 모든 크기에서 배너보다 8px 이상 위다. Pixel 5 가로(293px)는 예전 가운데
// 배너 카드(글 세 줄 · 119px)로는 히어로 한 줄 + 입력창이 헤더와 배너 사이(98px)에 다 들지 않아 박스 아래끝이
// 카드 뒤로 11px 들어갔다. 이제 폭 769px 이상 · 높이 345px 이하에선 배너가 넓고 납작해(글 두 줄 · 약 88px)
// 히어로를 덮지 않고도 박스가 배너 위에 선다.
// touch: 터치 폰(isMobile · hasTouch)인지, 마우스 창인지.
const TAROT_SHORT_SCREENS = [
  { name: 'iPhone SE landscape', viewport: { width: 568, height: 320 } },
  { name: 'Galaxy S9+ landscape', viewport: { width: 658, height: 320 } },
  { name: 'iPhone 12 Mini landscape', viewport: { width: 712, height: 325 } },
  { name: 'Pixel 5 landscape', viewport: { width: 802, height: 293 } },
  { name: 'Galaxy Z Flip 6 landscape', viewport: { width: 828, height: 308 } },
  { name: 'iPhone 14 landscape', viewport: { width: 750, height: 340 } },
  { name: 'Android Chrome landscape', viewport: { width: 800, height: 330 } },
  { name: 'Android Chrome landscape (412×915-class phone)', viewport: { width: 867, height: 332 } },
  { name: 'Pixel 7 landscape', viewport: { width: 863, height: 360 } },
  { name: 'Galaxy S24 landscape', viewport: { width: 780, height: 360 } },
  { name: 'iPhone 14 Pro Max landscape', viewport: { width: 932, height: 430 } },
  { name: 'short desktop window', viewport: { width: 1280, height: 332 }, touch: false },
]

/** 마지막으로 보이는 `selector` 요소가 위아래로 화면 안에 통째로 들어가면 'ok'. */
function inViewport(page: Page, selector: string): Promise<string> {
  return page.evaluate((sel) => {
    const els = [...document.querySelectorAll(sel)].filter(
      (e) => e.getBoundingClientRect().height > 0
    )
    const b = els[els.length - 1]?.getBoundingClientRect()
    if (!b) return 'missing'
    return b.top >= -0.5 && b.bottom <= innerHeight + 0.5
      ? 'ok'
      : `y${Math.round(b.top)}..${Math.round(b.bottom)} of ${innerHeight}`
  }, selector)
}

// 스트리밍 중엔 페이지 사본이 숨은(display: none) 칸에 잠깐 하나 더 있을 수 있다 — 헬퍼는 보이는
// 마지막 요소를 쓴다(hitTest 와 같게).

/** /tarot 페이지 칸(AppShell 의 스크롤 칸)을 `y` 로 내린다(음수 = 끝까지). */
function scrollTarotPage(page: Page, y: number): Promise<void> {
  return page.evaluate((top) => {
    const heroes = [...document.querySelectorAll('[data-tarot-hero]')].filter(
      (e) => e.getBoundingClientRect().height > 0
    )
    const shell = heroes[heroes.length - 1]?.closest('.fixed')
    if (shell) shell.scrollTop = top < 0 ? shell.scrollHeight : top
  }, y)
}

/** 입력 박스(질문 칸 + 보내기 줄) 아래끝에서 배너 위끝까지(px). */
function inputBoxGapToBanner(page: Page): Promise<number> {
  return page.evaluate((banner) => {
    const boxes = [...document.querySelectorAll('[data-tarot-dock] textarea')]
      .map((t) => t.parentElement)
      .filter((e) => e && e.getBoundingClientRect().height > 0)
    const box = boxes[boxes.length - 1]
    const b = document.querySelector(banner)?.getBoundingClientRect()
    return box && b && b.height > 0 ? b.top - box.getBoundingClientRect().bottom : -9999
  }, BANNER)
}

for (const { name, viewport, touch = true } of TAROT_SHORT_SCREENS) {
  test.describe(`/tarot on a very short screen — ${name} ${viewport.width}×${viewport.height}`, () => {
    test.use({ viewport, isMobile: touch, hasTouch: touch })

    test('heading, daily tarot, question box and send are all tappable at first view with the banner up; Deck & Spread menu and chips stay reachable', async ({
      page,
    }) => {
      await page.goto('/tarot', { waitUntil: 'domcontentloaded' })
      await expect(page.locator(BANNER)).toBeVisible()
      // 첫 화면(페이지 칸 맨 위) — 질문 칸과 보내기 버튼이 배너 위에서 눌린다.
      await expectTappable(page, 'textarea', true)
      await expectTappable(page, SEND, true)
      await expect.poll(() => inputBoxGapToBanner(page)).toBeGreaterThanOrEqual(8)
      // 입력창은 히어로 밑에서 멈춘다 — 제목 · 오늘의 타로가 첫 화면에서 다섯 점 모두 눌린다.
      await expectTappable(page, '[data-tarot-hero] h1', true)
      await expectTappable(page, '[data-tarot-hero] button', true)
      await expectTappable(page, '[data-tarot-dock] button[aria-haspopup="menu"]')
      // 덱 · 스프레드 메뉴 — 첫 화면에서 열어 두 항목 모두 화면 안에서 눌린다.
      const menu = page.locator('[data-tarot-dock] [role="menu"]').filter({ visible: true })
      await page
        .locator('[data-tarot-dock] button[aria-haspopup="menu"]')
        .filter({ visible: true })
        .click()
      await expect(menu).toBeVisible()
      for (const item of [
        '[data-tarot-dock] [role="menu"] button:first-of-type',
        '[data-tarot-dock] [role="menu"] button:last-of-type',
      ]) {
        await expect.poll(() => inViewport(page, item), { message: item }).toBe('ok')
        await expectTappable(page, item)
      }
      await page.keyboard.press('Escape')
      await expect(menu).toHaveCount(0)
      // 칩 줄은 화면을 끝까지 내리면 입력창 위로 나온다 — 입력창은 그대로 배너 위.
      await scrollTarotPage(page, -1)
      await expectTappable(page, '[data-tarot-chips] button:first-of-type')
      await expectTappable(page, 'textarea')
      await expectTappable(page, SEND)
      expect(await inputBoxGapToBanner(page)).toBeGreaterThanOrEqual(8)
      await expectBannerWorks(page)
      expect(await page.evaluate(() => localStorage.getItem('destinypal-consent'))).toBeNull()
    })

    test('after the banner is answered the hero, chips and composer all fit without overlap', async ({
      page,
    }) => {
      await page.goto('/tarot', { waitUntil: 'domcontentloaded' })
      await expect(page.locator(BANNER)).toBeVisible()
      await page.locator(`${BANNER} button`).first().click()
      await expect(page.locator(BANNER)).toHaveCount(0)
      await expectTarotClear(page, 1, 'folded-ok')
      await expectTappable(page, '[data-tarot-hero] button')
      await expectTappable(page, '[data-tarot-dock] button[aria-haspopup="menu"]')
    })
  })
}

// 좁은 접는 폰 바깥 화면(Galaxy Z Flip 6 커버 360×298 등): 폭 480 미만 · 높이 345 이하에선 입력 박스
// 배치를 바꾸지 않는다 — 질문 칸이 좁아 안내 문구가 두세 줄로 접혀, 한 줄 박스는 덱 · 스프레드 버튼을
// 배너 밑으로 밀었다. 원래 배치 그대로 제목과 덱 · 스프레드 버튼이 첫 화면에서 눌리고, 입력창은 히어로를
// 덮지 않는다.
test.describe('/tarot on a narrow cover screen — Galaxy Z Flip 6 cover 360×298', () => {
  test.use({ viewport: { width: 360, height: 298 }, isMobile: true, hasTouch: true })

  test('heading and Deck & Spread stay tappable at first view with the banner up', async ({
    page,
  }) => {
    await page.goto('/tarot', { waitUntil: 'domcontentloaded' })
    await expect(page.locator(BANNER)).toBeVisible()
    await expectTappable(page, '[data-tarot-hero] h1', true)
    await expectTappable(page, '[data-tarot-dock] button[aria-haspopup="menu"]')
    await expectBannerWorks(page)
    expect(await page.evaluate(() => localStorage.getItem('destinypal-consent'))).toBeNull()
  })
})
