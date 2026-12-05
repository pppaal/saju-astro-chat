/**
 * 영어 전용(owner decision 20, KO_ENABLED=false 기본값) — 영어 방문자 화면에 한글 UI 문구가
 * 새지 않는지(L2). 프로덕션 빌드 크롤에서 찾은 누수 지점을 단위 테스트로 잠근다.
 * 브라우저 전역 가드는 e2e/public-pages-smoke.spec.ts 의 'no visible Hangul' 블록.
 *
 *  - /offline(서비스워커 폴백) · global-error(루트 레이아웃까지 깨진 경우): EN 문구 · lang=en
 *  - 공유 페이지 /r/[token] + OG 이미지: 옛 한국어 공유(isKo=true)·없는 토큰도 UI 문구는 영어
 *    (저장된 본문 — 공유 당시 언어의 헤드라인 등 — 은 사용자 콘텐츠라 그대로 둔다)
 *  - SEO 표면(/saju/ilju · /saju/sibsin · /tarot/cards): 영어 화면은 한글 음 대신 로마자(Gapja ·
 *    Bigyeon)·영어 이름을 쓰고, 다른 언어 카드 이름(바보)은 싣지 않는다 — 한국어 요청 헤더로 와도
 */
import React from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { render, screen, cleanup } from '@testing-library/react'

const getShareLink = vi.fn()
vi.mock('@/lib/share/shareLink', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/share/shareLink')>()
  return {
    ...actual,
    getShareLink: (...a: unknown[]) => getShareLink(...a),
    bumpShareViews: vi.fn(async () => 99),
  }
})
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn() }))
vi.mock('@/lib/share/ogFont', () => ({ loadOgFonts: vi.fn(async () => []) }))
vi.mock('next/og', () => ({
  ImageResponse: class {
    element: React.ReactElement
    constructor(element: React.ReactElement) {
      this.element = element
    }
  },
}))
vi.mock('@/lib/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))
// 한국어 브라우저 요청 — x-locale · Accept-Language · 쿠키가 전부 ko 여도 서버 로케일은 en.
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-locale': 'ko', 'accept-language': 'ko-KR,ko;q=0.9' }),
  cookies: async () => ({ get: (k: string) => (k === 'locale' ? { value: 'ko' } : undefined) }),
}))
// I18nProvider 없이 /offline 을 렌더 — 실제 provider 의 로케일은 스위치를 거쳐 늘 en 이다.
vi.mock('@/i18n/I18nProvider', () => ({ useI18n: () => ({ locale: 'en' }) }))

import { KO_ENABLED } from '@/i18n/localeSwitch'
import OfflinePage from '@/app/offline/page'
import GlobalError from '@/app/global-error'
import OgImage from '@/app/r/[token]/opengraph-image'
import SharedReadingPage from '@/app/r/[token]/page'
import IljuHubPage from '@/app/saju/ilju/page'
import IljuDetailPage from '@/app/saju/ilju/[slug]/page'
import SibsinHubPage from '@/app/saju/sibsin/page'
import SibsinDetailPage, { generateMetadata as sibsinMetadata } from '@/app/saju/sibsin/[slug]/page'
import TarotCardsPage from '@/app/tarot/cards/page'
import TarotCardPage from '@/app/tarot/cards/[slug]/page'
import { iljuRomanName } from '@/lib/saju/iljuProfile'
import { sibsinEnName, sibsinRomanName } from '@/lib/saju/sibsinProfile'

const HANGUL = /[가-힣ㄱ-ㆎ]/
const strip = (html: string) =>
  html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
const params = { params: Promise.resolve({ token: 'tok' }) }

beforeEach(() => {
  getShareLink.mockReset()
  cleanup()
})

describe('EN-only — switch default', () => {
  it('KO is disabled', () => {
    expect(KO_ENABLED).toBe(false)
  })
})

describe('EN-only — offline and global error screens', () => {
  it('/offline renders English copy only', () => {
    const html = renderToStaticMarkup(<OfflinePage />)
    expect(strip(html)).toContain('You’re offline')
    expect(strip(html)).toContain('Try again')
    expect(HANGUL.test(strip(html))).toBe(false)
  })

  it('global-error renders English copy and <html lang="en"> even with a ko cookie', () => {
    document.cookie = 'locale=ko; path=/'
    // <html> 를 div 안에 렌더할 수 없어 마크업으로 본다(첫 렌더 = 서버와 같은 en).
    const html = renderToStaticMarkup(
      <GlobalError error={Object.assign(new Error('x'), { digest: 'd1' })} reset={() => {}} />
    )
    expect(html).toContain('<html lang="en"')
    expect(strip(html)).toContain('Something went wrong')
    expect(HANGUL.test(strip(html))).toBe(false)
    document.cookie = 'locale=; max-age=0; path=/'
  })
})

