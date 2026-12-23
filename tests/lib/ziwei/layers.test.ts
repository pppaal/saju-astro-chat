/** Ten-year, year, month, day and hour charts (docs/doctrine/ziwei.md §6, §7). */
import { describe, expect, it } from 'vitest'
import { getSolarTermKST } from '@/lib/saju/constants'
import { getIljinCalendar } from '@/lib/saju/unse'
import {
  ziweiCountAge,
  ziweiDayAt,
  ziweiDecade,
  ziweiDecadeAt,
  ziweiHourAt,
  ziweiLayersAt,
  ziweiLayersNow,
  ziweiMonthAt,
  ziweiMonths,
  ziweiYear,
  ziweiYearAt,
  ZiweiInputError,
  type ZiweiLayer,
} from '@/lib/ziwei'
import { B, chartOf, known, mod12, S } from './support'

const SEOUL = { timezone: 'Asia/Seoul', longitude: 126.978 }
const chart = chartOf()
const reasonOf = (run: () => unknown): string => {
  try {
    run()
  } catch (error) {
    return error instanceof ZiweiInputError ? error.reason : String(error)
  }
  return 'accepted'
}
const stars = (layer: ZiweiLayer) => layer.transformations.map((t) => t.star.hanja).join(' ')
const moving = (layer: ZiweiLayer) =>
  Object.fromEntries(layer.movingStars.map((s) => [s.hanja, s.branch.hanja]))

describe('every layer', () => {
  const layers: ZiweiLayer[] = [
    ziweiDecade(chart, known(chart.decades)[3]),
    ziweiYear(chart, 2027),
    ziweiMonthAt(chart, '2027-03-20'),
    ziweiDayAt(chart, '2027-03-20'),
    ziweiHourAt(chart, '2027-03-20', 7),
  ]

  it('re-counts twelve palaces backward from its own life palace and names the natal one', () => {
    for (const layer of layers) {
      expect(layer.palaces.map((p) => p.branch.index)).toEqual(
        [...B].map((_, i) => mod12(layer.lifeBranch.index - i))
      )
      expect(layer.palaces.map((p) => p.id)).toEqual(chart.palaces.map((p) => p.id))
      for (const palace of layer.palaces) {
        const natal = chart.palaces.find((p) => p.branch.index === palace.branch.index)
        expect(palace.natalPalace.id).toBe(natal?.id)
      }
      expect(layer.natalPalace.id).toBe(layer.palaces[0].natalPalace.id)
    }
  })

  it('sends four transformations from its own stem to the natal stars', () => {
    const table: Record<string, string> = {
      甲: '廉貞 破軍 武曲 太陽',
      丁: '太陰 天同 天機 巨門',
      壬: '天梁 紫微 左輔 武曲',
      癸: '破軍 巨門 太陰 貪狼',
    }
    for (const layer of layers) {
      const expected = table[layer.pillar.stem.hanja]
      if (expected) expect(stars(layer)).toBe(expected)
      for (const t of layer.transformations) {
        const natal = chart.palaces.find((p) => p.stars.some((s) => s.id === t.star.id))
        expect(t.palace.id).toBe(natal?.id)
        expect(t.branch.id).toBe(natal?.branch.id)
        const own = layer.palaces.find((p) => p.branch.id === t.branch.id)
        expect(t.layerPalace.id).toBe(own?.id)
      }
    }
  })

  it('moving stars follow the stem and branch of the period, 昌 and 曲 by their own rows', () => {
    const rows = {
      流祿: '寅卯巳午巳午申酉亥子',
      流羊: '卯辰午未午未酉戌子丑',
      流陀: '丑寅辰巳辰巳未申戌亥',
      流魁: '丑子亥亥丑子丑午卯卯',
      流鉞: '未申酉酉未申未寅巳巳',
      流昌: '巳午申酉申酉亥子寅卯',
      流曲: '酉申午巳午巳卯寅子亥',
    }
    for (let year = 2020; year < 2030; year++) {
      const layer = ziweiYear(chart, year)
      const at = moving(layer)
      for (const [star, row] of Object.entries(rows)) {
        expect(at[star], `${year} ${star}`).toBe(row[S.indexOf(layer.pillar.stem.hanja)])
      }
      const b = layer.pillar.branch.index
      expect(at['流馬']).toBe('寅亥申巳'[b % 4])
      expect(at['流鸞']).toBe(B[mod12(3 - b)])
      expect(at['流喜']).toBe(B[mod12(9 - b)])
    }
  })
})

