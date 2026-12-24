/**
 * @vitest-environment node
 *
 * The fact sheet for made-up births with the real planets: nothing in it gives a birth away, the lists that
 * the check uses agree with the text, and nothing is claimed that a missing birth time leaves open.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest'
import type { ReportFacts } from '@/lib/destiny/twoReports'
import type { AiLang, FactSheet } from '@/lib/destiny/twoReports/ai/types'
import type { Answer } from '@/lib/destiny/twoReports/types'
import type { YearReportInput } from '@/lib/destiny/yearReport/facts'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')

const { describeRealEphemeris } = await import('../../../../helpers/realEphemeris')
const { factSheet } = await import('@/lib/destiny/twoReports/ai/sheet')
const { NATAL } = await import('@/lib/destiny/twoReports/ai/sheet/words')
const { findWords } = await import('@/lib/destiny/twoReports/ai/words')
const { readYear } = await import('@/lib/destiny/twoReports')
const { extraPicksOf, picksOf } = await import('@/lib/destiny/twoReports/facts/picks')
const { births, NOW, YEAR } = await import('../people')

const read = (input: YearReportInput) => readYear(input, { year: YEAR, now: NOW })
const LANGS: readonly AiLang[] = ['en', 'ko']
const ANSWERS: readonly Answer[] = ['single', 'with', 'unsaid']

interface Case {
  who: string
  input: YearReportInput
  facts: ReportFacts
  sheet: FactSheet
}

/** "Mar 9" and "3월 9일", never "Mar 90". */
const names = (text: string, date: string, lang: AiLang): boolean => {
  const [, month, day] = date.split('-').map(Number)
  const short = new Date(`${date}T12:00:00Z`).toLocaleString('en-US', {
    month: 'short',
    timeZone: 'UTC',
  })
  const words = lang === 'en' ? `\\b${short} ${day}` : `(?<!\\d)${month}월 ${day}일`
  return new RegExp(`${words}(?!\\d)`).test(text)
}

