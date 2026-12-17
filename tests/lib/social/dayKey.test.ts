import { describe, it, expect } from 'vitest'
import {
  SOCIAL_DAY_TIMEZONE,
  recentSocialDayKeys,
  socialDayClock,
  socialDayHourOrdinal,
  socialDayKey,
} from '@/lib/social/dayKey'

// 소셜 하루 = America/New_York 달력일. DST 전환일 경계를 고정한다.
describe('socialDayKey', () => {
  it('uses America/New_York', () => {
    expect(SOCIAL_DAY_TIMEZONE).toBe('America/New_York')
  })

  it('03:30 UTC is still the previous ET date, 12:00 UTC is the same date', () => {
    expect(socialDayKey(new Date('2026-12-09T03:30:00Z'))).toBe('2026-12-08')
    expect(socialDayKey(new Date('2026-12-09T12:00:00Z'))).toBe('2026-12-09')
    expect(socialDayKey(new Date('2026-07-20T03:30:00Z'))).toBe('2026-07-19')
    expect(socialDayKey(new Date('2026-07-20T12:00:00Z'))).toBe('2026-07-20')
  })

  it('handles the DST start (2026-03-08): EST midnight before, EDT midnight after', () => {
    // 3/8 자정(EST, UTC-5) = 05:00Z
    expect(socialDayKey(new Date('2026-03-08T04:59:00Z'))).toBe('2026-03-07')
    expect(socialDayKey(new Date('2026-03-08T05:00:00Z'))).toBe('2026-03-08')
    // 02:00 EST → 03:00 EDT 전환(07:00Z) 전후 모두 같은 날
    expect(socialDayKey(new Date('2026-03-08T06:59:00Z'))).toBe('2026-03-08')
    expect(socialDayKey(new Date('2026-03-08T07:01:00Z'))).toBe('2026-03-08')
    // 3/9 자정(EDT, UTC-4) = 04:00Z
    expect(socialDayKey(new Date('2026-03-09T03:59:00Z'))).toBe('2026-03-08')
    expect(socialDayKey(new Date('2026-03-09T04:00:00Z'))).toBe('2026-03-09')
  })

  it('handles the DST end (2026-11-01): EDT midnight before, EST midnight after', () => {
    expect(socialDayKey(new Date('2026-11-01T03:59:00Z'))).toBe('2026-10-31')
    expect(socialDayKey(new Date('2026-11-01T04:00:00Z'))).toBe('2026-11-01')
    // 02:00 EDT → 01:00 EST(06:00Z) 반복 구간도 같은 날
    expect(socialDayKey(new Date('2026-11-01T05:30:00Z'))).toBe('2026-11-01')
    expect(socialDayKey(new Date('2026-11-01T06:30:00Z'))).toBe('2026-11-01')
    expect(socialDayKey(new Date('2026-11-02T04:59:00Z'))).toBe('2026-11-01')
    expect(socialDayKey(new Date('2026-11-02T05:00:00Z'))).toBe('2026-11-02')
  })

  it('crosses the year boundary in ET, not UTC', () => {
    expect(socialDayKey(new Date('2027-01-01T03:00:00Z'))).toBe('2026-12-31')
    expect(socialDayKey(new Date('2027-01-01T05:00:00Z'))).toBe('2027-01-01')
  })

  it('returns a zero-padded YYYY-MM-DD', () => {
    expect(socialDayKey(new Date('2026-02-03T15:00:00Z'))).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(socialDayKey(new Date('2026-02-03T15:00:00Z'))).toBe('2026-02-03')
  })
})

describe('socialDayClock', () => {
  it('reads the ET wall clock and the UTC offset (EST 5, EDT 4)', () => {
    expect(socialDayClock(new Date('2026-12-18T04:30:00Z'))).toEqual({
      minute: 23 * 60 + 30,
      utcOffsetHours: 5,
    })
    expect(socialDayClock(new Date('2026-07-17T04:30:00Z'))).toEqual({
      minute: 30,
      utcOffsetHours: 4,
    })
    expect(socialDayClock(new Date('2026-12-17T12:05:00Z'))).toEqual({
      minute: 7 * 60 + 5,
      utcOffsetHours: 5,
    })
  })
})

describe('socialDayHourOrdinal', () => {
  it('maps 04 UTC to 0 and wraps', () => {
    expect(socialDayHourOrdinal(4)).toBe(0)
    expect(socialDayHourOrdinal(5)).toBe(1)
    expect(socialDayHourOrdinal(12)).toBe(8)
    expect(socialDayHourOrdinal(23)).toBe(19)
    expect(socialDayHourOrdinal(0)).toBe(20)
    expect(socialDayHourOrdinal(3)).toBe(23)
  })

  it('orders the US publish slots chronologically within one social day', () => {
    const slots = [12, 13, 15, 17, 19, 21, 23, 1, 3].map(socialDayHourOrdinal)
    expect([...slots].sort((a, b) => a - b)).toEqual(slots)
  })

  it('normalizes out-of-range input', () => {
    expect(socialDayHourOrdinal(28)).toBe(0)
    expect(socialDayHourOrdinal(-20)).toBe(0)
  })
})

describe('recentSocialDayKeys', () => {
  it('returns N keys newest first, including today', () => {
    expect(recentSocialDayKeys(4, new Date('2026-03-02T12:00:00Z'))).toEqual([
      '2026-03-02',
      '2026-03-01',
      '2026-02-28',
      '2026-02-27',
    ])
  })

  it('starts from the ET day (03:30 UTC belongs to the previous day)', () => {
    expect(recentSocialDayKeys(2, new Date('2027-01-01T03:30:00Z'))).toEqual([
      '2026-12-31',
      '2026-12-30',
    ])
  })

  it('steps whole calendar days across DST changes', () => {
    expect(recentSocialDayKeys(3, new Date('2026-03-09T12:00:00Z'))).toEqual([
      '2026-03-09',
      '2026-03-08',
      '2026-03-07',
    ])
    expect(recentSocialDayKeys(3, new Date('2026-11-02T12:00:00Z'))).toEqual([
      '2026-11-02',
      '2026-11-01',
      '2026-10-31',
    ])
  })

  it('returns [] for n <= 0', () => {
    expect(recentSocialDayKeys(0)).toEqual([])
    expect(recentSocialDayKeys(-3)).toEqual([])
  })
})