describe('year chart', () => {
  it('sits on the year branch, starts at lunar new year and shows the saju year start', () => {
    const layer = ziweiYear(chart, 2027)
    expect(layer).toMatchObject({
      id: 'year_2027',
      scope: 'year',
      lifeBranch: { hanja: '未' },
      pillar: { hanja: '丁未' },
      countAge: 38,
      dates: { from: '2027-02-07', to: '2028-01-26' },
    })
    expect(layer.sajuYearStartsAt).toBe(getSolarTermKST(2027, 2)?.toISOString())
    // The same days on the Chinese calendar start one day earlier.
    const chinese = chartOf({}, { lunarCalendar: 'chinese' })
    expect(ziweiYear(chinese, 2027).dates.from).toBe('2027-02-06')
  })

  it('changes on lunar new year, not on the birthday, the solar new year or Ipchun', () => {
    const year = (date: string) => ziweiYearAt(chart, date).lunarYear
    expect(['2026-12-31', '2027-01-01', '2027-02-04', '2027-02-06'].map(year)).toEqual([
      2026, 2026, 2026, 2026,
    ])
    expect(year('2027-02-07')).toBe(2027)
    expect(ziweiCountAge(chart, 1990)).toBe(1)
  })

  it('小限 starts by birth-year group; men go forward, women backward, whatever the stem', () => {
    // 1990 午 year: age 1 at 辰. 1991 未: 丑. 1992 申: 戌. 1993 酉: 未.
    const start: Record<string, string> = { 1990: '辰', 1991: '丑', 1992: '戌', 1993: '未' }
    for (const [year, first] of Object.entries(start)) {
      for (const [gender, step] of [
        ['male', 1],
        ['female', -1],
      ] as const) {
        const born = chartOf({ birthDate: `${year}-06-15`, gender })
        for (let age = 1; age <= 13; age++) {
          const minor = known(ziweiYear(born, Number(year) + age - 1).minorYear)
          expect(minor.age).toBe(age)
          expect(minor.branch.hanja).toBe(B[mod12(B.indexOf(first) + step * (age - 1))])
        }
      }
    }
  })
})

describe('ten-year layer', () => {
  it('follows the count age, with childhood palaces before the first period', () => {
    const phase = (date: string) => {
      const at = known(ziweiDecadeAt(chart, date))
      if (at.phase === 'childhood') return `child ${at.countAge} ${at.childhood.palace.id}`
      return at.phase === 'decade'
        ? `${at.countAge} ${at.layer.id} ${at.layer.pillar.hanja}`
        : 'end'
    }
    expect(phase('1990-06-15')).toBe('child 1 life')
    expect(phase('1994-12-31')).toBe('child 5 fortune')
    // Count age 6 = lunar 1995, from 1995-01-31.
    expect(phase('1995-01-30')).toBe('child 5 fortune')
    expect(phase('1995-01-31')).toBe('6 decade_1 己丑')
    expect(phase('2026-12-23')).toBe('37 decade_4 庚辰')
  })

  it('covers whole lunar years', () => {
    const layer = ziweiDecade(chart, known(chart.decades)[0])
    expect(layer.dates).toEqual({ from: '1995-01-31', to: '2005-02-08' })
    // The lunar table ends in 2050, so a later end is left open instead of guessed.
    const late = ziweiDecade(chart, known(chart.decades)[5])
    expect(late.dates).toEqual({ from: '2045-02-17', to: null })
    expect(ziweiDecade(chart, known(chart.decades)[8]).dates).toEqual({ from: null, to: null })
  })

  it('says so when a person is past the twelfth period', () => {
    const old = chartOf({ birthDate: '1900-06-15' })
    expect(known(ziweiDecadeAt(old, '2049-06-01')).phase).toBe('after-last')
  })

  it('option next-palace starts one palace on, in the direction of travel', () => {
    const forward = chartOf({}, { decadeStart: 'next-palace' })
    const backward = chartOf({ gender: 'female' }, { decadeStart: 'next-palace' })
    expect(known(forward.decades)[0].palace.id).toBe('parents')
    expect(known(backward.decades)[0].palace.id).toBe('siblings')
  })
})

