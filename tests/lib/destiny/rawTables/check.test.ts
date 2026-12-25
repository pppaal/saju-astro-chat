/**
 * The check of the finished tables on small texts of its own: a missing table, a missing row, a hole in the
 * months, a cycle that is not the next one, and the line that says what is missing. The real tables are in
 * tests/accuracy/rawManifest.real.node.test.ts.
 */
import { describe, expect, it } from 'vitest'
import {
  ASKED_ROWS,
  gapsIn,
  missingNote,
  missingOf,
  newGaps,
  withoutStrange,
  type Gap,
} from '@/lib/destiny/rawTables/check'
import type { TableNeed } from '@/lib/destiny/rawTables/manifest'

const need = (over: Partial<TableNeed> & Pick<TableNeed, 'table'>): TableNeed => ({
  part: 'birth',
  system: 'saju',
  opens: `[${over.table.toUpperCase()}]`,
  rows: [],
  ...over,
})
const gap = (over: Partial<Gap> & Pick<Gap, 'table'>): Gap => ({
  system: 'saju',
  base: false,
  ...over,
})
const check = (needs: TableNeed[], birth: string, today = '') => gapsIn(needs, { birth, today })

describe('gapsIn', () => {
  it('a table in the wrong part, with a head only, or not there at all is missing', () => {
    const years = need({ table: 'years' })
    expect(check([years], '[YEARS] every year\n2026 | x')).toEqual([])
    for (const [birth, today] of [
      ['', '[YEARS] every year\n2026 | x'],
      ['[YEARS] every year', ''],
      ['[DAYS] every day\n2026 | x', ''],
      ['', ''],
    ])
      expect(check([years], birth, today)).toEqual([gap({ table: 'years' })])
  })

  it('a row is there only with all its cells and words', () => {
    const rows = [{ starts: '2026 | ', cells: 3, has: ['Rat'], label: '2026' }]
    const years = need({ table: 'years', rows })
    expect(check([years], '[YEARS] x\n2026 | Rat | a')).toEqual([])
    const HOLLOW = [
      '2026 | Rat | ',
      '2026 | Rat |  | b',
      '2026 | Rat | undefined',
      '2026 | Rat | NaN',
    ]
    for (const row of ['2026 | Rat', '2026 | Ox | a', '2027 | Rat | a', ...HOLLOW])
      expect(check([years], `[YEARS] x\n${row}`)).toEqual([gap({ table: 'years', rows: ['2026'] })])
  })

  it('months: before the first, a hole, and after the last', () => {
    const span = { at: 0, cells: 2, from: '2026-12-26', through: '2027-04-30' }
    const months = need({ table: 'months', part: 'today', span })
    const all = [
      '2026-12-07~2027-01-04 | a',
      '2027-01-05~2027-02-03 | b',
      '2027-02-04~2027-03-05 | c',
      '2027-03-06~2027-05-05 | d',
    ]
    const of = (rows: string[]) => check([months], '', ['[MONTHS]', ...rows].join('\n'))[0]?.rows
    expect(of(all)).toBeUndefined()
    expect(of(all.slice(1))).toEqual(['2026-12-26~2027-01-04'])
    expect(of(all.filter((_, i) => i !== 2))).toEqual(['2027-02-04~2027-03-05'])
    expect(of(all.slice(0, 3))).toEqual(['2027-03-06~2027-04-30'])
    // A row without its letters is no month.
    expect(of(all.map((r, i) => (i === 1 ? r.split(' | ')[0] : r)))).toEqual([
      '2027-01-05~2027-02-03',
    ])
  })

  it('ten-year cycles follow the month pillar one by one, forward or backward', () => {
    const cycles = { cells: 3, lastYear: 2026, today: '2026-12-26' }
    // Rows without letters are no table.
    const alone = need({ table: 'cycles', base: true, cycles })
    expect(check([alone], '[CYCLES] x\n0 | 1999-01-01~2008-12-31 | ')).toEqual([
      gap({ table: 'cycles', base: true }),
    ])
    const needs = [need({ table: 'natal' }), need({ table: 'cycles', cycles })]
    const of = (letters: string[]) =>
      check(
        needs,
        `[NATAL]\nmonth: 甲子 | x\n\n[CYCLES]\n${letters
          .map((l, i) => `${i} | ${1999 + i * 10}-01-01~${2008 + i * 10}-12-31 | ${l}`)
          .join('\n')}`
      )[0]?.rows
    expect(of(['乙丑', '丙寅', '丁卯'])).toBeUndefined()
    expect(of(['癸亥', '壬戌', '辛酉'])).toBeUndefined()
    expect(of(['乙丑', '丁卯', '丁卯'])).toEqual(['2009-01-01~2018-12-31'])
    expect(of(['丙寅', '丁卯', '戊辰'])).toEqual(['~1998-12-31'])
    expect(of(['乙丑', '丙寅'])).toEqual(['2019-01-01~'])
  })
})

