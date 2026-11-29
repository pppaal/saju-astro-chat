/**
 * sitemap — 영어 전용(owner decision 20, KO_ENABLED=false 기본값).
 * 영어 URL 만 싣고 /ko URL · ko hreflang alternates 는 내지 않는다(/ko 는 영어 URL 로 308).
 * 한국어 재활성화 경로는 sitemap.test.ts 가 스위치를 켜서 지킨다.
 */

import { describe, it, expect } from 'vitest'
import sitemap from '@/app/sitemap'

const BASE = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

describe('sitemap — EN-only', () => {
  const entries = sitemap()
  const urls = entries.map((e) => e.url)

  it('has no /ko URL at all', () => {
    expect(urls.filter((u) => u === `${BASE}/ko` || u.startsWith(`${BASE}/ko/`))).toEqual([])
  })

  it('emits no ko hreflang alternates', () => {
    for (const entry of entries) {
      const langs = entry.alternates?.languages as Record<string, string> | undefined
      expect(langs?.ko, entry.url).toBeUndefined()
    }
  })

  it('still lists every English page once', () => {
    expect(urls).toContain(BASE)
    expect(urls).toContain(`${BASE}/pricing`)
    expect(urls).toContain(`${BASE}/compatibility/free`)
    expect(urls).toContain(`${BASE}/tarot/cards/the-fool`)
    expect(urls).toContain(`${BASE}/saju/ilju/gapja`)
    expect(urls).toContain(`${BASE}/saju/sibsin/jeongjae`)
    // 78 tarot cards, 60 ilju, 10 sibsin — one URL each (no ko twin).
    expect(urls.filter((u) => u.includes('/tarot/cards/'))).toHaveLength(78)
    expect(urls.filter((u) => /\/saju\/ilju\/[a-z]+$/.test(u))).toHaveLength(60)
    expect(urls.filter((u) => /\/saju\/sibsin\/[a-z]+$/.test(u))).toHaveLength(10)
    expect(new Set(urls).size).toBe(urls.length)
  })

  it('/free (merged into home) stays out', () => {
    expect(urls).not.toContain(`${BASE}/free`)
  })
})
