/**
 * 타로 카드 의미 사전 — 영어 전용 서빙 중 한국어 카드 이름이 새지 않는다(FX-12).
 *
 * 라이브 점검: /tarot/cards 78장 목록과 각 카드 페이지(/tarot/cards/the-fool …)가 영어 제목
 * 아래에 한국어 이름(바보·마법사·죽음…)을 같이 띄웠다. KO_ENABLED=false 면 proxy 가
 * x-locale 'ko' 를 넘겨도 getServerLocale()(= enabledLocale) 은 'en' 이므로 한글이 없어야 한다.
 * 스위치를 켜면(KO 재활성화) 한국어 이름 + 영어 원명 부제가 그대로 돌아와야 한다.
 */
import { afterEach, describe, it, expect, vi, beforeEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

let xLocale: string | null = 'ko'
vi.mock('next/headers', () => ({
  headers: async () => new Headers(xLocale ? { 'x-locale': xLocale } : {}),
}))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw new Error('NEXT_NOT_FOUND')
  },
}))

const HANGUL = /[\uac00-\ud7a3]/

/** 보이는 텍스트만(JSON-LD script 제외). */
function visibleText(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

async function renderIndex() {
  const { default: Page } = await import('@/app/tarot/cards/page')
  return renderToStaticMarkup(await Page())
}

async function renderCard(slug: string) {
  const { default: Page } = await import('@/app/tarot/cards/[slug]/page')
  return renderToStaticMarkup(await Page({ params: Promise.resolve({ slug }) }))
}

describe('EN-only (KO_ENABLED=false) — 한국어 카드 이름 없음', () => {
  beforeEach(() => {
    xLocale = 'ko' // 한국어를 요청해도 스위치가 영어로 내린다
  })
  afterEach(() => vi.unstubAllEnvs())

  it('/tarot/cards 목록: 78장 영어 이름만, 한글 0자', async () => {
    const text = visibleText(await renderIndex())
    expect(text).toContain('The Fool')
    expect(text).toContain('Death')
    expect(text).toContain('Ace of Cups')
    expect(text).not.toMatch(HANGUL)
  })

  it('/tarot/cards/the-empress: 2MB 애니메이션 대신 정지 포스터를 먼저 띄운다(FX-06)', async () => {
    vi.stubEnv('TAROT_TABLE', 'off') // 움직이는 그림은 옛 덱에만 있다
    const html = await renderCard('the-empress')
    expect(html).toContain('src="/images/tarot/posters/03-empress.webp"')
    expect(html).not.toContain('src="/images/tarot/03-empress.webp"')
    expect(visibleText(html)).toContain('See it move')
  })

  it.each(['the-fool', 'death', 'the-lovers', 'king-of-pentacles'])(
    '/tarot/cards/%s: 제목 아래 한국어 이름이 없다',
    async (slug) => {
      const html = await renderCard(slug)
      const text = visibleText(html)
      expect(text).toMatch(/Tarot Card Meaning/)
      expect(text).not.toMatch(HANGUL)
    }
  )
})

describe('KO 재활성화 시 — 한국어 이름 + 영어 원명 부제 유지', () => {
  it('스위치를 켜면 한국어 페이지에 한글 이름과 영어 원명이 함께 나온다', async () => {
    vi.resetModules()
    vi.doMock('@/i18n/localeSwitch', async (importOriginal) => {
      const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
      return { ...m, ...m.createLocalePolicy(true) }
    })
    xLocale = 'ko'
    const index = visibleText(await renderIndex())
    expect(index).toContain('바보')
    expect(index).toContain('The Fool')
    const card = visibleText(await renderCard('the-fool'))
    expect(card).toContain('바보(The Fool) 카드 의미')
    vi.doUnmock('@/i18n/localeSwitch')
    vi.resetModules()
  })
})
