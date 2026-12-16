/**
 * 미국 공휴일 (holidays.ts) — 시리즈의 조심할 날 제외 + 초안 브리프 날짜 메모. 순수·결정론.
 */
import { describe, it, expect } from 'vitest'
import { LUNAR_NEW_YEAR_US, holidayBriefLineEn, usHolidayName } from '@/lib/social/holidays'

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
  ])('%s → %s', (date, name) => {
    expect(usHolidayName(date)).toBe(name)
  })

  it('ordinary days, Korean Seollal (Feb 7) and junk are null', () => {
    for (const d of ['2026-12-16', '2027-02-07', '2026-11-19', '2027-05-02', 'nope', '2027-2-6']) {
      expect(usHolidayName(d), d).toBeNull()
    }
    expect(LUNAR_NEW_YEAR_US[2027]).toBe('2027-02-06')
  })

  it('holidayBriefLineEn: one line on holidays (never a bad day), null otherwise', () => {
    expect(holidayBriefLineEn('2027-02-14')).toBe(
      "Date note: today is Valentine's Day in the US. Keep the post kind to the day: never call it a bad, careful or unlucky day, and never suggest a breakup, a closure or a risk on it."
    )
    expect(holidayBriefLineEn('2026-12-16')).toBeNull()
  })
})
