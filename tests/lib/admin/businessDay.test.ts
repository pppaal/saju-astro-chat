/**
 * 어드민 영업일(한국시간) 경계 — 서버가 UTC 여도 "오늘"은 KST 자정부터.
 */
import { describe, it, expect } from 'vitest'
import { kstStartOfDay, kstDayKey, kstWindowStart, kstDayKeys } from '@/lib/admin/businessDay'

describe('businessDay (KST)', () => {
  // 2026-12-09 20:47 KST = 11:47 UTC
  const now = new Date('2026-12-09T11:47:00Z')

  it('starts today at KST midnight, not UTC midnight', () => {
    expect(kstStartOfDay(now).toISOString()).toBe('2026-12-08T15:00:00.000Z')
  })

  it('keeps a 00:40 KST purchase inside today (TU118 case)', () => {
    const purchase = new Date('2026-12-08T15:40:00Z') // 00:40 KST 12-09
    expect(purchase >= kstStartOfDay(now)).toBe(true)
    expect(kstDayKey(purchase)).toBe('2026-12-09')
  })

  it('rolls over at 15:00 UTC', () => {
    expect(kstStartOfDay(new Date('2026-12-09T14:59:59Z')).toISOString()).toBe(
      '2026-12-08T15:00:00.000Z'
    )
    expect(kstStartOfDay(new Date('2026-12-09T15:00:00Z')).toISOString()).toBe(
      '2026-12-09T15:00:00.000Z'
    )
  })

  it('windows are N whole KST days including today, aligned with the day keys', () => {
    const since = kstWindowStart(7, now)
    expect(since.toISOString()).toBe('2026-12-02T15:00:00.000Z')
    const keys = kstDayKeys(7, now)
    expect(keys).toEqual([
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
    ])
    // 윈도 안 첫 순간·마지막 순간 모두 버킷이 있다 → 차트 합계 = 윈도 합계
    expect(keys).toContain(kstDayKey(since))
    expect(keys).toContain(kstDayKey(now))
    // 12-02 22:30 UTC (= 12-03 07:30 KST) 구매는 윈도·버킷 둘 다 포함
    const edge = new Date('2026-12-02T22:30:00Z')
    expect(edge >= since).toBe(true)
    expect(keys).toContain(kstDayKey(edge))
  })

  it('a 1-day window is today only', () => {
    expect(kstWindowStart(1, now).getTime()).toBe(kstStartOfDay(now).getTime())
    expect(kstDayKeys(1, now)).toEqual(['2026-12-09'])
  })
})
