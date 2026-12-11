/**
 * 쉬운 달력 서버 glue — 캐시 키 · 배포 태그 · 예시 화면 기억 · 페이지 로더 가드.
 * (진짜 엔진 경로는 plainMonthServer.real.node.test.ts.)
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/i18n/server', () => ({ detectServerLocale: vi.fn(async () => 'en') }))

const derived = vi.fn()
const monthCells = vi.fn()
const natalBuild = vi.fn()
vi.mock('@/lib/calendar-engine/persistence', () => ({
  getOrBuildDerivedRow: (...a: unknown[]) => derived(...a),
  getOrBuildMonthCells: (...a: unknown[]) => monthCells(...a),
  getOrBuildNatalContext: (...a: unknown[]) => natalBuild(...a),
}))

const resolveBirthGuard = vi.fn()
vi.mock('@/app/calendar/loadTierData', async (orig) => ({
  ...(await orig<typeof import('@/app/calendar/loadTierData')>()),
  resolveBirthGuard: (...a: unknown[]) => resolveBirthGuard(...a),
}))

import {
  plainCacheTag,
  plainRowKey,
  PLAIN_MONTH_ROW_VERSION,
  loadPlainMonth,
  loadPlainCalendar,
  memoizedSampleMonth,
  __resetSampleMemoForTests,
  validPlainYm,
} from '@/app/calendar/plainMonthServer'
import type { PlainMonth } from '@/lib/calendar-engine/plain/plainTypes'

const BIRTH = {
  birthDate: '1990-07-04',
  birthTime: '09:15',
  gender: 'female' as const,
  latitude: 40.7128,
  longitude: -74.006,
  timeZone: 'America/New_York',
}
const fakeMonth = (ym: string) => ({ ym, days: [] }) as unknown as PlainMonth

beforeEach(() => {
  vi.clearAllMocks()
  __resetSampleMemoForTests()
})

describe('deploy tag and row key', () => {
  it('takes the deploy commit, and no tag means no plain row caching', () => {
    expect(plainCacheTag({ VERCEL_GIT_COMMIT_SHA: 'ABCDEF1234567890abcdef' })).toBe('abcdef123456')
    expect(plainCacheTag({})).toBeNull()
    expect(plainCacheTag({ VERCEL_GIT_COMMIT_SHA: '  ' })).toBeNull()
    expect(plainCacheTag({ VERCEL_GIT_COMMIT_SHA: 'not a sha!' })).toBeNull()
  })

  it('keys rows by month, locale, row version and deploy — unlike month-cell or day keys', () => {
    const key = plainRowKey('2026-12', 'en', 'abc1234')
    expect(key).toBe(`plain:2026-12:en:${PLAIN_MONTH_ROW_VERSION}:abc1234`)
    expect(key).not.toMatch(/^\d{4}[-:]/)
    expect(key.startsWith('day:')).toBe(false)
    expect(plainRowKey('2026-12', 'ko', 'abc1234')).not.toBe(key)
  })

  it('bounds months to 12 either side of today', () => {
    expect(validPlainYm('2027-12', '2026-12-11')).toBe(true)
    expect(validPlainYm('2028-01', '2026-12-11')).toBe(false)
    expect(validPlainYm('2025-12', '2026-12-11')).toBe(true)
    expect(validPlainYm('2025-11', '2026-12-11')).toBe(false)
  })
})

describe('loadPlainMonth', () => {
  it('with a tag, goes through the small cached row and passes the deferred writer on', async () => {
    derived.mockResolvedValue(fakeMonth('2026-12'))
    const natal = vi.fn()
    const deferWrite = vi.fn()
    const m = await loadPlainMonth({
      birth: BIRTH,
      natal,
      ym: '2026-12',
      locale: 'en',
      timeUnknown: false,
      cacheTag: 'abc1234',
      deferWrite,
    })
    expect(m.ym).toBe('2026-12')
    expect(derived).toHaveBeenCalledTimes(1)
    const [birth, key, , io] = derived.mock.calls[0] as [unknown, string, unknown, any]
    expect(birth).toBe(BIRTH)
    expect(key).toBe(plainRowKey('2026-12', 'en', 'abc1234'))
    expect(io.deferWrite).toBe(deferWrite)
    // 행이 있으면 본명도 월 셀도 읽지 않는다.
    expect(natal).not.toHaveBeenCalled()
    expect(monthCells).not.toHaveBeenCalled()
  })

  it('without a tag, never touches the plain row', async () => {
    monthCells.mockRejectedValue(new Error('stop here'))
    const natal = vi.fn(async () => ({}))
    await expect(
      loadPlainMonth({
        birth: BIRTH,
        natal: natal as never,
        ym: '2026-12',
        locale: 'en',
        timeUnknown: false,
        cacheTag: null,
      })
    ).rejects.toThrow('stop here')
    expect(derived).not.toHaveBeenCalled()
    // 본명 로더는 월 셀 읽기와 함께 시작한다(Promise 로 넘긴다).
    expect(natal).toHaveBeenCalledTimes(1)
    expect(monthCells.mock.calls[0][1]).toBeInstanceOf(Promise)
  })
})

describe('memoizedSampleMonth (preview)', () => {
  it('builds each (month, locale) once per process and shares one in-flight build', async () => {
    const build = vi.fn(async () => fakeMonth('2026-12'))
    const [a, b] = await Promise.all([
      memoizedSampleMonth('2026-12|en', build),
      memoizedSampleMonth('2026-12|en', build),
    ])
    expect(a).toBe(b)
    await memoizedSampleMonth('2026-12|en', build)
    expect(build).toHaveBeenCalledTimes(1)
  })

  it('forgets a failed build so the next visit retries', async () => {
    const bad = vi.fn(async () => {
      throw new Error('ephemeris down')
    })
    await expect(memoizedSampleMonth('2027-01|en', bad)).rejects.toThrow('ephemeris down')
    const good = vi.fn(async () => fakeMonth('2027-01'))
    await expect(memoizedSampleMonth('2027-01|en', good)).resolves.toMatchObject({ ym: '2027-01' })
  })

  it('keeps only a few months', async () => {
    const build = vi.fn(async () => fakeMonth('x'))
    for (let i = 1; i <= 8; i++) await memoizedSampleMonth(`2026-${i}|en`, build)
    await memoizedSampleMonth('2026-1|en', build)
    expect(build).toHaveBeenCalledTimes(9)
  })
})

describe('loadPlainCalendar (page loader)', () => {
  it('passes guard outcomes through without any engine work', async () => {
    for (const kind of ['guest', 'no-birth', 'rate-limited'] as const) {
      resolveBirthGuard.mockResolvedValueOnce({ kind })
      const r = await loadPlainCalendar(null)
      expect(r).toEqual({ kind, lang: 'en' })
    }
    expect(derived).not.toHaveBeenCalled()
    expect(monthCells).not.toHaveBeenCalled()
  })

  it("builds today's month in the birthplace zone and the drawn person's counselor birth", async () => {
    const prev = process.env.VERCEL_GIT_COMMIT_SHA
    process.env.VERCEL_GIT_COMMIT_SHA = 'abc1234'
    try {
      resolveBirthGuard.mockResolvedValue({
        kind: 'ok',
        birth: BIRTH,
        timeUnknown: false,
        place: 'New York',
        city: 'New York',
        name: 'Sam',
      })
      derived.mockImplementation(async (_b: unknown, key: string) => fakeMonth(key.split(':')[1]))
      // 뉴욕 12월 31일 23:30 = UTC 1월 1일 04:30 — 출생지 존의 오늘은 12월 31일.
      const now = new Date('2027-01-01T04:30:00Z')
      const deferWrite = vi.fn()
      const r = await loadPlainCalendar(null, now, { deferWrite })
      expect(r.kind).toBe('ok')
      if (r.kind !== 'ok') return
      expect(r.model.todayIso).toBe('2026-12-31')
      expect(r.model.months.map((m) => m.ym)).toEqual(['2026-12'])
      expect(r.model.minYm).toBe('2025-12')
      expect(r.model.maxYm).toBe('2027-12')
      expect(r.model.who).toContain('New York')
      expect(r.counselorBirth).toMatchObject({ birthDate: '1990-07-04', name: 'Sam' })
      expect((derived.mock.calls[0][3] as any).deferWrite).toBe(deferWrite)
    } finally {
      if (prev === undefined) delete process.env.VERCEL_GIT_COMMIT_SHA
      else process.env.VERCEL_GIT_COMMIT_SHA = prev
    }
  })
})
