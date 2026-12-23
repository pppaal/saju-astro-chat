/**
 * From a birth to its 時辰, day and lunar date, and what the chart says about edge days
 * (docs/doctrine/ziwei.md §1). All births are synthetic.
 */
import { createRequire } from 'node:module'
import { describe, expect, it } from 'vitest'
import { InvalidLunarDateError } from '@/lib/saju/lunarDate'
import { calculateSajuData } from '@/lib/saju/saju'
import {
  calculateZiweiChart,
  ZiweiInputError,
  ziweiLayersNow,
  type ZiweiBirthInput,
} from '@/lib/ziwei'
import { lunarDateOf, shiftDate } from '@/lib/ziwei/calendar'
import { CHINESE_MONTHS_THAT_DIFFER } from '@/lib/ziwei/data/chineseCalendar'
import { equationOfTimeMinutes } from '@/lib/ziwei/equationOfTime'
import { chartOf, EXAMPLE, seeded } from './support'

/** The parts of lunar-javascript (a dev dependency without types) that serve as the reference. */
interface ReferenceLunar {
  getYear(): number
  /** Negative for a leap month. */
  getMonth(): number
  getDay(): number
  getDayInGanZhi(): string
}
const { Solar, LunarMonth } = createRequire(import.meta.url)('lunar-javascript') as {
  Solar: { fromYmd(y: number, m: number, d: number): { getLunar(): ReferenceLunar } }
  LunarMonth: { fromYm(y: number, m: number): { getDayCount(): number } }
}
const referenceLunar = (date: string): ReferenceLunar => {
  const [y, m, d] = date.split('-').map(Number)
  return Solar.fromYmd(y, m, d).getLunar()
}

const NOW = new Date('2026-12-23T03:00:00Z')
const noticeIds = (chart: { notices: readonly { id: string }[] }) => chart.notices.map((n) => n.id)
const reasonOf = (input: Partial<ZiweiBirthInput>): string => {
  try {
    calculateZiweiChart({ ...EXAMPLE, ...input })
  } catch (error) {
    return error instanceof ZiweiInputError ? error.reason : String(error)
  }
  return 'accepted'
}

describe('one birth has one hour and one day in saju and Zi Wei', () => {
  it('hour branch and day match calculateSajuData on 240 synthetic births', () => {
    const next = seeded(7)
    const places: [string, number][] = [
      ['Asia/Seoul', 126.978],
      ['Asia/Seoul', 129.075],
      ['America/New_York', -74.006],
      ['Europe/London', -0.1276],
      ['Asia/Urumqi', 87.6168],
      ['Australia/Sydney', 151.2093],
    ]
    for (let i = 0; i < 240; i++) {
      const day = Date.UTC(1905, 0, 1) + next(50_000) * 86_400_000
      const birthDate = new Date(day).toISOString().slice(0, 10)
      const minute = i % 3 === 0 ? 1380 + next(60) : next(1440)
      const pad = (n: number) => String(n).padStart(2, '0')
      const birthTime = `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`
      const [timezone, longitude] = places[i % places.length]
      const chart = chartOf({ birthDate, birthTime, timezone, longitude })
      const saju = calculateSajuData(
        birthDate,
        birthTime,
        'male',
        'solar',
        timezone,
        false,
        longitude,
        NOW
      )
      const at = `${birthDate} ${birthTime} ${timezone}`
      expect(chart.birth.hour.hanja, at).toBe(saju.timePillar.earthlyBranch.name)
      const reference = referenceLunar(chart.birth.chartDate)
      expect(reference.getDayInGanZhi(), at).toBe(
        saju.dayPillar.heavenlyStem.name + saju.dayPillar.earthlyBranch.name
      )
    }
  })
})

