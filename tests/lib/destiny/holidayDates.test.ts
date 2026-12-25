/**
 * The days people call by name. The expected dates are the published ones, not worked out here.
 *
 * @vitest-environment node
 */
import { describe, expect, it } from 'vitest'
import { namedHolidays } from '@/lib/destiny/holidayDates'

const YEARS = [2026, 2027, 2028]
const daysOf = (text: string) => YEARS.map((y) => namedHolidays(text)[0]?.day(y))

describe('days people call by name', () => {
  it.each([
    ['설날에 만나자', '2026-02-17', '2027-02-07', '2028-01-27'],
    ['추석 연휴', '2026-09-25', '2027-09-15', '2028-10-03'],
    ['부처님 오신 날', '2026-05-24', '2027-05-13', '2028-05-02'],
    ['easter sunday', '2026-04-05', '2027-03-28', '2028-04-16'],
    ['good friday?', '2026-04-03', '2027-03-26', '2028-04-14'],
    ['mlk weekend', '2026-01-19', '2027-01-18', '2028-01-17'],
    ["presidents' day trip", '2026-02-16', '2027-02-15', '2028-02-21'],
    ["mother's day", '2026-05-10', '2027-05-09', '2028-05-14'],
    ['memorial day weekend', '2026-05-25', '2027-05-31', '2028-05-29'],
    ['fathers day', '2026-06-21', '2027-06-20', '2028-06-18'],
    ['labor day', '2026-09-07', '2027-09-06', '2028-09-04'],
    ['thanksgiving dinner', '2026-11-26', '2027-11-25', '2028-11-23'],
    ['black friday', '2026-11-27', '2027-11-26', '2028-11-24'],
  ])('%s', (text, ...dates) => {
    expect(daysOf(text)).toEqual(dates)
  })

  it('the longer name wins, and a name inside another word is none', () => {
    const names = (text: string) => namedHolidays(text).map((h) => h.name.en)
    expect(names('christmas eve or christmas?')).toEqual(['Christmas Eve', 'Christmas'])
    expect(names('크리스마스 이브에 만날까')).toEqual(['Christmas Eve'])
    expect(names('설 전에 이사할까')).toEqual(['Seollal (Korean Lunar New Year)'])
    expect(names('소설에 나오는 전설 같은 사람, 설명해줘')).toEqual([])
    expect(names('my friend Valentine and Easterbrook')).toEqual([])
  })
})
