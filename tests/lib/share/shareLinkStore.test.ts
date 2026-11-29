// tests/lib/share/shareLinkStore.test.ts
//
// shareLink 저장소 — 공유 종류 타입 가드·createShareLink·
// getShareLink(종류 분기·버전·타로 cards 검증·에러)·bumpShareViews 를 커버.
// (compat/calendar/tarot 공유 라우트가 전부 이 모듈에 의존한다.)

import { describe, it, expect, beforeEach, vi } from 'vitest'

const cacheGet = vi.fn<(k: string) => Promise<unknown>>()
const cacheSet = vi.fn<(k: string, v: unknown, ttl: number) => Promise<boolean>>()
vi.mock('@/lib/cache/redis-cache', () => ({
  cacheGet: (k: string) => cacheGet(k),
  cacheSet: (k: string, v: unknown, ttl: number) => cacheSet(k, v, ttl),
}))
vi.mock('@/lib/logger', () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }))

import {
  isCompatShare,
  isCalendarShare,
  isDayShare,
  isLifeShare,
  isReportShare,
  createShareLink,
  getShareLink,
  bumpShareViews,
} from '@/lib/share/shareLink'

beforeEach(() => {
  vi.clearAllMocks()
  cacheSet.mockResolvedValue(true)
})

describe('공유 종류 타입 가드', () => {
  const guards = [
    ['compatibility', isCompatShare],
    ['calendar', isCalendarShare],
    ['day', isDayShare],
    ['life', isLifeShare],
    ['report', isReportShare],
  ] as const
  it('각 가드는 자기 kind 에만 true', () => {
    for (const [kind, guard] of guards) {
      expect(guard({ kind } as never)).toBe(true)
      expect(guard({ kind: 'tarot' } as never)).toBe(false)
    }
  })
})

describe('createShareLink', () => {
  it('cacheSet 성공 → 토큰 반환', async () => {
    const token = await createShareLink({ v: 1, kind: 'compatibility' } as never)
    expect(typeof token).toBe('string')
    expect((token as string).length).toBeGreaterThan(0)
    expect(cacheSet).toHaveBeenCalledOnce()
  })
  it('cacheSet 실패 → null', async () => {
    cacheSet.mockResolvedValue(false)
    expect(await createShareLink({ v: 1, kind: 'compatibility' } as never)).toBeNull()
  })
})

describe('createShareLink — isKo 는 저장 시점에 로케일 스위치로 정규화 (D38)', () => {
  it('영어 전용(기본)이면 어떤 공유든 isKo:true 를 false 로 저장하고, 입력 객체는 건드리지 않는다', async () => {
    for (const kind of ['report', 'life', 'calendar', 'day', 'compatibility', 'tarot']) {
      cacheSet.mockClear()
      const input = { v: 1, kind, isKo: true, typeName: '착실히 쌓는 자유인' }
      expect(await createShareLink(input as never)).toEqual(expect.any(String))
      expect(cacheSet.mock.calls[0][1]).toEqual({ ...input, isKo: false })
      expect(input.isKo).toBe(true)
    }
  })

  it('KO 를 다시 켜면 보낸 값을 그대로 저장한다 (스위치 하나로 복귀)', async () => {
    vi.resetModules()
    vi.doMock('@/i18n/localeSwitch', async (importOriginal) => {
      const m = await importOriginal<typeof import('@/i18n/localeSwitch')>()
      return { ...m, ...m.createLocalePolicy(true) }
    })
    try {
      const { createShareLink: createWithKo } = await import('@/lib/share/shareLink')
      await createWithKo({ v: 1, kind: 'report', isKo: true } as never)
      await createWithKo({ v: 1, kind: 'report', isKo: false } as never)
      expect(cacheSet.mock.calls.map((c) => (c[1] as { isKo: boolean }).isKo)).toEqual([
        true,
        false,
      ])
    } finally {
      vi.doUnmock('@/i18n/localeSwitch')
      vi.resetModules()
    }
  })
})

describe('getShareLink', () => {
  it('빈 토큰 → null (조회 안 함)', async () => {
    expect(await getShareLink('  ')).toBeNull()
    expect(cacheGet).not.toHaveBeenCalled()
  })
  it('버전 불일치 → null', async () => {
    cacheGet.mockResolvedValue({ v: 2, kind: 'compatibility' })
    expect(await getShareLink('tok')).toBeNull()
  })
  it('궁합 kind → 그대로 반환', async () => {
    cacheGet.mockResolvedValue({ v: 1, kind: 'compatibility' })
    expect(await getShareLink('tok')).toMatchObject({ kind: 'compatibility' })
  })
  it('타로(cards 배열) → 반환, cards 없으면 null', async () => {
    cacheGet.mockResolvedValue({ v: 1, kind: 'tarot', cards: [] })
    expect(await getShareLink('tok')).toMatchObject({ kind: 'tarot' })
    cacheGet.mockResolvedValue({ v: 1, kind: 'tarot' })
    expect(await getShareLink('tok')).toBeNull()
  })
  it('조회 예외 → null', async () => {
    cacheGet.mockRejectedValue(new Error('redis down'))
    expect(await getShareLink('tok')).toBeNull()
  })
})

describe('bumpShareViews', () => {
  it('빈 토큰 → 0', async () => {
    expect(await bumpShareViews('')).toBe(0)
  })
  it('이전 값 +1', async () => {
    cacheGet.mockResolvedValue(4)
    expect(await bumpShareViews('tok')).toBe(5)
    expect(cacheSet).toHaveBeenCalled()
  })
  it('없던 값 → 1', async () => {
    cacheGet.mockResolvedValue(null)
    expect(await bumpShareViews('tok')).toBe(1)
  })
  it('에러 → 0', async () => {
    cacheGet.mockRejectedValue(new Error('x'))
    expect(await bumpShareViews('tok')).toBe(0)
  })
})