describe('the day changes at 23:00 mean solar time', () => {
  it('Seoul: 23:31 is the old lunar day, 23:32 the next, both 子-side hours named right', () => {
    const before = chartOf({ birthTime: '23:31' })
    const after = chartOf({ birthTime: '23:32' })
    expect(before.birth).toMatchObject({ chartDate: '1990-06-15', solarTime: '22:59' })
    expect(before.birth.hour.hanja).toBe('亥')
    expect(before.birth.lunar.day).toBe(23)
    expect(after.birth).toMatchObject({ chartDate: '1990-06-16', solarTime: '23:00' })
    expect(after.birth.hour.hanja).toBe('子')
    expect(after.birth.lunar.day).toBe(24)
    expect(noticeIds(before)).not.toContain('chart-day-moved')
    expect(after.notices.find((n) => n.id === 'chart-day-moved')?.facts).toEqual({
      civilDate: '1990-06-15',
      chartDate: '1990-06-16',
    })
  })

  it('options: midnight keeps the old day, the clock basis turns at 23:00 on the clock', () => {
    const midnight = chartOf({ birthTime: '23:40' }, { dayBoundary: 'midnight' })
    expect(midnight.birth.hour.hanja).toBe('子')
    expect(midnight.birth.chartDate).toBe('1990-06-15')
    // 00:20 on the clock is 23:48 the evening before by the sun: that solar day is still the 15th.
    const early = chartOf(
      { birthDate: '1990-06-16', birthTime: '00:20' },
      { dayBoundary: 'midnight' }
    )
    expect(early.birth.chartDate).toBe('1990-06-15')
    expect(chartOf({ birthTime: '23:00' }, { timeBasis: 'clock' }).birth.chartDate).toBe(
      '1990-06-16'
    )
    expect(chartOf({ birthTime: '22:59' }, { timeBasis: 'clock' }).birth.chartDate).toBe(
      '1990-06-15'
    )
  })
})

describe('true solar time is reported, not applied', () => {
  it('equation of time has the known extremes and zeros', () => {
    const at = (iso: string) => equationOfTimeMinutes(new Date(`${iso}T12:00:00Z`))
    expect(at('2020-02-11')).toBeCloseTo(-14.2, 0)
    expect(at('2020-05-14')).toBeCloseTo(3.7, 0)
    expect(at('2020-07-26')).toBeCloseTo(-6.5, 0)
    expect(at('2020-11-03')).toBeCloseTo(16.4, 0)
    expect(Math.abs(at('2020-04-15'))).toBeLessThan(0.3)
    expect(Math.abs(at('2020-12-25'))).toBeLessThan(0.5)
  })

  it('a birth just before an hour boundary in November is flagged and keeps its chart', () => {
    // 11:25 KST is 10:53 mean solar (巳) and 11:09 true solar (午).
    const input = { birthDate: '1991-11-05', birthTime: '11:25' }
    const chart = chartOf(input)
    expect(chart.birth.hour.hanja).toBe('巳')
    expect(chart.notices.find((n) => n.id === 'true-solar-time-differs')?.facts).toMatchObject({
      hour: 'branch_wu',
      chartDate: '1991-11-05',
    })
    const trueSolar = chartOf(input, { timeBasis: 'true-solar' })
    expect(trueSolar.birth.hour.hanja).toBe('午')
    expect(noticeIds(trueSolar)).not.toContain('true-solar-time-differs')
    expect(noticeIds(chartOf())).not.toContain('true-solar-time-differs')
  })
})

describe('a notice says what the chosen options really did', () => {
  const noticeOf = (chart: { notices: readonly { id: string; en: string; ko: string }[] }) =>
    chart.notices.find((n) => n.id.startsWith('chart-day-moved'))

  it('the day moved: 23:00 by the sun, midnight by the sun, or 23:00 on the clock', () => {
    const sun = noticeOf(chartOf({ birthTime: '23:40' }))
    expect(sun?.id).toBe('chart-day-moved')
    expect(sun?.en).toMatch(/23:00 by the sun/)
    // 00:31 in Seoul is 23:59 by the sun: the midnight rule gives the evening before.
    const early = { birthDate: '1990-05-15', birthTime: '00:31' }
    const midnight = noticeOf(chartOf(early, { dayBoundary: 'midnight' }))
    expect(midnight).toMatchObject({
      id: 'chart-day-moved-midnight',
      facts: { civilDate: '1990-05-15', chartDate: '1990-05-14' },
    })
    expect(midnight?.en).toMatch(/midnight/)
    expect(`${midnight?.en}${midnight?.ko}`).not.toContain('23')
    const clock = noticeOf(chartOf({ birthTime: '23:10' }, { timeBasis: 'clock' }))
    expect(clock?.id).toBe('chart-day-moved-clock')
    expect(clock?.en).not.toMatch(/by the sun/)
  })

  it('option ipchun uses the saju year, so it does not claim that the years differ', () => {
    const born = { birthDate: '2024-02-06' }
    const chart = chartOf(born, { yearBoundary: 'ipchun' })
    expect(chart.birth.yearPillar.hanja).toBe('甲辰')
    expect(noticeIds(chart)).not.toContain('saju-year-differs')
    expect(noticeIds(chartOf(born))).toContain('saju-year-differs')
  })
})

