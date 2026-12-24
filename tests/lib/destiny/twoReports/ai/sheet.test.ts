/** The tables and small rules of the fact sheet that need no planets. */
import { describe, expect, it } from 'vitest'
import { birthDayText } from '@/lib/destiny/twoReports/ai/sheet/chart'
import { easterOf, holidaysOf } from '@/lib/destiny/twoReports/ai/sheet/holidays'
import { between } from '@/lib/destiny/twoReports/ai/sheet/letters'
import { finish, listOf, penOf, section } from '@/lib/destiny/twoReports/ai/sheet/pen'
import * as words from '@/lib/destiny/twoReports/ai/sheet/words'
import type { AiLang } from '@/lib/destiny/twoReports/ai/types'
import { findWords } from '@/lib/destiny/twoReports/ai/words'

const STEMS = [...'甲乙丙丁戊己庚辛壬癸']
const BRANCHES = [...'子丑寅卯辰巳午未申酉戌亥']
const PILLARS = Array.from({ length: 60 }, (_, i) => STEMS[i % 10] + BRANCHES[i % 12])
const LANGS: readonly AiLang[] = ['en', 'ko']

/** Every pair of texts in a table, however deep. */
function pairsIn(value: unknown): Array<Record<AiLang, string>> {
  if (!value || typeof value !== 'object') return []
  const x = value as Record<string, unknown>
  if (typeof x.en === 'string' && typeof x.ko === 'string') return [x as Record<AiLang, string>]
  return Object.values(x).flatMap(pairsIn)
}

const wordFaults = (text: string, lang: AiLang) =>
  findWords(text, lang, true, (from, to) => [text.slice(0, from), text.slice(to)]).map(
    (x) => `${x.words}: ${text}`
  )

describe('two letters side by side', () => {
  it('the Goat with every animal, as the old tables have it', () => {
    const how = Object.fromEntries(BRANCHES.map((x) => [x, between('未', x)]))
    expect(how).toEqual({
      子: 'rub',
      丑: 'clash',
      寅: null,
      卯: 'three',
      辰: null,
      巳: null,
      午: 'pair',
      未: null,
      申: null,
      酉: null,
      戌: 'rub',
      // The Rabbit has to be there for these two to count.
      亥: null,
    })
  })
  it('gives the same answer from both sides, and upper letters never meet animals', () => {
    for (const x of BRANCHES) for (const y of BRANCHES) expect(between(x, y)).toBe(between(y, x))
    for (const x of STEMS) for (const y of STEMS) expect(between(x, y)).toBe(between(y, x))
    expect(between('丁', '壬')).toBe('pair')
    expect(between('丁', '癸')).toBe('clash')
    expect(between('丁', '甲')).toBeNull()
  })
})

describe('words of the sheet', () => {
  it.each(LANGS)('the text of all sixty birth days has no word we do not use, %s', (lang) => {
    const found = PILLARS.flatMap((pillar) =>
      Object.values(birthDayText(pillar, lang)).flatMap((text) => [
        ...wordFaults(text, lang),
        ...(text.trim() ? [] : [`${pillar} is empty`]),
      ])
    )
    expect(found).toEqual([])
  })
  it.each(LANGS)('the tables of words are clean too, %s', (lang) => {
    const texts = pairsIn(words).map((x) => x[lang])
    expect(texts.length).toBeGreaterThan(100)
    expect(texts.flatMap((x) => wordFaults(x, lang))).toEqual([])
    expect(texts.filter((x) => !x.trim())).toEqual([])
  })
})

describe('days everybody knows', () => {
  it('Easter follows the moon', () => {
    expect([2025, 2026, 2027, 2028, 2029, 2030].map(easterOf)).toEqual([
      '2025-04-20',
      '2026-04-05',
      '2027-03-28',
      '2028-04-16',
      '2029-04-01',
      '2030-04-21',
    ])
  })
  it('holidays of the United States with their moving weekdays', () => {
    const days = holidaysOf(2027, 'en').map((h) => h.date)
    for (const date of [
      '2027-01-18',
      '2027-02-15',
      '2027-05-09',
      '2027-05-31',
      '2027-06-20',
      '2027-07-05',
      '2027-09-06',
      '2027-10-11',
      '2027-11-25',
      '2027-11-26',
    ])
      expect(days).toContain(date)
  })
  it('Korean holidays with the two that follow the moon', () => {
    const names = new Map(holidaysOf(2027, 'ko').map((h) => [h.date, h.name]))
    expect(names.get('2027-02-07')).toBe('설날')
    expect(names.get('2027-09-15')).toBe('추석')
    expect(names.get('2027-05-13')).toBe('부처님오신날')
  })
})

describe('the pen', () => {
  const en = penOf('en', 2027)
  const ko = penOf('ko', 2027)

  it('writes a date with its weekday, and with its year when it is another one', () => {
    const { text, days, past } = finish(
      section('Days', [`${en.day('2027-03-09')} and ${en.short('2028-02-28')}`]),
      en
    )
    expect(text).toBe('## Days\n- Tue, Mar 9 and Feb 28, 2028.\n')
    expect(days).toEqual(['2027-03-09'])
    expect(past).toEqual(['2028-02-28'])
    expect(finish([ko.day('2027-03-09'), ko.short('2026-02-28')], ko).text).toBe(
      '3월 9일(화)\n2026년 2월 28일\n'
    )
  })
  it('cuts a stretch at both ends of the year', () => {
    const line = en.range({ from: '2026-12-20', to: '2027-01-04' })
    expect(finish([line], en).text).toBe('Jan 1 to Jan 4\n')
  })
  it('starts a sentence with a capital letter and ends it once', () => {
    expect(finish(section('x', ['one. two..', 'three!']), en).text).toBe(
      '## x\n- One. Two.\n- Three!\n'
    )
  })
  it('joins words the way the language does', () => {
    expect(listOf(['a', 'b'], en)).toBe('a and b')
    expect(listOf(['a', 'b', 'c'], en)).toBe('a, b and c')
    expect(listOf(['a', 'b', 'c'], ko)).toBe('a, b, c')
  })
})
