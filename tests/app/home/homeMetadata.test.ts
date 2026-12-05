/**
 * 홈 메타데이터 — description 은 155자 이하(검색 스니펫 잘림 · e2e/seo.spec 의 < 160).
 * ko · en · 레퍼럴(?ref=) 세 갈래 모두.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

// 로케일 스위치를 켠 상태(KO_ENABLED=true)로 돈다 — 한국어 재활성화 경로 회귀 테스트(owner decision 20).
// 영어 전용(기본값) 동작은 tests/i18n/enOnly.*.test.ts 가 지킨다.
vi.mock('@/i18n/localeSwitch', async (importOriginal) => {
  const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
  return { ...m, ...m.createLocalePolicy(true) }
})

let locale: 'ko' | 'en' = 'en'
vi.mock('next/headers', () => ({
  headers: async () => new Map([['x-locale', locale]]),
}))
vi.mock('@/app/(main)/MainPageClient', () => ({ default: () => null }))
vi.mock('@/lib/metrics', () => ({ recordCounter: vi.fn() }))

import { generateMetadata } from '@/app/(main)/page'

const meta = (sp: Record<string, string> = {}) =>
  generateMetadata({ searchParams: Promise.resolve(sp) })

describe('home generateMetadata description length', () => {
  beforeEach(() => {
    locale = 'en'
  })

  it('en description is at most 155 characters', async () => {
    const m = await meta()
    expect(typeof m.description).toBe('string')
    expect(m.description!.length).toBeLessThanOrEqual(155)
    expect(m.description).toMatch(/Saju Card/)
  })

  it('ko description is at most 155 characters', async () => {
    locale = 'ko'
    const m = await meta()
    expect(m.description!.length).toBeLessThanOrEqual(155)
    expect(m.description).toMatch(/사주 카드/)
  })

  it('referral (?ref=) description is at most 155 characters', async () => {
    locale = 'ko'
    const m = await meta({ ref: 'abc123' })
    expect(m.description!.length).toBeLessThanOrEqual(155)
    expect(m.description).toMatch(/free Saju Card/)
  })
})
