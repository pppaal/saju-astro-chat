/**
 * The Zi Wei tables of the counselors (src/lib/destiny/rawTables/ziwei.ts): what is written is what charts
 * made elsewhere say (the fixtures of the engine's own tests), nothing is made up when the birth time or
 * the sex is not known, and a table or a row that is lost is noticed.
 */
import { describe, expect, it } from 'vitest'
import { gapsIn } from '@/lib/destiny/rawTables/check'
import { calendarSpans } from '@/lib/destiny/rawTables/load'
import { ownNeeds, unknownRows } from '@/lib/destiny/rawTables/manifest'
import { unknownLines } from '@/lib/destiny/rawTables/person'
import {
  ziweiChartOf,
  ziweiDecadeTable,
  ziweiMonthsIn,
  ziweiMonthTable,
  ziweiNatalTable,
  ziweiOff,
  ziweiYearsFrom,
  ziweiYearTable,
} from '@/lib/destiny/rawTables/ziwei'
import type { SheetPerson, SheetView } from '@/lib/destiny/sheetRows'
import { ziweiMonthAt, ziweiYear, type ZiweiChart } from '@/lib/ziwei'
import reference from '../../ziwei/fixtures/iztro-charts.json'
import lite from '../../ziwei/fixtures/ziwei-lite-charts.json'
import { chartOf } from '../../ziwei/support'

const LANGS = ['en', 'ko'] as const
const NOW = new Date('2026-12-26T03:00:00Z')
const TODAY = '2026-12-26'
const MONTHS_END = calendarSpans(TODAY, {}).months.through
// Made-up birth.
const PERSON: SheetPerson = {
  birthDate: '1990-05-03',
  birthTime: '09:10',
  birthTimeUnknown: false,
  birthCityUnknown: false,
  sex: 'female',
  timeZone: 'Asia/Seoul',
  latitude: 37.57,
  longitude: 126.98,
}
const chart = (over: Partial<SheetPerson> = {}): ZiweiChart => ziweiChartOf({ ...PERSON, ...over })!
const cells = (row: string) => row.split(' | ')
const STEM = '[甲乙丙丁戊己庚辛壬癸]'
const pairIn = (text: string) => new RegExp(`${STEM}[子丑寅卯辰巳午未申酉戌亥]`).exec(text)?.[0]

/** The fourteen main stars and the four changes, in Hanja, as the English table names them. */
const MAIN: Record<string, string> = {
  紫微: 'Emperor',
  天機: 'Strategist',
  太陽: 'Sun',
  武曲: 'Treasurer',
  天同: 'Harmony',
  廉貞: 'Integrity',
  天府: 'Treasury',
  太陰: 'Moon',
  貪狼: 'Greedy Wolf',
  巨門: 'Great Gate',
  天相: 'Minister',
  天梁: 'Sheltering Beam',
  七殺: 'Seven Killings',
  破軍: 'Army Breaker',
}
const HELPERS: Record<string, string> = {
  左輔: 'Left Assistant',
  右弼: 'Right Assistant',
  文昌: 'Literary Brilliance',
  文曲: 'Literary Song',
}
const CHANGES: Record<string, string> = { 祿: 'Lu', 權: 'Quan', 科: 'Ke', 忌: 'Ji' }
const named = (hanja: string) => MAIN[hanja] ?? HELPERS[hanja]
/** 'Lu Sun (Wealth), Quan …' as the four stars in order. */
const starsOf = (cell: string) => cell.split(', ').map((x) => x.replace(/^\w+ | \([^)]*\)$/g, ''))