describe('a birthplace that cannot be used is replaced as in saju, and the result says so', () => {
  const replaced = (chart: { notices: readonly { id: string }[] }) =>
    chart.notices.filter((n) => /-replaced$/.test(n.id))

  it('time zone: the Seoul chart, with a notice', () => {
    const seoul = chartOf()
    expect(replaced(seoul)).toEqual([])
    for (const timezone of ['Asia/Soul', '']) {
      const chart = chartOf({ timezone })
      expect(replaced(chart)).toMatchObject([
        { id: 'time-zone-replaced', facts: { given: timezone, used: 'Asia/Seoul' } },
      ])
      expect({ ...chart, notices: [] }).toEqual({ ...seoul, notices: [] })
    }
  })

  it('longitude: too far from the zone, or not a number', () => {
    const seoul = chartOf()
    // Latitude typed as longitude, a western sign, not a number.
    for (const longitude of [37.57, -126.978, NaN]) {
      const chart = chartOf({ longitude })
      expect(replaced(chart), String(longitude)).toMatchObject([
        { id: 'longitude-replaced', facts: { given: String(longitude), used: 126.978 } },
      ])
      expect({ ...chart, notices: [] }).toEqual({ ...seoul, notices: [] })
      expect(replaced(chartOf({ longitude }, { timeBasis: 'clock' }))).toEqual([])
    }
  })

  it('a missing longitude and a real one far from the meridian are not flagged', () => {
    for (const longitude of [undefined, null]) expect(replaced(chartOf({ longitude }))).toEqual([])
    for (const [timezone, longitude, birthDate] of [
      ['Asia/Shanghai', 75.99, '1990-06-15'],
      ['Europe/Madrid', -8.65, '1990-06-15'],
      ['America/Argentina/Buenos_Aires', -58.38, '1913-07-03'],
      ['Asia/Seoul', 126.978, '1908-01-10'],
      ['Pacific/Auckland', 174.76, '1941-06-15'],
    ] as const) {
      expect(replaced(chartOf({ timezone, longitude, birthDate })), timezone).toEqual([])
    }
  })

  it('also without a birth time, and for the reader of today', () => {
    const unknown = calculateZiweiChart({ ...EXAMPLE, birthTime: null, timezone: 'Asia/Soul' })
    if (unknown.status !== 'needs-birth-hour') throw new Error('a chart was cast without a time')
    expect(unknown.notices.map((n) => n.id)).toEqual(['time-zone-replaced'])
    const now = (timezone: string) => ziweiLayersNow(chartOf(), { timezone }, NOW).notices
    expect(now('Nowhere/Here').map((n) => n.id)).toEqual(['time-zone-replaced'])
    expect(now('Asia/Tokyo')).toEqual([])
  })
})

describe('clock changes', () => {
  it('a skipped clock time is read on the old clock and flagged (Seoul 1987-05-10 02:30)', () => {
    const chart = chartOf({ birthDate: '1987-05-10', birthTime: '02:30' })
    expect(chart.birth.instant).toBe('1987-05-09T17:30:00.000Z')
    expect(noticeIds(chart)).toContain('clock-time-skipped')
  })

  it('a repeated clock time uses the first one and says so (New York 2021-11-07 01:30)', () => {
    const chart = chartOf({
      birthDate: '2021-11-07',
      birthTime: '01:30',
      timezone: 'America/New_York',
      longitude: -74.006,
    })
    expect(chart.birth.instant).toBe('2021-11-07T05:30:00.000Z')
    expect(noticeIds(chart)).toContain('clock-time-repeated')
  })

  it('summer time in Korea moves the solar hour by one hour (1988)', () => {
    // 10:30 KDT is 09:30 KST, 08:58 mean solar: 辰, not 巳.
    expect(chartOf({ birthDate: '1988-06-15' }).birth.hour.hanja).toBe('辰')
  })
})

