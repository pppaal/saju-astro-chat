import { test, expect, type Page } from '@playwright/test'
import { QUEUED_REVEAL_MARKER } from '../src/hooks/useStreamSettledValue'

/**
 * Basic accessibility tests
 */

test.describe('Page Structure', () => {
  test('homepage should have proper HTML structure', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await expect(page.locator('html')).toBeVisible()
    await expect(page.locator('body')).toBeVisible()

    const bodyText = await page.locator('body').textContent()
    expect(bodyText!.length).toBeGreaterThan(100)
  })

  test('should have a lang attribute (default locale en)', async ({ page }) => {
    // 영어 전용(owner decision 20, src/i18n/localeSwitch.ts) — 모든 방문자가 en.
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const lang = await page.locator('html').getAttribute('lang')
    expect(lang).toBe('en')
  })

  test('should have descriptive title tag', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const title = await page.title()
    expect(title.length).toBeGreaterThan(5)
    expect(title.length).toBeLessThan(70)
  })

  test('should have viewport meta tag with responsive settings', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const viewport = page.locator('meta[name="viewport"]')
    const count = await viewport.count()
    expect(count).toBeGreaterThan(0)

    const content = await viewport.getAttribute('content')
    expect(content).toBeTruthy()
    expect(content).toContain('width=device-width')
  })
})

test.describe('Image Accessibility', () => {
  test('images should have alt attributes', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const images = page.locator('img')
    const count = await images.count()

    if (count === 0) {
      const bodyText = await page.locator('body').textContent()
      expect(bodyText!.length).toBeGreaterThan(50)
      return
    }

    for (let i = 0; i < Math.min(count, 5); i++) {
      const img = images.nth(i)
      if (await img.isVisible()) {
        const alt = await img.getAttribute('alt')
        const role = await img.getAttribute('role')
        const hasAlt = alt !== null
        const isDecorative = role === 'presentation' || alt === ''
        expect(hasAlt || isDecorative).toBe(true)
      }
    }
  })

  test('images should have valid src', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const images = page.locator('img')
    const count = await images.count()

    if (count > 0) {
      for (let i = 0; i < Math.min(count, 3); i++) {
        const img = images.nth(i)
        if (await img.isVisible()) {
          const src = await img.getAttribute('src')
          expect(src).toBeTruthy()
          expect(src!.length).toBeGreaterThan(0)
        }
      }
    }
  })
})

test.describe('Form Accessibility', () => {
  test('buttons should have accessible names', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const buttons = page.locator('button')
    const count = await buttons.count()

    expect(count).toBeGreaterThan(0)

    for (let i = 0; i < Math.min(count, 5); i++) {
      const button = buttons.nth(i)
      if (await button.isVisible()) {
        const text = await button.textContent()
        const ariaLabel = await button.getAttribute('aria-label')
        const title = await button.getAttribute('title')
        const hasName = (text && text.trim()) || ariaLabel || title
        expect(hasName).toBeTruthy()
      }
    }
  })
})

test.describe('Link Accessibility', () => {
  test('links should have accessible names', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const links = page.locator('a[href]')
    const count = await links.count()

    expect(count).toBeGreaterThan(0)

    for (let i = 0; i < Math.min(count, 5); i++) {
      const link = links.nth(i)
      if (await link.isVisible()) {
        const text = await link.textContent()
        const ariaLabel = await link.getAttribute('aria-label')
        const title = await link.getAttribute('title')
        const hasName = (text && text.trim()) || ariaLabel || title
        expect(hasName).toBeTruthy()
      }
    }
  })

  test('links should have valid href', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const links = page.locator('a[href]')
    const count = await links.count()

    expect(count).toBeGreaterThan(0)

    for (let i = 0; i < Math.min(count, 5); i++) {
      const link = links.nth(i)
      const href = await link.getAttribute('href')
      expect(href).toBeTruthy()
      expect(href!.length).toBeGreaterThan(0)
    }
  })

  test('external links should indicate they open in new tab', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const externalLinks = page.locator('a[target="_blank"]')
    const count = await externalLinks.count()

    if (count > 0) {
      for (let i = 0; i < Math.min(count, 3); i++) {
        const link = externalLinks.nth(i)
        const rel = await link.getAttribute('rel')
        // External links should have rel="noopener" for security
        if (rel) {
          expect(rel).toContain('noopener')
        }
      }
    }
  })
})