describe('EN-only — share page /r/[token] chrome', () => {
  // 옛 한국어 공유 — UI 문구가 한국어로 그려지던 분기. 본문(헤드라인)은 영어로 넣어
  // 남는 한글이 있으면 그건 화면 문구라는 뜻이 되게 한다.
  const legacyKoDay = {
    v: 1,
    kind: 'day',
    isKo: true,
    headline: 'A day to start something',
    subline: 'Momentum is on your side',
    score: 82,
    tone: 'positive',
    dateLabel: 'Nov 29',
    curve: [40, 55, 70, 82],
    markerIndex: 3,
  }
  const legacyKoLifeV2 = {
    v: 2,
    kind: 'life',
    isKo: true,
    crossType: 'steady-building Free Spirit',
    lifeShape: 'Ups and downs',
  }

  it('a legacy ko life (v2) share renders English labels', async () => {
    getShareLink.mockResolvedValueOnce(legacyKoLifeV2)
    const el = await SharedReadingPage(params as never)
    const text = strip(renderToStaticMarkup(el as React.ReactElement))
    expect(text).toContain('SAJU TYPE')
    expect(HANGUL.test(text)).toBe(false)
  })

  it('a legacy ko day share renders English labels', async () => {
    getShareLink.mockResolvedValueOnce(legacyKoDay)
    const el = await SharedReadingPage(params as never)
    const text = strip(renderToStaticMarkup(el as React.ReactElement))
    expect(text).toContain('A day to start something')
    expect(HANGUL.test(text)).toBe(false)
  })

  it('OG image: legacy ko share and an unknown token draw English text', async () => {
    for (const reading of [legacyKoLifeV2, legacyKoDay, null]) {
      getShareLink.mockResolvedValueOnce(reading)
      const res = (await OgImage(params)) as unknown as { element: React.ReactElement }
      const text = strip(renderToStaticMarkup(res.element))
      expect(HANGUL.test(text), JSON.stringify(reading)).toBe(false)
    }
  })
})

describe('EN-only — SEO surfaces render no Hangul for a ko-header request', () => {
  const render = async (el: unknown) =>
    strip(renderToStaticMarkup((await el) as React.ReactElement))

  it('/saju/ilju hub and a detail page use romanised readings', async () => {
    const hub = await render(IljuHubPage())
    expect(hub).toContain('Rat · Gapja')
    expect(HANGUL.test(hub)).toBe(false)
    const detail = await render(IljuDetailPage({ params: Promise.resolve({ slug: 'gapja' }) }))
    expect(detail).toContain('Gapja')
    expect(HANGUL.test(detail)).toBe(false)
  })

  it('/saju/sibsin hub, detail page and metadata use romanised / English names', async () => {
    const hub = await render(SibsinHubPage())
    expect(hub).toContain('Bigyeon')
    expect(HANGUL.test(hub)).toBe(false)
    const params = { params: Promise.resolve({ slug: 'bigyeon' }) }
    const detail = await render(SibsinDetailPage(params))
    expect(detail).toContain('Rival') // '다른 십성' 링크가 영어 이름
    expect(HANGUL.test(detail)).toBe(false)
    const meta = await sibsinMetadata(params)
    expect(String(meta.title)).toContain('Peer (Bigyeon)')
    expect(HANGUL.test(JSON.stringify(meta))).toBe(false)
  })

  it('/tarot/cards index and a card page show no Korean card names', async () => {
    const index = await render(TarotCardsPage())
    expect(index).toContain('The Fool')
    expect(HANGUL.test(index)).toBe(false)
    const card = await render(TarotCardPage({ params: Promise.resolve({ slug: 'the-fool' }) }))
    expect(HANGUL.test(card)).toBe(false)
  })

  it('romanisation helpers', () => {
    expect(iljuRomanName({ slug: 'gyeongo' })).toBe('Gyeongo')
    expect(sibsinRomanName('비견')).toBe('Bigyeon')
    expect(sibsinEnName('겁재')).toBe('Rival')
    expect(sibsinRomanName('없음')).toBe('없음')
  })
})

describe('EN-only — rendered via testing-library (smoke)', () => {
  it('/offline heading is English', () => {
    render(<OfflinePage />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toMatch(/offline|online/i)
  })
})