describeRealEphemeris('the fact sheet of made-up births', () => {
  const cases: Case[] = []

  beforeAll(async () => {
    for (const [i, input] of births(20270211, 18, 1946, 2006).entries()) {
      const facts = await read(input)
      const lang = LANGS[i % 2]
      const answer = ANSWERS[i % 3]
      cases.push({
        who: `${i} ${lang} ${answer} ${input.birthTime ? 'time' : 'no time'}`,
        input,
        facts,
        sheet: factSheet(facts, { answer, lang }),
      })
    }
  }, 170_000)

  /** All faults of all births at once. */
  const none = (faults: (c: Case) => string[]) =>
    expect(cases.flatMap((c) => faults(c).map((x) => `${c.who}: ${x}`))).toEqual([])

  it('gives no birth date, time, place or zone away', () => {
    none(({ input, sheet: { text } }) => {
      const [year, month, day] = input.birthDate.split('-')
      const at = new Date(`${input.birthDate}T12:00:00Z`)
      const long = at.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' })
      const forbidden = [
        input.birthDate,
        `${month}/${day}/${year}`,
        `${long} ${Number(day)}, ${year}`,
        `${long.slice(0, 3)} ${Number(day)}, ${year}`,
        `${year}년 ${Number(month)}월 ${Number(day)}일`,
        String(input.latitude),
        String(input.longitude),
        ...(input.timezone ?? '').split('/'),
        (input.timezone ?? '').replace(/^.*\//, '').replace(/_/g, ' '),
        ...(input.birthTime ? [input.birthTime] : []),
      ].filter(Boolean)
      // Two clock times are allowed: the start of the saju year, and where the day letter of a birth
      // without a time changes.
      const clocks = text.match(/\d{1,2}:\d{2}/g) ?? []
      return [
        ...forbidden.filter((x) => text.includes(x)),
        ...(clocks.length > (input.birthTime ? 1 : 2) ? [`clocks ${clocks}`] : []),
        ...(/\b(?:born in|birthplace|time ?zone|latitude|longitude)\b|출생지|시간대|위도|경도/i.test(
          text
        )
          ? ['a word about the place']
          : []),
      ]
    })
  })

  it('has clean text in one language, of a size the model reads for little money', () => {
    none(({ sheet: { text, lang } }) => [
      ...text
        .split('\n')
        .flatMap((line) =>
          findWords(line, lang, true, (from, to) => [line.slice(0, from), line.slice(to)]).map(
            (x) => `${x.words} in "${line}"`
          )
        ),
      ...(text.match(
        /.{0,30}(?:undefined|null|NaN|\[object|[{}]|\(\)|: \.|, ,|;;|\.\.| [;,.]|  ).{0,30}/g
      ) ?? []),
      ...text.split('\n').filter((x) => /^(?:-|##+)?\s*$/.test(x) && x !== ''),
      // About 2.4 signs of English and 1.4 of Korean to a token: below 15,000 tokens.
      ...(text.length > (lang === 'en' ? 35_500 : 21_000) ? [`${text.length} signs`] : []),
    ])
  })

  it('lists exactly the days the text names', () => {
    none(({ facts, sheet: { text, lang, days, past, good, main, hard, extra } }) => [
      ...days.filter((x) => !names(text, x, lang)).map((x) => `${x} is not in the text`),
      ...days.filter((x) => !x.startsWith(`${YEAR}-`)).map((x) => `${x} is another year`),
      ...past.filter((x) => x.startsWith(`${YEAR}-`)).map((x) => `${x} is no other year`),
      ...good.filter((x) => !days.includes(x)).map((x) => `good day ${x} is not named`),
      ...good.filter((x) => x < facts.context.today).map((x) => `good day ${x} is over`),
      ...(main && !good.includes(main) ? [`first choice ${main} is no good day`] : []),
      ...hard.filter((x) => !days.includes(x.from)).map((x) => `heavy week ${x.from} is not named`),
      ...hard
        .filter((w) => good.some((x) => x >= w.from && x <= w.to))
        .map((w) => `a good day in the heavy week ${w.from}`),
      ...extra.filter((x) => !good.includes(x.date)).map((x) => `${x.date} is no good day`),
      ...[days, past, good]
        .filter((list) => String([...new Set(list)].sort()) !== String(list))
        .map((list) => `not in order: ${list}`),
    ])
  })

  it('takes every day from the one list of the report', () => {
    none(({ facts, sheet: { version, good, main } }) => {
      const v = facts.versions.find((x) => x.version === version)
      if (!v) return ['no such version']
      const picks = picksOf(facts, v)
      const known = [
        ...picks.meet.map((x) => x.day.date),
        ...extraPicksOf(facts, v).map((x) => x.date),
      ]
      return [
        ...good.filter((x) => !known.includes(x)),
        ...known.filter((x) => !good.includes(x)),
        ...(main === (picks.main?.day.date ?? null) ? [] : [`first choice ${main}`]),
      ]
    })
  })

  it('leaves out what needs a birth time, and says so', () => {
    const without = cases.filter((c) => !c.input.birthTime)
    expect(without.length).toBeGreaterThan(1)
    none(({ input, sheet: { text, lang, timeKnown } }) => {
      if (timeKnown !== Boolean(input.birthTime)) return ['timeKnown is wrong']
      if (timeKnown) return []
      const says =
        lang === 'en'
          ? 'No birth time: no rising sign'
          : '태어난 시간을 몰라서 없는 것: 상승 별자리'
      return [
        ...(text.includes(says) ? [] : ['the last part does not say it']),
        ...text
          .split('\n')
          .flatMap((line) =>
            findWords(line, lang, false, (from, to) => [line.slice(0, from), line.slice(to)]).map(
              (x) => `${x.words} in "${line}"`
            )
          ),
        ...(text.match(/\bin your part for\b.*|your letter for your own plans.*/g) ?? []),
      ]
    })
  })

  it('writes a month that is light and short-tempered as both, and names both sides', () => {
    const lines = cases.flatMap(({ sheet: { text, lang } }) =>
      text
        .split('\n')
        .filter((x) => x.startsWith(lang === 'en' ? '- Both in one month' : '- 한 달에 둘 다'))
    )
    expect(lines.length).toBeGreaterThan(5)
    const sides =
      /Light: (.+)\. Short-tempered: (.+)\. Say|가벼운 쪽: (.+)\. 예민한 쪽: (.+)\. 어느/
    expect(lines.filter((x) => !sides.test(x))).toEqual([])
  })

  it('gives a couple days for the two of them and for a talk, and nobody new', () => {
    const couples = cases.filter((c) => c.sheet.version === 'with')
    expect(couples.length).toBeGreaterThan(3)
    for (const { sheet } of couples)
      expect(sheet.text).toMatch(/nobody new is to be met|새로 만날 사람은 없음/)
    for (const { sheet } of cases.filter((c) => c.sheet.version !== 'with'))
      expect(sheet.text).not.toMatch(/nobody new is to be met|새로 만날 사람은 없음/)
  })

  it('is pure: the same facts give the same sheet and stay as they were', () => {
    const { facts, sheet, input } = cases[0]
    expect(input.birthDate).toBeTruthy()
    const before = JSON.stringify(facts.versions)
    expect(factSheet(facts, { answer: ANSWERS[0], lang: LANGS[0] })).toEqual(sheet)
    expect(JSON.stringify(facts.versions)).toBe(before)
  })

  it('names an eclipse at a quarter circle, on a point and opposite it by its real angle', () => {
    const c = cases.find((x) => x.input.birthTime) as Case
    const text = (angle: 'conjunction' | 'square' | 'opposition', lang: AiLang) =>
      factSheet(
        {
          ...c.facts,
          eclipses: [
            {
              date: '2027-08-02',
              type: 'solar',
              house: 9,
              touches: [{ point: 'Saturn', angle, orb: 0.4, varies: false }],
            },
          ],
        },
        { answer: 'single', lang }
      )
        .text.split('\n')
        .filter((x) => x.includes(lang === 'en' ? 'solar eclipse' : '일식'))
        .join('\n')
    const point = NATAL.Saturn.en
    expect(text('conjunction', 'en')).toContain(`exactly on ${point}`)
    expect(text('square', 'en')).toContain(`at a hard angle to ${point}`)
    expect(text('opposition', 'en')).toContain(`directly opposite ${point}`)
    expect(text('square', 'en')).not.toMatch(/exactly on|directly opposite|close to|near your/)
    expect(text('conjunction', 'ko')).toContain('겹치는 자리')
    expect(text('square', 'ko')).toContain('부딪히는 각도')
    expect(text('opposition', 'ko')).toContain('정반대 자리')
  })
})

describe('a reader under 19', () => {
  it('gets no sheet', () => {
    const facts = { context: { minor: true }, versions: [] } as unknown as ReportFacts
    expect(() => factSheet(facts, { answer: 'single', lang: 'en' })).toThrow('under 19')
  })
})