test.describe('Color Contrast', () => {
  test('page should have visible text content', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const bodyText = await page.locator('body').textContent()
    expect(bodyText).toBeTruthy()
    expect(bodyText!.length).toBeGreaterThan(100)
  })

  test('text should be visible on dark background', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })

    const dataTheme = await page.locator('html').getAttribute('data-theme')
    expect(dataTheme).toBe('dark')

    // 본문 텍스트가 보여야 함
    const bodyText = await page.locator('body').textContent()
    expect(bodyText!.length).toBeGreaterThan(50)
  })
})

// D37 — Tab 은 화면이 다 공개되고 하이드레이트된 뒤에 누른다.
//
// 홈은 loading.tsx(Suspense) → page 로 스트리밍된다. React 19.2 는 도착한 page HTML 을 숨은
// <div hidden id="S:n"> 에 두고 경계 표지를 '$~'(공개 대기)로 바꾼 뒤, 뼈대가 처음 그려지고 300ms 쯤
// 지나서야 옮겨 붙인다. 그 틈엔 포커스 가능한 것이 건너뛰기 링크(와 하이드레이션이 먼저 끝났다면 동의
// 배너)뿐이라, domcontentloaded 직후 누른 다섯 번의 Tab 이 건너뛰기 → 배너 → 문서 밖(BODY)으로
// 나갔다(wave 19 빌드 3/4, wave 18 a8d5b85 빌드도 chromium 2/10 실패 — 회귀가 아니라 테스트가 일렀다).
// 공개 · 하이드레이션 때 DOM 노드와 포커스는 그대로 남고, 공개 뒤 순서는 건너뛰기 → 헤더 → 본문 →
// … → 배너(맨 끝)다. 같은 조사에서 나온 실제 결함(이미 고른 방문자에게 배너가 떴다 사라지며 그 위의
// 포커스를 잃던 것)은 ConsentContext 에서 고쳤고 아래 'returning visitor' 테스트가 지킨다.

/** 스트리밍 경계가 모두 공개되고 본문(#main-content)의 컨트롤이 모두 하이드레이트될 때까지 기다린다. */
async function waitForInteractivePage(page: Page): Promise<void> {
  await page.waitForFunction(
    (queuedMarker) => {
      // 공개 대기('$~') · 내용 도착 전('$?') 경계가 남아 있으면 아직이다.
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_COMMENT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const data = (node as Comment).data
        if (data === queuedMarker || data === '$?') return false
      }
      // 공개 전 내용이 머무는 숨은 컨테이너.
      if (document.querySelector('div[hidden][id^="S:"]')) return false
      // React 는 하이드레이트한 DOM 노드에 '__reactFiber$…' 속성을 단다(React 17+ 의 내부 이름 —
      // 바뀌면 이 대기가 시간 초과로 실패해 드러난다). v9 시트(V9Sheet)는 document.body 로 포털하므로
      // 열린 모달의 컨트롤도 함께 본다 — 출생 정보 게이트(/destiny 손님)는 본문에 h1 · 설명만 있다.
      const controls = Array.from(
        document.querySelectorAll(
          '#main-content a[href], #main-content button, [aria-modal="true"] button'
        )
      )
      return (
        controls.length > 0 &&
        controls.every((el) => Object.keys(el).some((key) => key.startsWith('__reactFiber$')))
      )
    },
    QUEUED_REVEAL_MARKER,
    { timeout: 30_000 }
  )
}

type FocusStop = {
  tag: string
  /** 포커스가 문서 안 요소에 있다(BODY · HTML 이 아니다). */
  inDocument: boolean
  skipLink: boolean
  inMain: boolean
  /** 본문 내비 — 헤더 워드마크 · Sign in. */
  inNav: boolean
  /** 페이지 h1 과 같은 구역(히어로)의 컨트롤 — 첫 CTA. */
  inHero: boolean
  inConsentBanner: boolean
  label: string
}

