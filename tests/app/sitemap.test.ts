/**
 * sitemap 이 /ko 경로 프리픽스 규약대로 en/ko URL 쌍 + hreflang alternates 를
 * 내보내는지 검증. (proxy.ts 리라이트 · SEO.tsx canonical 과 한 세트)
 */

import { describe, it, expect, vi } from 'vitest'

// 로케일 스위치를 켠 상태(KO_ENABLED=true)로 돈다 — 이 파일은 한국어 서빙 경로를 검증하므로
// 재활성화 회귀 테스트로 남긴다(owner decision 20). 영어 전용 기본 동작은 tests/i18n/enOnly.*.test.ts · tests/proxy.enOnly.test.ts.
vi.mock('@/i18n/localeSwitch', async (importOriginal) => {
  const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
  return { ...m, ...m.createLocalePolicy(true) }
})
import sitemap from '@/app/sitemap'

const BASE = process.env.NEXT_PUBLIC_BASE_URL || 'https://destinypal.com'

describe('sitemap — 언어별 URL 쌍', () => {
  const entries = sitemap()
  const urls = new Set(entries.map((e) => e.url))

  it('루트의 en/ko 쌍이 모두 존재한다', () => {
    expect(urls.has(BASE)).toBe(true)
    expect(urls.has(`${BASE}/ko`)).toBe(true)
  })

  it('무료 허브 등 주요 페이지도 /ko 변형을 가진다', () => {
    expect(urls.has(`${BASE}/free`)).toBe(true)
    expect(urls.has(`${BASE}/ko/free`)).toBe(true)
    expect(urls.has(`${BASE}/pricing`)).toBe(true)
    expect(urls.has(`${BASE}/ko/pricing`)).toBe(true)
  })

  it('alternates 는 en/ko 가 서로 다른 URL 을 가리킨다', () => {
    for (const entry of entries) {
      const langs = entry.alternates?.languages as Record<string, string> | undefined
      if (!langs) continue
      expect(langs.en).toBeTruthy()
      expect(langs.ko).toBeTruthy()
      expect(langs.en).not.toBe(langs.ko)
      expect(langs.ko).toContain('/ko')
    }
  })

  it('모든 entry 가 alternates 쌍을 가진다(단일 URL i18n 회귀 방지)', () => {
    for (const entry of entries) {
      const langs = entry.alternates?.languages as Record<string, string> | undefined
      expect(langs, `missing alternates: ${entry.url}`).toBeTruthy()
    }
  })

  it('타로 카드 사전(인덱스 + 78장)이 en/ko 쌍으로 들어간다', () => {
    expect(urls.has(`${BASE}/tarot/cards`)).toBe(true)
    expect(urls.has(`${BASE}/ko/tarot/cards`)).toBe(true)
    expect(urls.has(`${BASE}/tarot/cards/the-fool`)).toBe(true)
    expect(urls.has(`${BASE}/ko/tarot/cards/the-fool`)).toBe(true)
    const cardEntries = entries.filter((e) => e.url.includes('/tarot/cards/'))
    // 78장 × en/ko
    expect(cardEntries).toHaveLength(156)
  })

  // 성장 계획 #2 — 무료 2027 미리보기와 달력 예시 달이 진입점으로 실린다.
  it('includes the free /calendar, its /calendar/preview sample month and the free /2027 preview (en/ko)', () => {
    for (const p of ['/2027', '/calendar', '/calendar/preview']) {
      expect(urls.has(`${BASE}${p}`), p).toBe(true)
      expect(urls.has(`${BASE}/ko${p}`), p).toBe(true)
    }
  })

  it('drops /2027 when the year sales kill switch is off', () => {
    const prev = process.env.YEAR_REPORT_2027
    process.env.YEAR_REPORT_2027 = 'off'
    try {
      const off = new Set(sitemap().map((e) => e.url))
      expect(off.has(`${BASE}/2027`)).toBe(false)
      expect(off.has(`${BASE}/calendar`)).toBe(true)
      expect(off.has(`${BASE}/calendar/preview`)).toBe(true)
    } finally {
      if (prev === undefined) delete process.env.YEAR_REPORT_2027
      else process.env.YEAR_REPORT_2027 = prev
    }
  })

  it('중복 URL 이 없다', () => {
    expect(urls.size).toBe(entries.length)
  })
})