describe('month chart (斗君)', () => {
  it('month 1 = year branch − (birth month − 1) + birth hour, then one palace a month', () => {
    for (const [birthDate, birthTime] of [
      ['1990-06-15', '10:30'],
      ['1984-11-03', '03:40'],
      ['2001-01-30', '21:00'],
    ]) {
      const born = chartOf({ birthDate, birthTime })
      for (const year of [2024, 2026]) {
        const months = ziweiMonths(born, year)
        expect(months).toHaveLength(12)
        // The traditional count: from the year branch back to the birth month, then on to the hour.
        let at = B.indexOf(ziweiYear(born, year).pillar.branch.hanja)
        for (let m = 1; m < born.birth.month; m++) at = mod12(at - 1)
        for (let h = 0; h < born.birth.hour.index; h++) at = mod12(at + 1)
        months.forEach((month, i) => {
          expect(month.lifeBranch.hanja).toBe(B[mod12(at + i)])
          expect(month.month).toBe(i + 1)
        })
      }
    }
  })

  it('month pillars run from 寅 by 五虎遁 and are not the palace branch', () => {
    const months = ziweiMonths(chart, 2026)
    expect(months.map((m) => m.pillar.hanja).join(' ')).toBe(
      '庚寅 辛卯 壬辰 癸巳 甲午 乙未 丙申 丁酉 戊戌 己亥 庚子 辛丑'
    )
    expect(months[0].lifeBranch.hanja).not.toBe('寅')
  })

  it('months cover the lunar year without gaps, a split leap month included', () => {
    for (const year of [2023, 2025, 2026, 2033]) {
      const months = ziweiMonths(chart, year)
      const whole = ziweiYear(chart, year).dates
      expect(months[0].dates.from).toBe(whole.from)
      expect(months[11].dates.to).toBe(whole.to)
      for (let i = 1; i < 12; i++) {
        const gap =
          Date.parse(months[i].dates.from ?? '') - Date.parse(months[i - 1].dates.to ?? '')
        expect(gap).toBe(86_400_000)
      }
      for (const month of months) {
        expect(ziweiMonthAt(chart, month.dates.from ?? '').id).toBe(month.id)
        expect(ziweiMonthAt(chart, month.dates.to ?? '').id).toBe(month.id)
      }
    }
  })

  it('lunar 2050 stops at month 11, the last date the table knows', () => {
    const months = ziweiMonths(chart, 2050)
    expect(months).toHaveLength(11)
    expect(months[10].dates.to).toBeNull()
  })
})

describe('day and hour charts', () => {
  it('day = month palace + lunar day − 1, with the pillar of the saju day calendar', () => {
    const month = ziweiMonthAt(chart, '2027-03-08')
    const pillars = getIljinCalendar(2027, 3, { name: '甲', element: '목', yin_yang: '양' })
    for (let d = 8; d <= 31; d++) {
      const date = `2027-03-${String(d).padStart(2, '0')}`
      const day = ziweiDayAt(chart, date)
      expect(day.lunar).toMatchObject({ year: 2027, month: 2, day: d - 7 })
      expect(day.lifeBranch.index).toBe(mod12(month.lifeBranch.index + d - 8))
      const saju = pillars.find((p) => p.day === d)
      expect(day.pillar.hanja).toBe(`${saju?.heavenlyStem}${saju?.earthlyBranch}`)
      expect(day.dates).toEqual({ from: date, to: date })
    }
  })

  it('hour = day palace + hour, stem by 五鼠遁', () => {
    // 2026-12-23 is 辛未, so 子 hour is 戊子.
    const day = ziweiDayAt(chart, '2026-12-23')
    expect(day.pillar.hanja).toBe('辛未')
    const hours = [...B].map((_, h) => ziweiHourAt(chart, '2026-12-23', h))
    expect(hours.map((h) => h.pillar.hanja).join(' ')).toBe(
      '戊子 己丑 庚寅 辛卯 壬辰 癸巳 甲午 乙未 丙申 丁酉 戊戌 己亥'
    )
    hours.forEach((h, i) => {
      expect(h.lifeBranch.index).toBe(mod12(day.lifeBranch.index + i))
      expect(h.hour.hanja).toBe(B[i])
    })
    expect(hours[0].dates).toEqual({ from: '2026-12-22', to: '2026-12-23' })
  })

  it('a target in a leap month is marked low confidence; the year is not', () => {
    const at = ziweiLayersAt(chart, '2025-08-01')
    expect(at.lunar).toMatchObject({ month: 6, day: 8, leap: true })
    for (const layer of [at.month, at.day, ziweiHourAt(chart, '2025-08-01', 3)]) {
      expect(layer.confidence).toBe('low')
      expect(layer.notices.map((n) => n.id)).toEqual(['leap-month-target'])
    }
    expect(at.month.month).toBe(6)
    expect(ziweiMonthAt(chart, '2025-08-20').month).toBe(7)
    expect(at.year.confidence).toBe('normal')
    expect(ziweiDayAt(chart, '2025-07-20').confidence).toBe('normal')
  })
})