async function tabAndRead(page: Page): Promise<FocusStop> {
  await page.keyboard.press('Tab')
  return page.evaluate(() => {
    const el = document.activeElement
    if (!el || el === document.body || el === document.documentElement) {
      return {
        tag: el?.tagName ?? 'NONE',
        inDocument: false,
        skipLink: false,
        inMain: false,
        inNav: false,
        inHero: false,
        inConsentBanner: false,
        label: '',
      }
    }
    const inNav = !!el.closest('#main-content nav')
    const section = el.closest('#main-content section')
    return {
      tag: el.tagName,
      inDocument: true,
      skipLink: el.matches('a[href="#main-content"]'),
      inMain: !!el.closest('#main-content'),
      inNav,
      inHero: !inNav && !!section?.querySelector('h1'),
      inConsentBanner: !!el.closest('[data-consent-theme]'),
      label: (el.getAttribute('aria-label') || el.textContent || '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 60),
    }
  })
}

const INTERACTIVE_TAGS = ['A', 'BUTTON', 'INPUT', 'TEXTAREA', 'SELECT']
/** 건너뛰기 링크를 포함해 이만큼의 Tab 안에 헤더와 히어로 CTA 까지 닿아야 한다. */
const TABS_TO_PAGE_CONTENT = 5
/** 동의 배너는 본문 · 푸터 뒤(DOM 맨 끝)에 있다 — 이 안에 Tab 으로 닿아야 한다. */
const MAX_TABS_TO_CONSENT_BANNER = 80

test.describe('Keyboard Navigation', () => {
  for (const visitor of ['new', 'returning'] as const) {
    const title = visitor === 'new' ? 'consent banner open' : 'consent already chosen, no banner'
    test(`should be able to tab through interactive elements (${title})`, async ({ page }) => {
      if (visitor === 'returning') {
        await page.addInitScript(() => {
          try {
            window.localStorage.setItem('destinypal-consent', 'granted')
          } catch {
            // storage blocked — the visitor is simply treated as new
          }
        })
      }
      await page.goto('/', { waitUntil: 'domcontentloaded' })
      await waitForInteractivePage(page)

      const banner = page.locator('[data-consent-theme]')
      if (visitor === 'new') await expect(banner).toBeVisible()
      else await expect(banner).toHaveCount(0)

      const stops: FocusStop[] = []
      for (let i = 0; i < TABS_TO_PAGE_CONTENT; i++) stops.push(await tabAndRead(page))
      const trail = stops.map((s) => `${s.tag}:${s.label}`).join(' → ')

      // 매 Tab 이 컨트롤에 선다 — 문서 밖(BODY)으로 새지 않는다.
      for (const stop of stops) expect(INTERACTIVE_TAGS, trail).toContain(stop.tag)
      // 건너뛰기 링크 다음은 곧바로 본문 — 배너든 무엇이든 그 사이에 끼지 않는다.
      expect(stops[0].skipLink, trail).toBe(true)
      expect(
        stops.slice(1).every((s) => s.inMain && !s.inConsentBanner),
        trail
      ).toBe(true)
      // 본문은 헤더(워드마크 · Sign in)에서 시작하고, 이 안에 히어로 CTA 까지 닿는다.
      expect(stops[1].inNav, trail).toBe(true)
      expect(
        stops.some((s) => s.inHero),
        trail
      ).toBe(true)

      if (visitor === 'new') {
        // 열린 배너는 본문 뒤에서 키보드로 닿는다 — 가는 길에 포커스가 문서 밖으로 새지 않는다.
        let reached = false
        for (let i = 0; i < MAX_TABS_TO_CONSENT_BANNER && !reached; i++) {
          const stop = await tabAndRead(page)
          expect(stop.inDocument, `Tab ${TABS_TO_PAGE_CONTENT + i + 1} left the page`).toBe(true)
          reached = stop.inConsentBanner
        }
        expect(reached, 'consent banner reachable by Tab after the page content').toBe(true)
      }
    })
  }

  // D37 — 이미 고른 방문자에겐 로드 중에도 배너가 뜨지 않는다. 배너가 떴다가 공개 뒤에 사라지면,
  // 그 사이 Tab 으로 배너 버튼에 온 키보드 사용자의 포커스가 BODY 로 떨어진다(고치기 전: 첫 프레임을
  // 1.5초 늦추면 배너가 ~1.4초 보였다). 첫 프레임을 늦춰(느린 기기 · 늦은 CSS) 공개 대기를 넓혀 본다.
  test('returning visitor: the consent banner never appears while the page loads', async ({
    page,
  }) => {
    await page.addInitScript((delayMs) => {
      try {
        window.localStorage.setItem('destinypal-consent', 'granted')
      } catch {
        // storage blocked — the visitor is then new, and the mount check below fails loudly
      }
      const t0 = performance.now()
      const raf = window.requestAnimationFrame.bind(window)
      window.requestAnimationFrame = (cb) => {
        const wait = delayMs - (performance.now() - t0)
        if (wait <= 0) return raf(cb)
        return window.setTimeout(() => raf(cb), wait) as unknown as number
      }
      const probe = window as unknown as { __consentBannerMounts: number }
      probe.__consentBannerMounts = 0
      new MutationObserver((records) => {
        for (const record of records) {
          record.addedNodes.forEach((node) => {
            if (!(node instanceof Element)) return
            if (
              node.matches('[data-consent-theme]') ||
              node.querySelector('[data-consent-theme]')
            ) {
              probe.__consentBannerMounts++
            }
          })
        }
      }).observe(document, { childList: true, subtree: true })
    }, 1200)

    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await waitForInteractivePage(page)

    const mounts = await page.evaluate(
      () => (window as unknown as { __consentBannerMounts: number }).__consentBannerMounts
    )
    expect(mounts, 'consent banner mounted for a visitor who already chose').toBe(0)
    await expect(page.locator('[data-consent-theme]')).toHaveCount(0)
  })

  test('escape key should work for closing modals', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    await page.keyboard.press('Escape')
    await expect(page.locator('body')).toBeVisible()

    const bodyText = await page.locator('body').textContent()
    expect(bodyText!.length).toBeGreaterThan(50)
  })

  test('enter key should activate buttons', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })

    const button = page.locator('button').first()
    if ((await button.count()) > 0 && (await button.isVisible())) {
      await button.focus()
      await page.keyboard.press('Enter')
      await expect(page.locator('body')).toBeVisible()
    }
  })
})