describe('a table of somebody else', () => {
  // Born 26 December 1991: a 辛未 year, a 庚午 day; the day before is 己巳, the day after 辛未.
  const born = '1991-12-26'
  const natal = need({ table: 'natal', base: true, born })
  const days = need({ table: 'days', part: 'today', born })
  const HEAD = '[NATAL] x\nyear: 辛未 | x\nmonth: 庚子 | x'
  const day = (row: string) => `[DAYS] x\n${row}`
  const strange = (birth: string, today: string) =>
    check([natal, days], birth, today).map((g) => [g.table, !!g.strange])

  it('a birth chart whose day or year pillar is not of that birthday', () => {
    const TODAY = day('2026-12-26 Sat | 甲戌 | x | day 午 half-trine')
    for (const pillar of ['己巳', '庚午', '辛未'])
      expect(strange(`${HEAD}\nday: ${pillar} | x`, day('2026-12-26 Sat | 甲戌 | x'))).toEqual([])
    expect(strange(`${HEAD}\nday: 庚午 | x`, TODAY)).toEqual([])
    expect(strange(`${HEAD}\nday: 庚戌 | x`, day('2026-12-26 Sat | 甲戌 | x'))).toEqual([
      ['natal', true],
    ])
    expect(strange(`${HEAD.replace('辛未', '壬申')}\nday: 庚午 | x`, TODAY)).toEqual([
      ['natal', true],
    ])
  })

  it('rows that meet letters which are not in the birth chart, in English and in Korean', () => {
    const chart = `${HEAD}\nday: 庚午 | x`
    for (const [row, there] of [
      ['2026-12-26 Sat | 甲戌 | x | year 未 punishment, day 庚 clash', true],
      ['2026-12-26 Sat | 甲戌 | x | year·day 庚 clash', false],
      ['2026-12-26 Sat | 甲戌 | x | month 午 trine', false],
      ['2026-12-26(토) | 甲戌(갑술) | x | 연 未 형, 월·일 庚 충, 공망', true],
      ['2026-12-26(토) | 甲戌(갑술) | x | 일 巳 원진', false],
    ] as const)
      expect(strange(chart, day(row)), row).toEqual(there ? [] : [['days', true]])
    // Without the birth chart (the rows a question adds) the day and the year are counted from the birthday.
    const alone = (row: string) => check([days], '', day(row)).length
    expect(alone('2026-12-26 Sat | 甲戌 | x | day 庚 clash, month 巳 resentment')).toBe(0)
    expect(alone('2026-12-26 Sat | 甲戌 | x | day 戌 punishment')).toBe(1)
  })

  it('a date beside the letters of another day, month or year', () => {
    const years = need({ table: 'years', born })
    const months = need({ table: 'months', part: 'today', born })
    const all = (year: string, month: string, letters: string) =>
      check([years, months, days], `[YEARS] x\n${year}`, `[MONTHS] x\n${month}\n\n${day(letters)}`)
    const right = [
      '2027 age 36 | 丁未 | x',
      '2027-02-04~2027-03-05 | 壬寅 | x',
      '2027-02-14 Sun | 甲子 | x',
    ] as const
    expect(all(...right)).toEqual([])
    const tables = (i: number, row: string) =>
      all(...(right.map((r, k) => (k === i ? row : r)) as [string, string, string])).map(
        (g) => g.table
      )
    expect(tables(0, '2027 age 36 | 丙午 | x')).toEqual(['years'])
    expect(tables(1, '2027-02-04~2027-03-05 | 辛丑 | x')).toEqual(['months'])
    expect(tables(2, '2027-02-14 Sun | 癸亥 | x')).toEqual(['days'])
  })

  it('a Sun that does not stand there on that birthday', () => {
    const sky = (table: 'chart' | 'progressions now' | 'solar return', rows: string) =>
      check([need({ table, system: 'astro', born })], `[${table.toUpperCase()}] x\n${rows}`).length
    expect(sky('chart', 'Sun: Capricorn 4°02′ | house 9 | -')).toBe(0)
    expect(sky('chart', '태양: 염소자리 4°02′ | 9하우스 | -')).toBe(0)
    expect(sky('chart', 'Sun: Capricorn 8°02′ | house 9 | -')).toBe(1)
    expect(sky('chart', 'Sun: Cancer 4°02′ | house 9 | -')).toBe(1)
    // One day for one year: 35 days after the birthday.
    expect(sky('progressions now', '35 | Aries 1°00′ | Aquarius 9°40′, house 2')).toBe(0)
    expect(sky('progressions now', '35 | Aries 1°00′ | Aquarius 19°40′, house 2')).toBe(1)
    expect(sky('solar return', '2027 | Ascendant Leo 1°00′, Sun Capricorn house 6')).toBe(0)
    expect(sky('solar return', '2027 | Ascendant Leo 1°00′, Sun Leo house 6')).toBe(1)
  })

  it('a yearly house that is not counted from the rising sign of the chart', () => {
    const needs = [
      need({ table: 'chart', system: 'astro', born }),
      need({ table: 'yearly house', system: 'astro', part: 'today', born }),
    ]
    const of = (row: string) =>
      check(needs, '[CHART] x\nAscendant: Pisces 3°10′ | Midheaven: x', `[YEARLY HOUSE] x\n${row}`)
    expect(of('35 | house 12 | Aquarius | Saturn')).toEqual([])
    expect(of('35 | 12하우스 | 물병자리 | 토성')).toEqual([])
    expect(of('35 | house 12 | Leo | Sun')).toMatchObject([{ table: 'yearly house' }])
  })

  it('goes out of the text: a table that is named as missing must not be there', () => {
    const text = { birth: HEAD, today: `${day('2026-12-26 Sat | 乙亥 | x')}\n\n[MONTHS] x` }
    const gaps = gapsIn([days], text)
    expect(withoutStrange(text, gaps)).toEqual({ birth: HEAD, today: '[MONTHS] x' })
    expect(missingOf(gaps)).toEqual([{ table: 'days' }])
    expect(withoutStrange(text, [])).toBe(text)
  })

  it('nothing is said where the text cannot tell', () => {
    const transits = need({ table: 'transits', system: 'astro', born })
    expect(check([transits], '[TRANSITS] x\nJupiter: Sun square 2026-12-27')).toEqual([])
    expect(check([{ ...days, born: undefined }], '', '[DAYS] x\n2026-12-26 Sat | 乙亥')).toEqual([])
  })
})

