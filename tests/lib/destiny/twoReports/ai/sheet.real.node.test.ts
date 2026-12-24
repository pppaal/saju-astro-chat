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
const { finish, penOf } = await import('@/lib/destiny/twoReports/ai/sheet/pen')
const { findWords } = await import('@/lib/destiny/twoReports/ai/words')
const { readYear } = await import('@/lib/destiny/twoReports')
const { extraPicksOf, picksOf } = await import('@/lib/destiny/twoReports/facts/picks')
const { births, NOW, YEAR } = await import('../people')

const read = (input: YearReportInput) => readYear(input, { year: YEAR, now: NOW })
const LANGS: readonly AiLang[] = ['en', 'ko']
const ANSWERS: readonly Answer[] = ['single', 'with', 'unsaid']
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')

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
      // One clock time is allowed, to the half hour: where the day letter of a birth without a time changes.
      const clocks = text.match(/\d{1,2}:\d{2}/g) ?? []
      return [
        ...forbidden.filter((x) => text.includes(x)),
        ...(clocks.length > (input.birthTime ? 0 : 1) ? [`clocks ${clocks}`] : []),
        ...clocks.filter((x) => !/:(?:00|30)$/.test(x)).map((x) => `exact clock ${x}`),
        ...(/\b(?:born in|birthplace|time ?zone|latitude|longitude)\b|출생지|시간대|위도|경도/i.test(
          text
        )
          ? ['a word about the place']
          : []),
      ]
    })
  })

  it('never says that Jupiter leaves the career point alone in a year in which it touches it', () => {
    // Only a stay exactly on the point counts as a sign to move, a tense or an easy angle does not.
    none(({ facts, sheet: { text, lang } }) => {
      const why =
        text.split('\n').find((x) => /Why: |이유: /.test(x) && /change|옮길까/.test(x)) ?? ''
      const denied = lang === 'en' ? /Jupiter does not meet/ : /목성이 [^;]*만나지 않/
      const met = facts.context?.astro.transits.some(
        ({ body, target }) => body === 'Jupiter' && target === 'MC'
      )
      return met && denied.test(why) ? [`"${why.match(denied)}" beside a real meeting`] : []
    })
  })

  it('never says on which day the birthday is', () => {
    const EN = /\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]* \d/
    none(({ sheet: { text, lang } }) => {
      const word = lang === 'en' ? /birthday/ : /생일/
      const date = lang === 'en' ? EN : /\d+월/
      return [
        // The word may stand in the sheet, a date next to it may not.
        ...text
          .split(/[\n;.()]| and /)
          .filter((x) => word.test(x) && date.test(x.replace('1월 1일에 만', '')))
          .map((x) => `a date beside the birthday: "${x}"`),
        ...(text.match(lang === 'en' ? /turns? \d+ on.*/g : /(?<!1월 1일)에 만 \d+세.*/g) ?? []),
        // The Sun comes back to its place on the birthday, and stands at an angle to it on known days.
        ...(text.match(
          lang === 'en'
            ? /\bthe Sun (?:exactly on|at a \w+ angle to|directly opposite) your Sun\b/gi
            : /태양이 태어날 때의 태양\([^)]*\)과/g
        ) ?? []),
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

  it('names no love weeks that reach into a week to keep light', () => {
    none(({ facts, sheet: { text, version, lang } }) => {
      const v = facts.versions.find((x) => x.version === version)
      if (!v) return ['no such version']
      const closed = [...(facts.heavy?.weeks ?? []), ...(version === 'with' ? facts.touchy : [])]
      const pen = penOf(lang, YEAR)
      return picksOf(facts, v).meet.flatMap(({ day, weeks }) => {
        const words = finish([pen.range(weeks)], pen).text.trim()
        return [
          ...(weeks.from <= day.date && day.date <= weeks.to ? [] : [`${day.date} outside`]),
          ...closed
            .filter((x) => x.from <= weeks.to && x.to >= weeks.from)
            .map((x) => `${weeks.from} to ${weeks.to} reaches into ${x.from}`),
          ...(text.includes(lang === 'en' ? `Why these weeks (${words};` : `그 무렵(${words};`)
            ? []
            : [`other weeks for ${day.date}`]),
        ]
      })
    })
  })

  it('gives every stretch to ask a reason that helps', () => {
    const lines = cases.flatMap(({ who, sheet: { text } }) =>
      text
        .split('\n')
        .filter((x) => /^- (?:Good weeks to ask|부탁하기 좋은 때): /.test(x))
        .map((x) => `${who}: ${x.split(' = ')[1]}`)
    )
    expect(lines.length).toBeGreaterThan(20)
    expect(lines.filter((x) => /undefined|: \.?$/.test(x))).toEqual([])
    expect(lines.filter((x) => /pressure|deadline|compete|압박|마감|경쟁/.test(x))).toEqual([])
  })

  it('names nothing hard on a good day', () => {
    const HARD_WORDS = {
      en: /short temper|it takes effort|change without notice|exactly on .* = (?:duties|push|unclear|one matter)/,
      ko: /급한 성미|힘이 듦|예고 없는 변화|정확히 겹침 = (?:책임|밀어붙이기|흐릿한|한 가지 일)/,
    }
    none(({ sheet: { text, lang, good } }) => {
      const pen = penOf(lang, YEAR)
      const starts = good.map((x) => `- ${finish([pen.day(x)], pen).text.trim()}: `)
      return text
        .split('\n')
        .filter((x) => starts.some((y) => x.startsWith(y)) && HARD_WORDS[lang].test(x))
    })
  })

  it('says of two letters that pair and rub both things in one breath', () => {
    none(({ sheet: { text, lang } }) =>
      lang === 'ko'
        ? []
        : text.split('\n').filter((line) => {
            const easy = [...line.matchAll(/(\w+) (?:pairs with|gets along with) (\w+),/g)]
            const hard = [...line.matchAll(/(\w+) rubs against (\w+),/g)]
            return easy.some((x) => hard.some((y) => x[1] === y[1] && x[2] === y[2]))
          })
    )
  })

  it('says the same of the same two letters once in a line', () => {
    none(({ sheet: { text } }) =>
      text.split('\n').filter((line) => {
        const said = [
          ...line.matchAll(
            /(\w+) (?:pairs with|gets along with|stands opposite) (\w+), your letter/g
          ),
          ...line.matchAll(
            /([가-힣]+)[과와] ([가-힣]+)\([^)]*자리\): (?:옛날|사이가|서로 정반대)/g
          ),
        ].map((x) => `${x[1]} ${x[2]}`)
        return new Set(said).size < said.length
      })
    )
  })

  it('says which weeks count when Mercury goes backward inside the best weeks for money', () => {
    const lines = cases.flatMap(({ sheet: { text } }) =>
      text
        .split('\n')
        .filter((x) => /^- (?:Best weeks for money matters|돈 일을 하기 가장 좋은 때): /.test(x))
    )
    expect(lines.some((x) => /Mercury goes backward|수성 역행/.test(x))).toBe(true)
  })

  it('tells the hard days once: a tight week that reaches into a turn is part of it', () => {
    const DAY = { en: /([A-Z][a-z]{2}) (\d+)/g, ko: /(\d+)월 (\d+)일/g }
    const stretch = (words: string, lang: AiLang) => {
      const days = [...words.matchAll(DAY[lang])].map(([, month, day]) => {
        const m = lang === 'ko' ? Number(month) : MONTHS.indexOf(month) + 1
        return m * 100 + Number(day)
      })
      return { from: days[0], to: days[days.length - 1] }
    }
    let joined = 0
    none(({ sheet: { text, lang } }) => {
      const order =
        text.split('\n').find((x) => /^- (?:All of it in order|차례대로): /.test(x)) ?? ''
      const hard = order
        .replace(/^[^:]*: |\.$/g, '')
        .split('; ')
        .filter((x) => /turn|tight week|고비|빡빡한 주/.test(x))
      joined += hard.filter((x) => /with the tight week|and a tight week|안에|이자/.test(x)).length
      const all = hard.map((x) => stretch(x.split(/, with|\(그/)[0], lang))
      return [
        ...(all.length ? [] : ['no hard days in the order of the year']),
        ...all.flatMap((x, i) =>
          all
            .slice(i + 1)
            .filter((y) => x.from <= y.to && y.from <= x.to)
            .map((y) => `${x.from} to ${x.to} beside ${y.from} to ${y.to}`)
        ),
      ]
    })
    expect(joined).toBeGreaterThan(3)
  })

  it('never says to sign in weeks to ask in which Mercury goes backward', () => {
    const lines = cases.flatMap(({ sheet: { text } }) =>
      text.split('\n').filter((x) => /^- (?:Good weeks to ask|부탁하기 좋은 때): /.test(x))
    )
    const said = lines.filter((x) => /Mercury goes backward|수성 역행/.test(x))
    expect(said.length).toBeGreaterThan(2)
    expect(said.filter((x) => !/sign before or after|서명은 그 전이나 뒤에/.test(x))).toEqual([])
    // Mercury goes backward June 10 to July 4 in 2027: nobody asks in these weeks without the note.
    expect(lines.filter((x) => /Jun 1[5-9]|6월 1[5-9]일/.test(x) && !said.includes(x))).toEqual([])
  })

  it('knows no job of the reader, and gives a day to ask no reason that puts off', () => {
    const asks = cases.flatMap(({ sheet: { text } }) =>
      text.split('\n').filter((x) => /^- (?:ASK AT WORK|일에서 부탁하기)/.test(x))
    )
    expect(asks.length).toBeGreaterThan(10)
    expect(asks.filter((x) => !/looking for a job|일을 찾는 중/.test(x))).toEqual([])
    expect(asks.filter((x) => !/business of their own|내 가게/.test(x))).toEqual([])
    expect(asks.filter((x) => /pressure|deadline|압박|마감/.test(x))).toEqual([])
  })

  it('names no page the reader may never have seen', () => {
    none(
      ({ sheet: { text } }) =>
        text.match(/.{0,30}(?:free page|무료 페이지|평생 결론).{0,30}/g) ?? []
    )
  })

  it('blames the birth place when only the place is missing', async () => {
    const facts = await read({
      ...cases[0].input,
      birthTime: '10:20',
      birthTimeUnknown: false,
      birthCityUnknown: true,
      latitude: undefined,
      longitude: undefined,
    })
    expect(facts.context.asc).toBeNull()
    for (const lang of LANGS) {
      const { text } = factSheet(facts, { answer: 'single', lang })
      expect(text).not.toMatch(/without a birth time|needs? the birth time|시간을 몰라/i)
      expect(text).toMatch(/without a birth place|태어난 곳을 몰라/i)
    }
  }, 30_000)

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