test.describe('Focus Visibility', () => {
  test('focused elements should be visually indicated', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })

    const firstLink = page.locator('a[href]').first()
    const count = await firstLink.count()

    if (count > 0 && (await firstLink.isVisible())) {
      await firstLink.focus()

      const focusedElement = page.locator(':focus')
      const focusCount = await focusedElement.count()
      expect(focusCount).toBeGreaterThan(0)
    }
  })

  test('focused button should be visible', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })

    const button = page.locator('button').first()
    if ((await button.count()) > 0 && (await button.isVisible())) {
      await button.focus()

      const focusedElement = page.locator(':focus')
      await expect(focusedElement).toBeVisible()
    }
  })
})

// K2 — WCAG 2.2 SC 2.4.11 Focus Not Obscured (Minimum): 화면 아래 겹층(동의 배너 · 설치 안내 · 알림
// 배너)이 떠 있어도 Tab 으로 포커스를 받은 컨트롤이 그 뒤에 통째로 숨지 않는다.
//
// 고치기 전(7b9a843 빌드)엔 새 방문자에게 열린 동의 배너가 화면 아래 컨트롤을 덮었다 — 홈 'See pricing',
// 요금 'Buy Now' · FAQ, 푸터 링크(문서 끝이라 스크롤로도 못 올라옴), 맨 위로 버튼(고정), 생일 입력
// 모달의 'See my reading'(모달이 포커스를 가두는데 배너가 그 위 층), 타로 입력창(따로 스크롤되는 셸).
// 지금은 배너 높이(--bottom-overlay-h)만큼 scroll-padding · 문서 끝 빈칸 · 셸 아래 여백을 두고, 고정
// 버튼은 그 위로 올라선다. 모달(aria-modal)이 열리면 아래 겹층은 그리지도 닿지도 않는다(M1 — 예전엔
// z-index 를 낮춰 '모든 모달은 z 60 이상' 에 기댔다).

/** 화면 아래 겹층 — 고치기 전 빌드엔 data-bottom-overlay 가 없어 배너 · 설치 안내를 따로 센다. */
const BOTTOM_OVERLAY_SELECTOR = '[data-bottom-overlay], [data-consent-theme], [data-pwa-prompt]'
/** 한 페이지에서 누르는 Tab 상한 — 열린 배너에 닿으면 그 전에 멈춘다. */
const MAX_TABS_FOCUS_OBSCURED = 40
/** 열린 모달 안에서 누르는 Tab · Shift+Tab 수 — 생일 입력 모달의 컨트롤을 한 바퀴 넘게 돈다. */
const MAX_TABS_IN_MODAL = 20
/**
 * 화면 위 붙박이 상단 바(GlobalHeader role=banner · AdminNav · 인앱 안내) — useTopOverlayInset 이
 * data-top-overlay 를 단다. 아래 겹층과 함께 센다(Shift+Tab 으로 올라갈 때 어느 쪽에도 숨지 않는다).
 */
