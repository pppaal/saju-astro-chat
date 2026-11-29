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
