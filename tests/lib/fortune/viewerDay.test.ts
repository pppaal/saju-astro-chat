/**
 * 띠 운세의 '오늘' = 보는 사람의 달력일(사이트 점검 FX-08).
 *
 * 예전엔 한국 날짜(KST)로만 셌다 — 미국 동부 저녁에 '내일' 운세가 'Today'로 나왔다.
 * 기준 순간: 2026-12-17 03:36 UTC = 뉴욕 12월 16일 밤 10:36 = 서울 12월 17일 낮 12:36.
 */
import { describe, it, expect } from 'vitest'
import {
  addCalendarDays,
  computeAllZodiacDaily,
  computeZodiacDaily,
  computeZodiacDailyForDate,
  getAnimalBySlug,
  zonedDateParts,
  ZODIAC_DAILY_DEFAULT_ZONE,
} from '@/lib/fortune/zodiacDaily'
import { FORTUNE_DEFAULT_ZONE, resolveFortuneZone, zoneCityLabel } from '@/lib/fortune/viewerZone'

const US_EVENING = new Date('2026-12-17T03:36:00Z')
const rat = getAnimalBySlug('rat')!

describe('오늘 = 넘긴 존의 달력일', () => {
  it('뉴욕 저녁은 아직 12월 16일 — 한국 날짜(17일)를 쓰지 않는다', () => {
    expect(zonedDateParts(US_EVENING, 'America/New_York')).toEqual({ y: 2026, m: 12, d: 16 })
    expect(zonedDateParts(US_EVENING, 'Asia/Seoul')).toEqual({ y: 2026, m: 12, d: 17 })
    const ny = computeZodiacDaily(rat, US_EVENING, 'America/New_York')
    expect(ny.date).toBe('2026-12-16')
    expect(ny.dateLabel.en).toBe('December 16, 2026')
  })

  it('로스앤젤레스 저녁도 그 지역의 오늘', () => {
    // 2026-12-17 05:13 UTC = LA 12월 16일 밤 9:13
    const f = computeZodiacDaily(rat, new Date('2026-12-17T05:13:00Z'), 'America/Los_Angeles')
    expect(f.date).toBe('2026-12-16')
  })

  it('존을 넘기지 않으면 예전처럼 한국 날짜(소셜 글 호환)', () => {
    expect(ZODIAC_DAILY_DEFAULT_ZONE).toBe('Asia/Seoul')
    expect(computeZodiacDaily(rat, US_EVENING).date).toBe('2026-12-17')
  })

  it('12띠 전체가 같은 날짜를 쓴다', () => {
    const all = computeAllZodiacDaily(US_EVENING, 'America/New_York')
    expect(new Set(all.map((f) => f.date))).toEqual(new Set(['2026-12-16']))
  })

  it('computeZodiacDaily(now, zone) = computeZodiacDailyForDate(그 존의 날짜)', () => {
    const ymd = zonedDateParts(US_EVENING, 'America/Chicago')
    expect(computeZodiacDaily(rat, US_EVENING, 'America/Chicago')).toEqual(
      computeZodiacDailyForDate(rat, ymd)
    )
  })

  it('달력 산술은 월말 · 연말을 넘긴다', () => {
    expect(addCalendarDays({ y: 2026, m: 12, d: 30 }, 3)).toEqual({ y: 2027, m: 1, d: 2 })
    expect(addCalendarDays({ y: 2028, m: 2, d: 28 }, 1)).toEqual({ y: 2028, m: 2, d: 29 })
  })
})

describe('resolveFortuneZone — 쿠키 → IP 헤더 → 기본', () => {
  it('검사를 통과한 쿠키가 먼저', () => {
    expect(
      resolveFortuneZone({ cookieZone: 'America/Los_Angeles', headerZone: 'America/Chicago' }, 'en')
    ).toEqual({ timeZone: 'America/Los_Angeles', source: 'cookie' })
  })

  it('쿠키가 없거나 이상하면 IP 존', () => {
    expect(
      resolveFortuneZone({ cookieZone: 'Not/AZone', headerZone: 'America/Denver' }, 'en')
    ).toEqual({
      timeZone: 'America/Denver',
      source: 'header',
    })
    expect(
      resolveFortuneZone({ cookieZone: 'UTC', headerZone: 'America/Denver' }, 'en').source
    ).toBe('header')
  })

  it('아무것도 없으면 영어는 뉴욕, 한국어는 서울', () => {
    expect(resolveFortuneZone({}, 'en')).toEqual({
      timeZone: FORTUNE_DEFAULT_ZONE.en,
      source: 'default',
    })
    expect(FORTUNE_DEFAULT_ZONE.en).toBe('America/New_York')
    expect(resolveFortuneZone({ headerZone: '<script>' }, 'ko').timeZone).toBe('Asia/Seoul')
  })

  it('옛 이름(링크)은 정식 이름으로', () => {
    expect(resolveFortuneZone({ cookieZone: 'US/Pacific' }, 'en').timeZone).toBe(
      'America/Los_Angeles'
    )
  })

  it('화면용 도시 이름', () => {
    expect(zoneCityLabel('America/New_York')).toBe('New York')
    expect(zoneCityLabel('America/Argentina/Buenos_Aires')).toBe('Buenos Aires')
  })
})
