/**
 * 우리 카드는 라이더-웨이트 덱이 아니다(따로 그린 그림이다) — 타로 · 카드 의미 페이지의 글, 검색
 * 설명, 구조화 데이터 어디에도 그렇게 적지 않는다.
 */
import fs from 'node:fs'
import path from 'node:path'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

let locale: 'en' | 'ko' = 'en'
vi.mock('next/headers', () => ({ headers: async () => new Headers({ 'x-locale': locale }) }))
vi.mock('@/i18n/localeSwitch', async (importOriginal) => {
  const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
  return { ...m, ...m.createLocalePolicy(true) }
})

const CLAIM = /rider|waite|라이더|웨이트/i

describe.each(['en', 'ko'] as const)('덱을 라이더-웨이트라고 부르지 않는다 (%s)', (l) => {
  beforeEach(() => {
    locale = l
  })

  // 이 페이지에는 구조화 데이터가 따로 없다(화면에 없는 질문답은 지웠다) — 검색 설명만 본다.
  it('/tarot — 검색 설명', async () => {
    const { default: Layout, generateMetadata } = await import('@/app/tarot/layout')
    const description = JSON.stringify(await generateMetadata())
    expect(description).toContain('78')
    expect(description).not.toMatch(CLAIM)
    expect(renderToStaticMarkup(<Layout>{null}</Layout>)).not.toMatch(CLAIM)
  })

  it('/tarot/cards — 검색 설명과 화면', async () => {
    const { default: Page, generateMetadata } = await import('@/app/tarot/cards/page')
    expect(JSON.stringify(await generateMetadata())).not.toMatch(CLAIM)
    expect(renderToStaticMarkup(await Page())).not.toMatch(CLAIM)
  })

  it('/tarot/cards/strength — 검색 설명과 화면', async () => {
    const { default: Page, generateMetadata } = await import('@/app/tarot/cards/[slug]/page')
    const props = { params: Promise.resolve({ slug: 'strength' }) }
    expect(JSON.stringify(await generateMetadata(props))).not.toMatch(CLAIM)
    expect(renderToStaticMarkup(await Page(props))).not.toMatch(CLAIM)
  })
})

describe('글감', () => {
  it('78장의 의미 글', async () => {
    const { tarotDeck } = await import('@/lib/tarot/data')
    expect(tarotDeck).toHaveLength(78)
    expect(JSON.stringify(tarotDeck)).not.toMatch(CLAIM)
  })

  it('블로그에서 우리 타로를 말하는 문장', () => {
    const dir = path.join(process.cwd(), 'src/data/blog/posts')
    const bad = fs.readdirSync(dir).flatMap((file) =>
      fs
        .readFileSync(path.join(dir, file), 'utf8')
        .split('\n')
        .filter((line) => /DestinyPal/.test(line) && CLAIM.test(line))
        .map((line) => `${file}: ${line.slice(0, 80)}`)
    )
    expect(bad).toEqual([])
  })
})
