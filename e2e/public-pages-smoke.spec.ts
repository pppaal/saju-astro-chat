import { expect, test } from '@playwright/test'

const PUBLIC_ROUTES = [
  '/',
  '/pricing',
  '/about',
  '/faq',
  '/contact',
  '/blog',
  // The routes below are intentional client-side redirect entry points, not
  // standalone public pages, so a strict toHaveURL() can never pass:
  //   - /report           → redirect('/destiny-map/result')
  //   - /destiny-map       → router.replace('/?openBirth=1&next=…' | '/destiny-map/counselor?…')
  //   - /calendar          → router.replace('/?openBirth=1&next=…') when no birth info
  // They redirect on mount (collecting birth info from the home modal as the
  // single source of truth), so they're excluded from this static smoke.
  '/tarot',
  '/compatibility',
  '/policy/terms',
  '/policy/privacy',
  '/policy/refund',
  // 프로그램매틱 SEO 표면 — 무로그인·무DB 서버 렌더 페이지들.
  // 색인 대상이라 여기서 렌더 깨짐을 조기에 잡는다.
  // (/free 는 홈으로 308 통합 — 아래 redirect 테스트가 따로 본다.)
  '/fortune',
  '/fortune/horse',
  '/tarot/cards',
  '/tarot/cards/the-fool',
  // v9.2 운세 달력 공개 샘플(고정 본명 · 2026-11-19) — 로그인·본명 없이 서버 렌더.
  '/calendar/preview',
]

const KEY_LEAK_PATTERNS = [
  /\bheroTitle\b/,
  /\bheroSub\b/,
  /\bsubscribe\b/,
  /\bdestinyMap\b/,
  /\btitleAstrology\b/,
  /\bsubtitleAstrology\b/,
  /\bcreditPacksDesc\b/,
]

test.describe('Public pages smoke', () => {
  test.setTimeout(120000)

  for (const route of PUBLIC_ROUTES) {
    test(`no key leak/mojibake/permanent loading: ${route}`, async ({ page }, testInfo) => {
      try {
        await page.goto(route, { waitUntil: 'domcontentloaded', timeout: 60000 })
        await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {})
        await page.waitForTimeout(1000)
        await expect(page).toHaveURL(
          new RegExp(route === '/' ? '/$' : route.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
        )

        await page
          .waitForFunction(() => !document.body.innerText.includes('Loading...'), undefined, {
            timeout: 11000,
          })
          .catch(() => {})

        const text = await page.locator('body').innerText()
        for (const keyPattern of KEY_LEAK_PATTERNS) {
          expect(text).not.toMatch(keyPattern)
        }

        expect(text).not.toContain('â')
        expect(text).not.toContain('Ã')
        expect(text).not.toContain('ï¿½')
        expect(text).not.toContain('Loading...')

        const headingCount = await page.locator('main h1, h1').count()
        expect(headingCount).toBeGreaterThan(0)
        const headingText = (await page.locator('main h1, h1').first().innerText()).trim()
        expect(headingText.length).toBeGreaterThan(0)
      } catch (error) {
        const safeRouteName = route === '/' ? 'home' : route.replace(/[\/:.?&=]/g, '_')
        try {
          await page.screenshot({
            path: `tmp/test-results/public/public-smoke-${safeRouteName}.png`,
            fullPage: true,
          })
        } catch {
          // no-op
        }

        testInfo.attach(`failure-route-${safeRouteName}`, {
          body: Buffer.from(String(error)),
          contentType: 'text/plain',
        })
        throw error
      }
    })
  }

  test('blog index is not empty when posts exist', async ({ page }) => {
    await page.goto('/blog', { waitUntil: 'domcontentloaded' })
    await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {})
    await page.waitForTimeout(800)

    const cards = await page.locator('a[href^="/blog/"]').count()
    const emptyMessage = page.getByText('No posts in this category yet')
    const hasEmptyMessage = await emptyMessage.isVisible().catch(() => false)

    expect(cards).toBeGreaterThan(0)
    expect(hasEmptyMessage).toBe(false)
  })

  // /free 는 홈으로 통합됐다(next.config redirects). 308 이고 쿼리를 그대로 넘겨야
  // 소셜 바이오·공유 QR(?s=card)·푸시 링크가 끊기지 않는다.
  // 영어 전용(owner decision 20): /ko · /ko/* 는 영어 URL 로 308(쿼리 유지, ?lang 핀 제거),
  // /ko/free 는 영어 홈으로 바로 간다.
  for (const [from, to] of [
    ['/free?s=card', '/?s=card'],
    ['/ko/free?s=card', '/?s=card'],
    ['/ko', '/'],
    ['/ko/pricing?lang=ko&x=1', '/pricing?x=1'],
  ] as const) {
    test(`${from} permanently redirects to ${to}`, async ({ request }) => {
      const res = await request.get(from, { maxRedirects: 0 })
      expect(res.status()).toBe(308)
      const location = new URL(res.headers()['location'] ?? '', res.url())
      expect(`${location.pathname}${location.search}`).toBe(to)
    })
  }
})