const TOP_AND_BOTTOM_OVERLAY_SELECTOR = `[data-top-overlay], ${BOTTOM_OVERLAY_SELECTOR}`
/** 문서 끝에서 Shift+Tab 으로 올라가며 누르는 상한 — 건너뛰기 링크(문서 첫 Tab)에 닿으면 멈춘다. */
const MAX_SHIFT_TABS_UP_THE_PAGE = 120

type ObscuredCheck = {
  /** 포커스된 컨트롤이 화면 안에 그려져 있다(0 크기 · 화면 밖은 겹층 판정에서 뺀다). */
  onScreen: boolean
  /** 포커스가 동의 배너 안에 있다 — 거기서 멈춘다. */
  inConsentBanner: boolean
  /** 보이는 부분의 모든 표본점이 (자기를 품지 않은) 아래 겹층에 맞았다 = 통째로 가려졌다. */
  obscured: boolean
  label: string
}

/** 스크롤이 멎을 때까지(html 은 scroll-behavior: smooth) 기다린다 — 고정 대기 아님. */
async function waitForScrollToSettle(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        let lastY = Number.NaN
        let still = 0
        const t0 = performance.now()
        const tick = () => {
          const y = window.scrollY
          still = y === lastY ? still + 1 : 0
          lastY = y
          if (still >= 4 || performance.now() - t0 > 2000) resolve()
          else requestAnimationFrame(tick)
        }
        requestAnimationFrame(tick)
      })
  )
}

async function tabAndCheckObscured(
  page: Page,
  key: 'Tab' | 'Shift+Tab' = 'Tab',
  overlaySelector: string = BOTTOM_OVERLAY_SELECTOR
): Promise<ObscuredCheck> {
  await page.keyboard.press(key)
  await waitForScrollToSettle(page)
  return page.evaluate((overlaySelector) => {
    const el = document.activeElement
    const none = { onScreen: false, inConsentBanner: false, obscured: false, label: '' }
    if (!el || el === document.body || el === document.documentElement) return none
    const label = (el.getAttribute('aria-label') || el.textContent || el.tagName)
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60)
    const inConsentBanner = !!el.closest('[data-consent-theme]')
    const rect = el.getBoundingClientRect()
    const left = Math.max(0, rect.left)
    const top = Math.max(0, rect.top)
    const right = Math.min(document.documentElement.clientWidth, rect.right)
    const bottom = Math.min(window.innerHeight, rect.bottom)
    if (right - left < 1 || bottom - top < 1) return { ...none, inConsentBanner, label }
    const overlays = Array.from(document.querySelectorAll(overlaySelector)).filter(
      (overlay) => !overlay.contains(el)
    )
    let covered = 0
    let samples = 0
    for (const fx of [0.15, 0.5, 0.85]) {
      for (const fy of [0.15, 0.5, 0.85]) {
        samples++
        const hit = document.elementFromPoint(left + (right - left) * fx, top + (bottom - top) * fy)
        if (hit && overlays.some((overlay) => overlay.contains(hit))) covered++
      }
    }
    return { onScreen: true, inConsentBanner, obscured: covered === samples, label }
  }, overlaySelector)
}

