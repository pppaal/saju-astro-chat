/**
 * 미국 공휴일 (holidays.ts) — 시리즈의 조심할 날 제외 + 초안 브리프 날짜 메모. 순수·결정론.
 */
import { describe, it, expect } from 'vitest'
import {
  LUNAR_NEW_YEAR_US,
  easterDate,
  holidayBriefLineEn,
  holidayJudgeLineEn,
  holidayNameEn,
  koreanSeollal,
  usHolidayName,
} from '@/lib/social/holidays'

describe('usHolidayName', () => {
  it.each([
    ['2026-12-24', 'Christmas Eve'],
    ['2026-12-25', 'Christmas Day'],
    ['2026-12-31', "New Year's Eve"],
    ['2027-01-01', "New Year's Day"],
    ['2027-02-14', "Valentine's Day"],
    ['2027-07-04', 'Independence Day'],
    ['2027-10-31', 'Halloween'],
    ['2026-11-26', 'Thanksgiving'], // 11월 넷째 목요일
    ['2027-11-25', 'Thanksgiving'],
    ['2027-05-09', "Mother's Day"], // 5월 둘째 일요일
    ['2027-06-20', "Father's Day"], // 6월 셋째 일요일
    ['2027-02-06', 'Lunar New Year'], // 미국·중국 달력 (한국 설날은 2/7)
    // 2026-12 검증 리뷰: 움직이는 공휴일 + 부활절.
    ['2027-01-18', 'Martin Luther King Jr. Day'], // 1월 셋째 월요일
    ['2027-02-15', "Presidents' Day"], // 2월 셋째 월요일
    ['2027-03-28', 'Easter'],
    ['2027-05-31', 'Memorial Day'], // 5월 마지막 월요일
    ['2027-09-06', 'Labor Day'], // 9월 첫째 월요일
    ['2028-05-29', 'Memorial Day'],
  ])('%s → %s', (date, name) => {
    expect(usHolidayName(date)).toBe(name)
  })

  it('ordinary days, Korean Seollal (Feb 7) and junk are null', () => {
    for (const d of ['2026-12-16', '2027-02-07', '2026-11-19', '2027-05-02', 'nope', '2027-2-6']) {
      expect(usHolidayName(d), d).toBeNull()
    }
    expect(LUNAR_NEW_YEAR_US[2027]).toBe('2027-02-06')
  })

  it('easterDate: Gregorian computus', () => {
    expect(easterDate(2024)).toBe('2024-03-31')
    expect(easterDate(2025)).toBe('2025-04-20')
    expect(easterDate(2026)).toBe('2026-04-05')
    expect(easterDate(2027)).toBe('2027-03-28')
    expect(easterDate(2028)).toBe('2028-04-16')
  })

  it('holidayNameEn adds Korean Seollal (engine lunar 1/1) on top of the US table', () => {
    expect(koreanSeollal(2027)).toBe('2027-02-07')
    expect(holidayNameEn('2027-02-07')).toBe('Seollal (Korean Lunar New Year)')
    expect(holidayNameEn('2027-02-06')).toBe('Lunar New Year')
    expect(holidayNameEn('2026-12-25')).toBe('Christmas Day')
    for (const d of ['2026-12-16', '2027-02-08', '2027-02-05', 'nope']) {
      expect(holidayNameEn(d), d).toBeNull()
    }
    expect(holidayBriefLineEn('2027-02-07')).toContain(
      'today is Seollal (Korean Lunar New Year) in Korea.'
    )
    expect(holidayJudgeLineEn('2027-02-07')).toContain(
      '2027-02-07, Seollal (Korean Lunar New Year) in Korea.'
    )
  })

  it('holidayBriefLineEn: one line on holidays (never a bad day), null otherwise', () => {
    expect(holidayBriefLineEn('2027-02-14')).toBe(
      "Date note: today is Valentine's Day in the US. Keep the post kind to the day: never call it a bad, careful or unlucky day, and never suggest a breakup, a closure or a risk on it."
    )
    expect(holidayBriefLineEn('2026-12-16')).toBeNull()
  })
})