describe('leap months', () => {
  it.each([
    // lunar 2023 leap 2nd month: 2023-03-22 to 2023-04-19
    ['2023-03-22', 2, 1, 2],
    ['2023-04-05', 2, 15, 2],
    ['2023-04-06', 2, 16, 3],
    ['2023-04-19', 2, 29, 3],
    // lunar 2033 leap 11th month: 2033-12-22 to 2034-01-19, split into months 11 and 12
    ['2033-12-22', 11, 1, 11],
    ['2034-01-06', 11, 16, 12],
  ])('%s is leap month %i day %i and counts as month %i', (birthDate, month, day, counted) => {
    const chart = chartOf({ birthDate })
    expect(chart.birth.lunar).toMatchObject({ month, day, leap: true })
    expect(chart.birth.month).toBe(counted)
    expect(chart.notices.find((n) => n.id === 'leap-month-birth')?.facts).toEqual({
      leapMonth: month,
      countedAs: counted,
    })
  })

  it('options: the whole leap month moves on, or stays', () => {
    const early = { birthDate: '2023-03-22' }
    const late = { birthDate: '2023-04-19' }
    expect(chartOf(early, { leapMonth: 'next' }).birth.month).toBe(3)
    expect(chartOf(late, { leapMonth: 'same' }).birth.month).toBe(2)
    expect(noticeIds(chartOf())).not.toContain('leap-month-birth')
  })
})

describe('lunar new year is the year boundary', () => {
  it('2024-02-09 is still 癸卯, 2024-02-10 is 甲辰, whatever Ipchun (02-04) says', () => {
    const eve = chartOf({ birthDate: '2024-02-09' })
    const day = chartOf({ birthDate: '2024-02-10' })
    expect(eve.birth.yearPillar.hanja).toBe('癸卯')
    expect(day.birth.yearPillar.hanja).toBe('甲辰')
    expect(eve.notices.find((n) => n.id === 'saju-year-differs')?.facts).toEqual({
      lunarYear: 2023,
      sajuYear: 2024,
    })
    expect(noticeIds(day)).not.toContain('saju-year-differs')
  })

  it('born after 23:00 on the eve: the new lunar year', () => {
    const chart = chartOf({ birthDate: '2024-02-09', birthTime: '23:50' })
    expect(chart.birth.lunar).toMatchObject({ year: 2024, month: 1, day: 1 })
    expect(chart.birth.yearPillar.hanja).toBe('甲辰')
  })

  it('option ipchun changes the year pillar only; ages still follow the lunar year', () => {
    const chart = chartOf({ birthDate: '2024-02-09' }, { yearBoundary: 'ipchun' })
    expect(chart.birth.yearPillar.hanja).toBe('甲辰')
    expect(chart.birth.lunar.year).toBe(2023)
    expect(chart.childhood[0].lunarYear).toBe(2023)
  })
})