describe('the birth chart table', () => {
  it.each(reference.charts.map((c) => [`${c.date} ${c.time} ${c.gender}`, c] as const))(
    'says what another program says: %s',
    (_name, want) => {
      const c = chartOf(
        {
          birthDate: want.date,
          birthTime: want.time,
          gender: want.gender === 'male' ? 'male' : 'female',
          timezone: 'Asia/Shanghai',
        },
        { timeBasis: 'clock', lunarCalendar: 'chinese' }
      )
      const person = { ...PERSON, birthDate: want.date }
      const rows = ziweiNatalTable(c, 'en', true)
      const decades = ziweiDecadeTable(c, person, 'en', true).slice(1).map(cells)
      expect(rows.slice(1, 13)).toHaveLength(12)
      for (const given of want.palaces) {
        const [facts, stars] = given.split(' | ')
        const [pair, name, firstAge] = facts.split(' ')
        const row = cells(rows.find((r) => r.includes(`: ${pair} `))!)
        if (name === '命宮') expect(row[0]).toMatch(/^Life Palace: /)
        const own = stars.split(' ').map((x) => x.split(':'))
        const main = own.filter(([hanja]) => MAIN[hanja])
        const written = row[1].startsWith('none (opposite: ')
          ? []
          : row[1].split(', ').map((x) => x.replace(/ [^\w[]+.*$/, ''))
        expect(written.sort()).toEqual(main.map(([hanja]) => MAIN[hanja]).sort())
        const changed = own.filter(([hanja, change]) => change && named(hanja))
        for (const [hanja, change] of changed)
          expect(row[3]).toMatch(new RegExp(`${CHANGES[change]} \\([^)]+\\) ${named(hanja)}`))
        // The ten-year period that stands in this palace, in lunar years of life (1 at birth).
        const period = decades.find((x) => x[3] === pair)
        const first = Number(firstAge) + c.birth.lunar.year - 1
        if (period) expect(period[1]).toBe(`${first}~${first + 9}`)
        else expect(Number(firstAge)).toBeGreaterThan(100)
      }
      const [year, month] = [want.layers.year, want.layers.month].map((x) => x.split(' '))
      const at = ziweiMonthAt(c, want.target)
      const y = cells(ziweiYearTable([ziweiYear(c, at.lunarYear)], person, 'en', true)[1])
      const m = cells(ziweiMonthTable([at], 'en', true)[1])
      const palaceAt = (branch: string) =>
        cells(rows.find((r) => new RegExp(`: ${STEM}${branch} `).test(r))!)[0].split(':')[0]
      for (const [row, given] of [
        [y, year],
        [m, month],
      ] as const) {
        expect(row[2]).toBe(palaceAt(given[0]))
        expect(row[3]).toBe(given[1])
        expect(starsOf(row[4])).toEqual(given.slice(2).map(named))
      }
    }
  )

  it.each(lite.charts.map((c) => [c.row.split(' | ')[0], c.row] as const))(
    'counts from the clock time as a second program does: %s',
    (_birth, row) => {
      const [birth, lunar, life, main, , changes] = row.split(' | ')
      const [birthDate, birthTime, timeZone, longitude, sex] = birth.split(' ')
      const c = chart({
        birthDate,
        birthTime,
        timeZone,
        longitude: Number(longitude),
        sex: sex as 'male' | 'female',
      })
      const rows = ziweiNatalTable(c, 'en', true)
      const [y, m, d] = lunar.split(' ')[0].split('-')
      const born = `Lunar ${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
      expect(rows.find((r) => r.startsWith('Body palace: '))).toContain(born)
      expect(pairIn(rows[1])).toBe(life.split(' ')[0])
      const names = Object.values(MAIN)
      const branchOf = (star: string) => {
        const own = rows
          .slice(1, 13)
          .find((r) => new RegExp(`(?:^|, )${star} [^\\w\\s]`).test(cells(r)[1]))
        return pairIn(own!)![1]
      }
      expect(names.map(branchOf).join('')).toBe(main)
      const all = rows.slice(1, 13).flatMap((r) => (cells(r)[3] === '-' ? [] : [cells(r)[3]]))
      expect(changes.split(' ').every((x) => all.join().includes(named(x)))).toBe(true)
    }
  )

  it('names the same in both languages, and nothing of a couple to people who are none', () => {
    const [en, ko] = LANGS.map((lang) => ziweiNatalTable(chart(), lang, true))
    expect(en).toHaveLength(ko.length)
    expect(en.map(pairIn)).toEqual(ko.map(pairIn))
    expect(ko[3]).toMatch(/^부부궁: /)
    for (const lang of LANGS) {
      const plain = [
        ...ziweiNatalTable(chart(), lang, false),
        ...ziweiDecadeTable(chart(), PERSON, lang, false),
        ...ziweiYearTable(ziweiYearsFrom(chart(), TODAY), PERSON, lang, false),
        ...ziweiMonthTable(ziweiMonthsIn(chart(), TODAY, MONTHS_END), lang, false),
      ].join('\n')
      expect(plain).not.toMatch(
        /Spouse|부부|부처|홍란|천희|함지\(|천요|Red Phoenix|Sky Joy|Peach|Charm/
      )
      expect(plain).toMatch(/One-to-One|일대일 관계궁/)
    }
    // Hanja only beside the names in the Korean table, never alone in the English one.
    expect(en.join('\n')).not.toMatch(/[가-힣]/)
  })
})

describe('the times', () => {
  it('gives the age turned on the birthday of that year, also for a birth before Lunar New Year', () => {
    const early = { ...PERSON, birthDate: '1990-01-10' }
    for (const person of [PERSON, early]) {
      const c = ziweiChartOf(person)!
      const rows = ziweiYearTable(ziweiYearsFrom(c, TODAY), person, 'en', true).slice(1)
      expect(rows).toHaveLength(11)
      expect(rows[0]).toMatch(/^2026 age 36 \| 2026-02-17~2027-02-06 \| /)
      const [first] = ziweiDecadeTable(c, person, 'en', true).slice(1).map(cells)
      const [ages, years] = [first[0], first[1]].map((x) => x.split('~').map(Number))
      expect(years.map((y) => y - 1990)).toEqual(ages)
    }
  })

  it('months in a row from today to the last day of the saju months, every day of eleven years', () => {
    const c = chart()
    for (let i = 0; i < 4_000; i += 7) {
      const day = new Date(Date.UTC(2026, 0, 1) + i * 86_400_000).toISOString().slice(0, 10)
      for (const monthsThrough of [undefined, 1]) {
        const { through } = calendarSpans(day, { monthsThrough }).months
        const spans = ziweiMonthsIn(c, day, through).map((m) => m.dates)
        expect(spans.length).toBeGreaterThan(monthsThrough ? 11 : 23)
        expect(spans[0].from! <= day && spans[0].to! >= day).toBe(true)
        expect(spans.at(-1)!.from! <= through && spans.at(-1)!.to! >= through).toBe(true)
        for (const [k, s] of spans.slice(1).entries())
          expect(Date.parse(s.from!) - Date.parse(spans[k].to!)).toBe(86_400_000)
      }
    }
    // Before the first lunar year of the life there is nothing.
    const baby = chart({ birthDate: '2026-01-10' })
    expect(ziweiMonthsIn(baby, '2025-06-01', '2026-01-31')[0].lunarYear).toBe(2025)
    expect(ziweiMonthsIn(baby, '2024-01-01', '2024-12-31')).toEqual([])
  })
})

describe('what is not known', () => {
  const opts = (lang: 'en' | 'ko', over: object = {}) => ({
    now: NOW,
    lang,
    ziwei: true,
    sources: { saju: true, astro: true },
    ...over,
  })
  const listOf = (p: SheetPerson, over: object = {}) =>
    ownNeeds(p, opts('en', over)).flatMap((n) => (n.table.startsWith('ziwei') ? [n.table] : []))
  const linesOf = (p: SheetPerson, lang: 'en' | 'ko') =>
    unknownLines(
      {
        view: { person: p, saju: null, sky: null } as unknown as SheetView,
        ziwei: ziweiChartOf(p),
      },
      lang
    )
  const ALL = ['ziwei birth', 'ziwei periods', 'ziwei years', 'ziwei months']

  it('no birth time: no chart, no table, and one line that says why', () => {
    const p = { ...PERSON, birthTime: '12:00', birthTimeUnknown: true }
    expect([ziweiOff(p), ziweiChartOf(p), listOf(p)]).toEqual(['time', null, []])
    expect(linesOf(p, 'en')).toEqual(['No Zi Wei Dou Shu chart: it needs the birth time.'])
    expect(linesOf(p, 'ko')).toEqual(['자미두수 명반 없음: 태어난 시간을 알아야 셀 수 있음.'])
    for (const lang of LANGS)
      expect(
        unknownRows(p, opts(lang)).some((r) => linesOf(p, lang)[0].startsWith(`${r.starts}`))
      ).toBe(true)
  })

  it('a year the engine does not count: the same, with another reason', () => {
    const p = { ...PERSON, birthDate: '1899-05-03' }
    expect([ziweiOff(p), ziweiChartOf(p), listOf(p)]).toEqual(['date', null, []])
    expect(linesOf(p, 'en')[0]).toMatch(/^No Zi Wei Dou Shu chart: this birth date/)
    for (const birthDate of ['1900-01-01', '1900-01-31', '2026-12-24'])
      expect(ziweiChartOf({ ...PERSON, birthDate })?.palaces).toHaveLength(12)
  })

  it('no sex: a chart, years and months, but no ten-year periods and no small period', () => {
    const p = { ...PERSON, sex: null }
    const c = ziweiChartOf(p)!
    expect(ziweiDecadeTable(c, p, 'en', true)).toEqual([])
    expect(listOf(p)).toEqual(ALL.filter((x) => x !== 'ziwei periods'))
    const years = ziweiYearTable(ziweiYearsFrom(c, TODAY), p, 'en', true).slice(1)
    expect(years.map((r) => cells(r).at(-1))).toEqual(Array(11).fill('-'))
    // Everything else is the same for a woman and a man.
    expect(ziweiNatalTable(c, 'en', true)).toEqual(ziweiNatalTable(chart(), 'en', true))
  })

  it('only with saju and astrology together, and only when it is asked for', () => {
    expect(listOf(PERSON)).toEqual(ALL)
    expect(listOf(PERSON, { ziwei: false })).toEqual([])
    expect(listOf(PERSON, { sources: { saju: true, astro: false } })).toEqual([])
    expect(listOf(PERSON, { sources: { saju: false, astro: true } })).toEqual([])
  })
})

describe('the check', () => {
  const today = (lang: 'en' | 'ko', c = chart(), person = PERSON) => ({
    birth: [ziweiNatalTable(c, lang, true), ziweiDecadeTable(c, person, lang, true)]
      .map((t) => t.join('\n'))
      .join('\n\n'),
    today: [
      ziweiYearTable(ziweiYearsFrom(c, TODAY), person, lang, true),
      ziweiMonthTable(ziweiMonthsIn(c, TODAY, MONTHS_END), lang, true),
    ]
      .map((t) => t.join('\n'))
      .join('\n\n'),
  })
  const needs = (lang: 'en' | 'ko', person = PERSON) =>
    ownNeeds(person, { now: NOW, lang, ziwei: true, sources: { saju: true, astro: true } }).filter(
      (n) => n.table.startsWith('ziwei')
    )

  it('notices every row that is taken out, and never stops a system for it', () => {
    for (const lang of LANGS) {
      const text = today(lang)
      expect(gapsIn(needs(lang), text)).toEqual([])
      for (const part of ['birth', 'today'] as const) {
        const rows = text[part].split('\n')
        for (const [i, row] of rows.entries()) {
          if (!row || row.startsWith('[')) continue
          const left = rows.filter((_, k) => k !== i).join('\n')
          const gaps = gapsIn(needs(lang), { ...text, [part]: left })
          expect(gaps, row).toHaveLength(1)
          expect(gaps[0]).toMatchObject({ system: null, base: false })
        }
      }
    }
  })

  it('knows the chart of another birth year and rows of another year', () => {
    const other = { ...PERSON, birthDate: '1987-05-03' }
    const strange = gapsIn(needs('en'), today('en', ziweiChartOf(other)!, other))
    expect(strange.map((g) => g.table)).toEqual(['ziwei birth', 'ziwei years'])
    const moved = today('en')
    moved.today = moved.today.replace(/丙午/, '丁未')
    expect(gapsIn(needs('en'), moved)).toMatchObject([
      { table: 'ziwei years', strange: '[ZI WEI YEARS]' },
    ])
  })
})