test.describe('Focus Not Obscured (WCAG 2.4.11)', () => {
  // 홈 · 요금 · FAQ(맨 위로 버튼) · 타로(따로 스크롤되는 셸). 인생 흐름(새 방문자에겐 생일 입력 모달)은
  // 아래 모달 테스트가 본다.
  for (const route of ['/', '/pricing', '/faq', '/tarot']) {
    test(`no focused control is hidden behind the open consent banner: ${route}`, async ({
      page,
    }) => {
      await page.goto(route, { waitUntil: 'domcontentloaded' })
      await waitForInteractivePage(page)
      const banner = page.locator('[data-consent-theme]')
      await expect(banner).toBeVisible()

      const hidden: string[] = []
      for (let i = 1; i <= MAX_TABS_FOCUS_OBSCURED; i++) {
        const stop = await tabAndCheckObscured(page)
        if (stop.inConsentBanner) break
        if (stop.obscured) hidden.push(`Tab ${i}: ${stop.label}`)
      }
      // 배너는 그대로 열려 있다 — Tab 으로 지나가며 닫히거나 사라지지 않았다.
      await expect(banner).toBeVisible()
      expect(hidden, 'focused controls entirely hidden behind a bottom overlay').toEqual([])
    })
  }

  // M1 — 화면 위 붙박이 상단 바(요금 · 블로그의 GlobalHeader)도 포커스를 숨기지 않는다. 브라우저는
  // Shift+Tab 으로 위로 옮긴 포커스를 화면 맨 위 끝에 붙이는데, 고정 헤더(48px)가 그 자리를 덮는다 —
  // useTopOverlayInset 이 헤더 높이만큼 html scroll-padding-top 을 잡는다(홈은 붙박이 바가 없다).
  // 이미 고른 방문자로 열어(아래 배너 없음) 문서 끝 컨트롤에서 Shift+Tab 으로 맨 위까지 올라간다.
  for (const route of ['/', '/pricing', '/blog']) {
    test(`Shift+Tab back up the page never hides focus under a sticky top bar: ${route}`, async ({
      page,
    }) => {
      test.setTimeout(120_000)
      await page.addInitScript(() => {
        try {
          window.localStorage.setItem('destinypal-consent', 'granted')
        } catch {
          // storage blocked — the banner is open and counted as a bottom overlay
        }
      })
      await page.goto(route, { waitUntil: 'domcontentloaded' })
      await waitForInteractivePage(page)
      if (route !== '/') await expect(page.locator('[data-top-overlay]')).toHaveCount(1)

      // 문서의 마지막 컨트롤(푸터 끝)에서 시작한다.
      await page.evaluate(() => {
        const focusable = Array.from(
          document.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex="0"]'
          )
        ).filter((el) => el.getClientRects().length > 0 && !el.closest('[inert]'))
        focusable[focusable.length - 1]?.focus()
      })
      await waitForScrollToSettle(page)

      const hidden: string[] = []
      let reachedTop = false
      for (let i = 1; i <= MAX_SHIFT_TABS_UP_THE_PAGE && !reachedTop; i++) {
        const stop = await tabAndCheckObscured(page, 'Shift+Tab', TOP_AND_BOTTOM_OVERLAY_SELECTOR)
        if (stop.obscured) hidden.push(`Shift+Tab ${i}: ${stop.label}`)
        reachedTop = await page.evaluate(() =>
          (document.activeElement as Element | null)?.matches('a[href="#main-content"]')
        )
      }
      expect(reachedTop, 'Shift+Tab walked back up to the skip link').toBe(true)
      expect(hidden, 'focused controls entirely hidden behind a top/bottom overlay').toEqual([])
    })
  }

  // M1 — 모달이 열려 있는 동안 아래 겹층(동의 배너 …)은 숨고(visibility: hidden — 모달의 z-index 값과
  // 무관) Tab 으로도 닿지 않는다. 포커스는 모달 안에서만 돌고(useFocusTrap, 뒤는 inert) 어떤 포커스도
  // 가려지지 않는다. Esc 로 모달을 닫으면(인생 흐름 게이트 → 홈) 배너가 다시 보인다.
  test('an open modal hides the bottom overlays and keeps Tab inside it: /destiny', async ({
    page,
  }) => {
    await page.goto('/destiny', { waitUntil: 'domcontentloaded' })
    await waitForInteractivePage(page)
    const dialog = page.locator('[role="dialog"][aria-modal="true"]')
    await expect(dialog).toBeVisible()
    const banner = page.locator('[data-consent-theme]')
    await expect(banner).toBeAttached()
    await expect(banner).toBeHidden()

    const hidden: string[] = []
    const escaped: string[] = []
    for (let i = 1; i <= MAX_TABS_IN_MODAL; i++) {
      const stop = await tabAndCheckObscured(page)
      if (stop.obscured) hidden.push(`Tab ${i}: ${stop.label}`)
      const inDialog = await page.evaluate(
        () => !!document.activeElement?.closest('[role="dialog"][aria-modal="true"]')
      )
      if (!inDialog || stop.inConsentBanner) escaped.push(`Tab ${i}: ${stop.label}`)
    }
    for (let i = 1; i <= MAX_TABS_IN_MODAL; i++) {
      await page.keyboard.press('Shift+Tab')
      const inDialog = await page.evaluate(
        () => !!document.activeElement?.closest('[role="dialog"][aria-modal="true"]')
      )
      if (!inDialog) escaped.push(`Shift+Tab ${i}`)
    }
    expect(escaped, 'focus left the open modal').toEqual([])
    expect(hidden, 'focused controls entirely hidden behind a bottom overlay').toEqual([])
    await expect(banner).toBeHidden()

    await page.keyboard.press('Escape')
    await expect(dialog).toHaveCount(0)
    await expect(page.locator('[data-consent-theme]')).toBeVisible()
  })
})