describe('Korean and Chinese calendars', () => {
  /** Days checked in a month of `days`: both ends and the two sides of the leap-month split. */
  const checked = (days: number) => [1, 15, 16, days]

  it.each([1955, 1990, 2020, 2023])(
    'the Korean table equals Intl dangi on every day of %i',
    (y) => {
      const dangi = new Intl.DateTimeFormat('en-u-ca-dangi', {
        timeZone: 'UTC',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
      })
      for (let at = Date.UTC(y, 0, 1); at < Date.UTC(y + 1, 0, 1); at += 86_400_000) {
        const date = new Date(at).toISOString().slice(0, 10)
        const part = Object.fromEntries(
          dangi.formatToParts(new Date(at)).map((p) => [p.type as string, p.value])
        )
        const got = lunarDateOf(date, 'korean')
        const month = `${got.month}${got.leap ? 'bis' : ''}`
        expect([date, got.year, month, got.day]).toEqual([
          date,
          Number(part.relatedYear),
          part.month,
          Number(part.day),
        ])
      }
    }
  )

  it('the Chinese table equals lunar-javascript in every month from 1900 to 2050', () => {
    let first = Date.UTC(1900, 0, 1)
    let months = 0
    while (first < Date.UTC(2050, 11, 1)) {
      const want = referenceLunar(new Date(first).toISOString().slice(0, 10))
      const days = LunarMonth.fromYm(want.getYear(), want.getMonth()).getDayCount()
      expect(want.getDay()).toBe(1)
      for (const day of checked(days)) {
        const date = new Date(first + (day - 1) * 86_400_000).toISOString().slice(0, 10)
        const got = lunarDateOf(date, 'chinese')
        const month = got.leap ? -got.month : got.month
        expect([date, got.year, month, got.day]).toEqual([
          date,
          want.getYear(),
          want.getMonth(),
          day,
        ])
      }
      first += days * 86_400_000
      months++
    }
    expect(months).toBe(1867)
  })

  it('the stored months are exactly the 1,978 days on which the two calendars differ', () => {
    let days = 0
    for (const [from, , , , length] of CHINESE_MONTHS_THAT_DIFFER) {
      for (let day = 0; day < length; day++) {
        const date = shiftDate(from, day)
        expect(lunarDateOf(date, 'korean').id, date).not.toBe(lunarDateOf(date, 'chinese').id)
        days++
      }
    }
    expect(days).toBe(1978)
  })

  it.each([
    // 2012: Korea leap 3rd month, China leap 4th. 2017: leap 5th, leap 6th.
    ['2012-05-01', 'lunar_2012-L03-11', 'lunar_2012-04-11'],
    ['2012-05-25', 'lunar_2012-04-05', 'lunar_2012-L04-05'],
    ['2017-07-01', 'lunar_2017-L05-08', 'lunar_2017-06-08'],
    ['2027-02-06', 'lunar_2026-12-30', 'lunar_2027-01-01'],
  ])('%s: Korean date by default, Chinese on request, and a notice', (birthDate, ko, zh) => {
    const chart = chartOf({ birthDate })
    expect(chart.birth.lunar.id).toBe(ko)
    expect(chart.notices.find((n) => n.id === 'lunar-calendars-differ')?.facts).toEqual({
      used: 'korean',
      korean: ko,
      chinese: zh,
    })
    const chinese = chartOf({ birthDate }, { lunarCalendar: 'chinese' })
    expect(chinese.birth.lunar).toMatchObject({ id: zh, calendar: 'chinese' })
  })

  it('a typed lunar birthday comes back as typed, and equals the same solar birthday', () => {
    const typed = chartOf({ birthDate: '1990-05-23', calendarType: 'lunar' })
    expect(typed).toEqual(chartOf())
    const leap = chartOf({ birthDate: '2023-02-20', calendarType: 'lunar', lunarLeap: true })
    expect(leap.birth.lunar).toMatchObject({ year: 2023, month: 2, day: 20, leap: true })
    expect(leap.birth.civilDate).toBe('2023-04-10')
  })
})

describe('input that cannot be read is refused', () => {
  it.each([
    ['no such solar date', { birthDate: '2023-02-30' }, 'date'],
    ['wrong date format', { birthDate: '1990/06/15' }, 'date'],
    ['hour 25', { birthTime: '25:00' }, 'time'],
    ['minute 60', { birthTime: '10:60' }, 'time'],
    ['no time at all in the text', { birthTime: 'morning' }, 'time'],
    ['13 PM', { birthTime: '13:00 PM' }, 'time'],
    ['before 1900', { birthDate: '1899-12-31' }, 'birth-year-range'],
    ['after 2050', { birthDate: '2051-01-01' }, 'birth-year-range'],
    [
      'after 23:00 on the last day',
      { birthDate: '2050-12-31', birthTime: '23:50' },
      'lunar-table-range',
    ],
  ])('%s', (_name, input, reason) => {
    expect(reasonOf(input)).toBe(reason)
  })

  it('accepts the first and last dates, seconds and AM/PM', () => {
    expect(chartOf({ birthDate: '1900-01-01' }).birth.lunar.year).toBe(1899)
    expect(chartOf({ birthDate: '2050-12-31' }).birth.lunar).toMatchObject({ month: 11, day: 18 })
    expect(chartOf({ birthTime: '10:30:59' })).toEqual(chartOf())
    expect(chartOf({ birthTime: '10:30 AM' })).toEqual(chartOf())
    expect(chartOf({ birthTime: '10:30 PM' })).toEqual(chartOf({ birthTime: '22:30' }))
  })

  it('a lunar date that does not exist raises the shared error', () => {
    const cast = () => chartOf({ birthDate: '1990-01-30', calendarType: 'lunar' })
    expect(cast).toThrow(InvalidLunarDateError)
  })

  it('error messages carry "invalid", so the API layer sorts them as bad input', () => {
    expect(() => chartOf({ birthTime: '25:00' })).toThrow(/invalid/)
  })
})