describe('what is known to be missing', () => {
  const known = missingOf([
    gap({ table: 'transits', who: 'A' }),
    gap({ table: 'days', rows: ['1', '2'] }),
  ])
  it('is not a damaged copy; anything more is', () => {
    expect(known).toEqual([
      { table: 'transits', who: 'A' },
      { table: 'days', rows: ['1', '2'] },
    ])
    const old = [
      gap({ table: 'transits', who: 'A' }),
      gap({ table: 'transits', who: 'A', rows: ['Mars'] }),
      gap({ table: 'days', rows: ['2'] }),
    ]
    const more = [
      gap({ table: 'transits', who: 'B' }),
      gap({ table: 'days' }),
      gap({ table: 'days', rows: ['2', '3'] }),
    ]
    expect(newGaps([...old, ...more], known)).toEqual(more)
    expect(newGaps(more)).toEqual(more)
  })
})

describe('the line beside the question', () => {
  it('nothing missing, no line', () => {
    expect(missingNote([], 'en')).toBe('')
  })

  it('names the tables, whose they are, the rows and the time asked about', () => {
    const missing = [
      ...missingOf([gap({ table: 'transits', who: 'A' }), gap({ table: 'years', rows: ['2031'] })]),
      ...missingOf([gap({ table: 'days', rows: ['1', '2', '3', '4', '5'] })], true),
      ASKED_ROWS,
    ]
    expect(missingNote(missing, 'en')).toBe(
      '[Data note] Could not be calculated this time: {A}: TRANSITS; YEARS (rows 2031); ' +
        'DAYS (for the time asked about, rows 1 … 5); the rows for the time asked about. ' +
        'Say nothing from it and never guess it. If the question needs it, say in one short ' +
        'sentence that this part could not be calculated just now.\n\n'
    )
    expect(missingNote(missing, 'ko')).toBe(
      '[데이터 안내] 이번에 계산하지 못한 자료: {A}: 트랜짓; 세운 (2031 줄); ' +
        '일진 (물어본 때, 1 … 5 줄); 물어본 때의 줄. ' +
        '여기서 나온 것처럼 말하지 말고 짐작하지도 말 것. 질문에 꼭 필요하면 그 부분은 지금 ' +
        '계산하지 못했다고 한 문장으로 짧게 말할 것.\n\n'
    )
  })
})