test.describe('Heading Structure', () => {
  test('page should have h1 heading', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const h1 = page.locator('h1')
    const count = await h1.count()

    // 대부분의 페이지에는 h1이 있어야 함
    if (count > 0) {
      await expect(h1.first()).toBeVisible()
    }
  })

  test('headings should be in logical order', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const headings = page.locator('h1, h2, h3, h4, h5, h6')
    const count = await headings.count()

    if (count > 0) {
      const headingLevels: number[] = []
      for (let i = 0; i < Math.min(count, 10); i++) {
        const heading = headings.nth(i)
        if (await heading.isVisible()) {
          const tagName = await heading.evaluate((el) => el.tagName)
          headingLevels.push(parseInt(tagName.charAt(1)))
        }
      }

      if (headingLevels.length > 0) {
        // 첫 번째 헤딩은 h1 또는 h2여야 함
        expect(headingLevels[0]).toBeLessThanOrEqual(2)
      }
    }
  })

  test('heading text should be descriptive', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const h1 = page.locator('h1').first()

    if ((await h1.count()) > 0 && (await h1.isVisible())) {
      const text = await h1.textContent()
      expect(text).toBeTruthy()
      expect(text!.trim().length).toBeGreaterThan(0)
    }
  })
})

test.describe('ARIA Landmarks', () => {
  test('should have main content area', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    // main 랜드마크는 정확히 하나 — 루트 레이아웃의 <main id="main-content">(D36 · N2 가드). 엄격한
    // 로케이터라 둘이면 toBeVisible 자체가 strict mode 위반으로 실패한다(.first() 로 덮지 않는다).
    await expect(page.locator("main, [role='main']")).toHaveCount(1)
    const main = page.getByRole('main')
    await expect(main).toHaveCount(1)
    await expect(main).toBeVisible()
    await expect(main).toHaveAttribute('id', 'main-content')
  })

  test('should have navigation landmark', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const nav = page.locator("nav, [role='navigation']")
    const count = await nav.count()
    expect(count).toBeGreaterThan(0)

    await expect(nav.first()).toBeVisible()
  })

  test('should have header or banner', async ({ page }) => {
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const header = page.locator("header, [role='banner']")
    const count = await header.count()

    if (count > 0) {
      await expect(header.first()).toBeVisible()
    }
  })
})

test.describe('Mobile Accessibility', () => {
  test('should be accessible on mobile viewport', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 })
    await page.goto('/', { waitUntil: 'domcontentloaded' })

    await expect(page.locator('body')).toBeVisible()

    const bodyText = await page.locator('body').textContent()
    expect(bodyText!.length).toBeGreaterThan(50)
  })

  test('touch targets should be large enough', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 })
    await page.goto('/', { waitUntil: 'domcontentloaded' })

    const buttons = page.locator('button')
    const count = await buttons.count()

    for (let i = 0; i < Math.min(count, 3); i++) {
      const button = buttons.nth(i)
      if (await button.isVisible()) {
        const box = await button.boundingBox()
        if (box) {
          // 최소 44px (WCAG 권장) 또는 30px
          expect(box.height).toBeGreaterThanOrEqual(30)
          expect(box.width).toBeGreaterThanOrEqual(30)
        }
      }
    }
  })

  test('should not have horizontal scroll on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 })
    await page.goto('/', { waitUntil: 'domcontentloaded' })

    const bodyWidth = await page.evaluate(() => document.body.scrollWidth)
    const viewportWidth = await page.evaluate(() => window.innerWidth)
    expect(bodyWidth).toBeLessThanOrEqual(viewportWidth + 20)
  })
})

test.describe('Accessibility Page Load Performance', () => {
  test('should load homepage within acceptable time', async ({ page }) => {
    const startTime = Date.now()
    await page.goto('/', { waitUntil: 'domcontentloaded' })
    const loadTime = Date.now() - startTime

    expect(loadTime).toBeLessThan(10000)
    await expect(page.locator('body')).toBeVisible()
  })
})