// D27 — loading.tsx → page 스트리밍 교체 동안 id · data-testid · <header> · <main> 이 겹치지 않는다.
// React 는 도착한 page HTML 을 숨은 컨테이너에 두었다가 다음 프레임에 공개한다. 그 틈에 루트
// provider(I18n · 세션 · 동의) 값이 바뀌면 React 가 경계를 클라이언트에서 새로 그려, 숨은 서버
// 사본과 보이는 사본이 함께 있었다(buy-pack-* ×2, #home-headline ×2). 첫 프레임을 늦춰(렌더를 막는
// CSS 가 늦은 느린 기기와 같은 조건) 그 틈을 넓힌 뒤, 로드 내내 노드 수를 기록해 정착한 화면보다
// 많았던 적이 없는지 본다. 정착 후 하나뿐인 것은 로드 중에도 하나를 넘으면 안 된다.
type DomCensus = { max: Record<string, number>; final: Record<string, number> }

const DUPLICATE_DOM_ROUTES = ['/', '/pricing'] as const
const FIRST_FRAME_DELAY_MS = 1200

test.describe('Streaming swap leaves no duplicate DOM', () => {
  for (const route of DUPLICATE_DOM_ROUTES) {
    for (const storedConsent of [false, true]) {
      test(`${route}${storedConsent ? ' (returning visitor)' : ''}`, async ({ page }) => {
        await page.addInitScript(
          ({ delayMs, consent }) => {
            if (consent) {
              try {
                window.localStorage.setItem('destinypal-consent', 'granted')
              } catch {
                // storage unavailable — the visitor is simply treated as new
              }
            }
            const t0 = performance.now()
            const raf = window.requestAnimationFrame.bind(window)
            window.requestAnimationFrame = (cb) => {
              const wait = delayMs - (performance.now() - t0)
              if (wait <= 0) return raf(cb)
              return window.setTimeout(() => raf(cb), wait) as unknown as number
            }
            const max: Record<string, number> = {}
            const census = () => {
              const counts: Record<string, number> = {}
              const bump = (key: string) => {
                counts[key] = (counts[key] ?? 0) + 1
              }
              document.querySelectorAll('[id]').forEach((el) => bump(`#${el.id}`))
              document
                .querySelectorAll('[data-testid]')
                .forEach((el) => bump(`[data-testid=${el.getAttribute('data-testid')}]`))
              document.querySelectorAll('header').forEach(() => bump('<header>'))
              document.querySelectorAll('main').forEach(() => bump('<main>'))
              for (const [key, n] of Object.entries(counts)) max[key] = Math.max(max[key] ?? 0, n)
              return counts
            }
            new MutationObserver(() => census()).observe(document, {
              childList: true,
              subtree: true,
            })
            ;(window as unknown as { __domCensus: () => DomCensus }).__domCensus = () => ({
              max: { ...max },
              final: census(),
            })
          },
          { delayMs: FIRST_FRAME_DELAY_MS, consent: storedConsent }
        )

        await page.goto(route, { waitUntil: 'load', timeout: 60000 })
        // 늦춘 첫 프레임 + React 공개 스로틀이 다 지난 뒤의 화면을 '정착'으로 본다.
        await page.waitForTimeout(FIRST_FRAME_DELAY_MS + 2000)
        const { max, final } = await page.evaluate(() =>
          (window as unknown as { __domCensus: () => DomCensus }).__domCensus()
        )

        expect(final['<main>'] ?? 0).toBeGreaterThan(0)
        const duplicated = Object.entries(max)
          .filter(([key, n]) => n > Math.max(1, final[key] ?? 0))
          .map(([key, n]) => `${key} ×${n} (settled ×${final[key] ?? 0})`)
        expect(duplicated, 'nodes duplicated during the streaming swap').toEqual([])
      })
    }
  }
})

// D36 — 한 페이지에 <main> 랜드마크는 하나, 루트 레이아웃의 <main id="main-content"> 뿐이다.
// 페이지 · 클라이언트가 자기 <main> 을 또 그리면 중첩 랜드마크(axe landmark-no-duplicate-main)가
// 되고 엄격한 'main' 로케이터가 깨진다. 소스 가드는 tests/a11y/singleMainLandmark.test.ts,
// 여기선 실제 렌더(게이트 · 클라이언트 화면 포함)를 싸게 본다.
const ONE_MAIN_ROUTES = [
  '/',
  '/pricing',
  '/destiny', // 출생 정보 없음 → BirthGate
  '/calendar', // 출생 정보 없음 → BirthGate
  '/calendar/preview', // CalendarClient
  '/blog',
  '/faq',
  '/about',
  '/tarot/cards',
  '/saju/ilju',
  '/compatibility',
] as const