describe('ziweiLayersNow', () => {
  it('uses the injected now, the date of the reader and the hour of the sun over the reader', () => {
    const now = new Date('2026-12-23T14:20:00Z') // 23:20 KST, 22:47 by the sun
    const seoul = ziweiLayersNow(chart, SEOUL, now)
    expect(seoul.date).toBe('2026-12-23')
    expect(seoul.hour).toMatchObject({ id: 'hour_2026-12-23_hai', hour: { hanja: '亥' } })
    const later = ziweiLayersNow(chart, SEOUL, new Date('2026-12-23T14:40:00Z'))
    expect(later.date).toBe('2026-12-23')
    expect(later.day.id).toBe('day_2026-12-23')
    expect(later.hour).toMatchObject({ date: '2026-12-24', hour: { hanja: '子' } })
    const la = ziweiLayersNow(chart, { timezone: 'America/Los_Angeles' }, now)
    expect(la.hour.id).toBe('hour_2026-12-23_mao')
    expect(la).toMatchObject(ziweiLayersAt(chart, '2026-12-23'))
  })
})

describe('targets that cannot be answered are refused', () => {
  it.each([
    ['a day before birth', () => ziweiDayAt(chart, '1990-06-14'), 'target-before-birth'],
    ['a year before birth', () => ziweiYear(chart, 1989), 'target-before-birth'],
    ['months of a year before birth', () => ziweiMonths(chart, 1989), 'target-before-birth'],
    ['past the lunar table', () => ziweiLayersAt(chart, '2051-01-01'), 'lunar-table-range'],
    ['a year past the table', () => ziweiYear(chart, 2051), 'lunar-table-range'],
    ['a date that does not exist', () => ziweiDayAt(chart, '2027-02-29'), 'date'],
    ['hour 12', () => ziweiHourAt(chart, '2027-02-20', 12), 'time'],
    ['half an hour number', () => ziweiHourAt(chart, '2027-02-20', 1.5), 'time'],
  ])('%s', (_name, run, reason) => {
    expect(reasonOf(run)).toBe(reason)
  })

  it('the birth day itself works, also for a birth counted on the next or the previous day', () => {
    expect(ziweiLayersAt(chart, '1990-06-15').year.countAge).toBe(1)
    // Born after 23:00 on the eve of lunar new year: the evening counts as age 1, not 0.
    const eve = chartOf({ birthDate: '2024-02-09', birthTime: '23:50' })
    expect(ziweiLayersAt(eve, '2024-02-09').year).toMatchObject({ lunarYear: 2024, countAge: 1 })
    // Urumqi clocks run two hours ahead of the sun: 00:30 is still the evening before.
    const west = { timezone: 'Asia/Shanghai', longitude: 87.6 }
    const night = chartOf({ ...west, birthDate: '2024-06-10', birthTime: '00:30' })
    expect(night.birth.chartDate).toBe('2024-06-09')
    const now = new Date('2024-06-09T16:35:00Z')
    expect(ziweiLayersNow(night, west, now)).toMatchObject({
      date: '2024-06-10',
      hour: { date: '2024-06-09' },
    })
  })
})
