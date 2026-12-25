import { describe, expect, it } from 'vitest'
import { NextRequest } from 'next/server'
import { aroundToday } from '@/lib/tarot/table/days'
import { holidaysAround } from '@/lib/tarot/table/holidays'
import { visitorToday } from '@/lib/tarot/table/server'

describe('today, and the holidays around it', () => {
  it('come with the weekday and the year', () => {
    expect(aroundToday('2026-12-26', 'en')).toEqual({
      today: 'Saturday, December 26, 2026',
      holidays: [
        'Christmas Eve (this past Thursday)',
        'Christmas Day (yesterday)',
        "New Year's Eve (this coming Thursday)",
        "New Year's Day (this coming Friday)",
      ],
    })
    expect(aroundToday('2028-02-29', 'ko')?.today).toBe('2028년 2월 29일 화요일')
  })

  it.each(['', 'today', '2026-13-40', '2026-12-26T00:00'])('are left out for %j', (date) => {
    expect(aroundToday(date, 'en')).toBeNull()
  })
})

describe('the holidays around today', () => {
  it('are the American ones in English and the Korean ones in Korean', () => {
    expect(holidaysAround('2026-12-26', 'ko')).toEqual([
      '크리스마스이브 (지난 목요일)',
      '크리스마스 (어제)',
      '한 해의 마지막 날 (오는 목요일)',
      '새해 첫날 (오는 금요일)',
    ])
    expect(holidaysAround('2026-11-26', 'en')).toEqual(['Thanksgiving (today)'])
    expect(holidaysAround('2026-11-26', 'ko')).toEqual([])
  })

  it('know the Korean days that follow the moon', () => {
    expect(holidaysAround('2027-02-06', 'ko')).toEqual(['설날 (내일)'])
    expect(holidaysAround('2027-09-16', 'ko')).toEqual(['추석 (어제)'])
  })

  // 이레 뒤면 요일 하나가 두 날이 된다.
  it('reach six days each way and no further', () => {
    expect(holidaysAround('2027-06-28', 'en')).toEqual(['Independence Day (this coming Sunday)'])
    expect(holidaysAround('2027-06-27', 'en')).toEqual([])
    expect(holidaysAround('2027-07-11', 'en')).toEqual([])
  })

  it.each(['', 'today', '2026-13-40'])('are none for %j', (date) => {
    expect(holidaysAround(date, 'en')).toEqual([])
  })
})

describe('today, where the visitor is', () => {
  // 로스앤젤레스는 아직 26일, 서울은 벌써 27일
  const now = new Date('2026-12-27T03:30:00Z')
  const ask = (headers: Record<string, string>) =>
    new NextRequest('https://example.com/api/tarot/interpret-stream', { headers })

  it('comes from the zone of their browser, then the cookie, then the address', () => {
    expect(visitorToday(ask({ 'x-dp-tz': 'America/Los_Angeles' }), 'en', now)).toBe('2026-12-26')
    const withCookie = ask({ 'x-vercel-ip-timezone': 'America/Los_Angeles' })
    withCookie.cookies.set('dp_tz', 'Asia/Seoul')
    expect(visitorToday(withCookie, 'en', now)).toBe('2026-12-27')
    expect(visitorToday(ask({ 'x-vercel-ip-timezone': 'Asia/Seoul' }), 'en', now)).toBe(
      '2026-12-27'
    )
  })

  it('is a real day when nobody says where they are', () => {
    expect(visitorToday(ask({}), 'en', now)).toMatch(/^2026-12-2[67]$/)
    expect(visitorToday(ask({}), 'ko', now)).toBe('2026-12-27')
  })
})