test.describe('One main landmark per page (D36)', () => {
  for (const route of ONE_MAIN_ROUTES) {
    test(`exactly one <main>: ${route}`, async ({ page }) => {
      await page.goto(route, { waitUntil: 'load', timeout: 60000 })
      await page.waitForLoadState('networkidle', { timeout: 6000 }).catch(() => {})
      // 숨은 사본까지 센다(스트리밍 교체 중 서버 사본 포함) — 정착하면 정확히 하나.
      await expect(page.locator('main, [role="main"]')).toHaveCount(1)
      await expect(page.getByRole('main')).toHaveCount(1)
      await expect(page.locator('main')).toHaveAttribute('id', 'main-content')
    })
  }
})

// 영어 전용(owner decision 20 · L2) — 한국어 브라우저(Accept-Language ko-KR + locale=ko 쿠키)로
// 와도 화면 글자 · 접근성 속성(aria-label/title/alt/placeholder) · <title>/<meta description> 에
// 한글이 보이지 않는다. 한자(甲子 등 v9 디자인 글리프)는 한글이 아니라 걸리지 않는다.
// 의도된 한글만 아래 허용 목록에 이유와 함께 둔다 — 새 항목은 '정말 영어 방문자에게 보여야 하나'를
// 먼저 묻고, 아니면 ko/en 쌍의 EN 쪽을 쓰도록 고친다.
const HANGUL_GUARD_ROUTES = [
  '/',
  '/?openBirth=1', // 출생 정보 모달 열린 상태
  '/pricing',
  '/tarot',
  '/tarot/cards',
  '/tarot/cards/the-fool',
  '/compatibility',
  '/calendar/preview',
  '/saju/ilju',
  '/saju/ilju/gapja',
  '/saju/sibsin',
  '/saju/sibsin/bigyeon',
  '/blog',
  '/policy/terms',
  '/this-page-does-not-exist', // 404
] as const

const HANGUL_ALLOWLIST: ReadonlyArray<{ route: RegExp; runs: readonly string[]; reason: string }> =
  [
    {
      route: /^\/policy\/terms$/,
      runs: ['소비자단체소송', '집단분쟁조정'],
      reason: 'Korean statutes named verbatim in the governing-law clause of the EN legal text',
    },
  ]

type HangulHit = { where: string; run: string; context: string }

/** 브라우저 안에서 돈다 — 보이는 텍스트 노드 · 접근성 속성 · title/meta description 의 한글 묶음. */
function collectHangul(): HangulHit[] {
  const RE = /[가-힣ㄱ-ㆎ]+/g
  const hits: HangulHit[] = []
  const add = (where: string, text: string) => {
    for (const run of text.match(RE) ?? []) {
      hits.push({ where, run, context: text.replace(/\s+/g, ' ').trim().slice(0, 100) })
    }
  }
  const visible = (el: Element) =>
    typeof (el as HTMLElement).checkVisibility !== 'function' ||
    (el as HTMLElement).checkVisibility({ checkVisibilityCSS: true })
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const parent = n.parentElement
    if (!parent || !n.nodeValue || !/[가-힣ㄱ-ㆎ]/.test(n.nodeValue)) continue
    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE'].includes(parent.tagName)) continue
    if (!visible(parent)) continue
    add(`text <${parent.tagName.toLowerCase()}>`, n.nodeValue)
  }
  for (const el of document.querySelectorAll('[aria-label],[title],[alt],[placeholder]')) {
    if (!visible(el)) continue
    for (const attr of ['aria-label', 'title', 'alt', 'placeholder']) {
      const v = el.getAttribute(attr)
      if (v) add(`@${attr} <${el.tagName.toLowerCase()}>`, v)
    }
  }
  add('<title>', document.title)
  add(
    'meta description',
    document.querySelector('meta[name="description"]')?.getAttribute('content') ?? ''
  )
  return hits
}

test.describe('No visible Hangul for a Korean-browser visitor (EN-only)', () => {
  test.use({ locale: 'ko-KR', extraHTTPHeaders: { 'Accept-Language': 'ko-KR,ko;q=0.9' } })

  for (const route of HANGUL_GUARD_ROUTES) {
    test(`no Hangul: ${route}`, async ({ page, context, baseURL }) => {
      await context.addCookies([
        { name: 'locale', value: 'ko', url: baseURL ?? 'http://localhost:3000' },
      ])
      await page.goto(route, { waitUntil: 'domcontentloaded', timeout: 60000 })
      // networkidle 은 분석 스크립트로 자주 안 오므로 짧게 — 스트리밍 공개만 기다린다.
      await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {})
      await page.waitForTimeout(800)
      if (route === '/?openBirth=1') {
        await expect(page.locator('[role="dialog"][aria-modal="true"]').first()).toBeVisible()
      }

      expect(await page.locator('html').getAttribute('lang')).toBe('en')
      const path = route.split('?')[0]
      const allowed = HANGUL_ALLOWLIST.filter((a) => a.route.test(path)).flatMap((a) => a.runs)
      const leaks = (await page.evaluate(collectHangul)).filter(
        (hit) => !allowed.some((ok) => ok.includes(hit.run))
      )
      expect(leaks, `Hangul visible on ${route}`).toEqual([])
    })
  }
})
