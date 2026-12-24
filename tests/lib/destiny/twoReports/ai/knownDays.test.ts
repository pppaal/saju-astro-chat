import { describe, expect, it } from 'vitest'
import { HOLIDAY_WORDS } from '@/lib/calendar-engine/plain/plainCalendar'
import { koreanFixedHolidays, usFederalHolidays } from '@/lib/calendar-engine/plain/publicHolidays'
import { isKnownDay } from '@/lib/destiny/twoReports/ai/knownDays'

describe('days a reader knows without a chart', () => {
  it('every holiday our calendar knows, called by its name', () => {
    for (const { iso, key } of usFederalHolidays(2027))
      expect([key, isKnownDay(iso, `On ${HOLIDAY_WORDS[key].full.en}, rest.`, 'en')]).toEqual([
        key,
        true,
      ])
    for (const { iso, key } of koreanFixedHolidays(2027))
      expect([key, isKnownDay(iso, `${HOLIDAY_WORDS[key].full.ko}에는 쉬세요.`, 'ko')]).toEqual([
        key,
        true,
      ])
  })

  it('without its name such a day is a day like any other', () => {
    expect(isKnownDay('2027-05-31', 'Ask for more on May 31.', 'en')).toBe(false)
    expect(isKnownDay('2027-09-15', '9월 15일에 말하세요.', 'ko')).toBe(false)
    expect(isKnownDay('2027-05-30', 'On Memorial Day, May 30, rest.', 'en')).toBe(false)
    expect(isKnownDay('2027-05-30', 'On Memorial Day weekend, May 30, rest.', 'en')).toBe(true)
  })

  it('the first and the last day of the year need no name', () => {
    for (const date of ['2027-01-01', '2027-12-31'])
      for (const lang of ['en', 'ko'] as const) expect(isKnownDay(date, '', lang)).toBe(true)
  })
})
