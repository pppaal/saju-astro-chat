/**
 * Five hundred made-up pairs. Whoever the two are, the report is whole, true to their birthdays, free
 * of contradictions, and mostly its own.
 *
 * @vitest-environment node
 */
import { beforeAll, expect, it, vi } from 'vitest'

vi.unmock('swisseph')
vi.unmock('@/lib/astrology/foundation/ephe')
/** Some of these read the sky at every hour of a day, and a busy machine takes its time for that. */
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 })
import { buildCoupleReport } from '@/lib/compatibility/coupleReport'
import type {
  CoupleKind,
  CoupleReport,
  CoupleReportInput,
  SharedDates,
  Why,
} from '@/lib/compatibility/coupleReport/types'
import { OUR_RULES } from '@/lib/compatibility/coupleReport/text/fixed'
import { ARGUE_SCENES } from '@/lib/compatibility/coupleReport/text/argue'
import { readCouple, type Couple } from '@/lib/compatibility/coupleReport/write/couple'
import { writeDates } from '@/lib/compatibility/coupleReport/write/dates'
import { describeRealEphemeris } from '../../../helpers/realEphemeris'
import { disagreements, whoActs } from './acting'
import { notTrueAllDay } from './allDay'
import {
  faultsInDates,
  faultsInWords,
  notForTheYoung,
  saidTwice,
  sharedSentences,
  untrueReasons,
  wrongCapitals,
} from './checks'
import { madeUpMarks } from './marks'
import { dice, inputOf, OPTIONS, randomPair } from './people'
import { allOf, datesOf } from './texts'

type Pairs = Parameters<typeof randomPair>[1] & { kind: CoupleKind; count: number }
const GROUPS = {
  dating: { kind: 'dating', count: 90 },
  married: { kind: 'married', count: 70 },
  friends: { kind: 'friends', count: 70 },
  'a crush': { kind: 'crush', count: 50 },
  'dating without birth times': { kind: 'dating', count: 60, times: 'none' },
  'friends with one birth time': { kind: 'friends', count: 40, times: 'first' },
  'married without cities': { kind: 'married', count: 40, cities: false },
  'two under 18': { kind: 'dating', count: 40, ages: 'minors' },
  'one under 18': { kind: 'friends', count: 40, ages: 'mixed' },
} as const satisfies Record<string, Pairs>
type Group = keyof typeof GROUPS

interface Made {
  group: Group
  input: CoupleReportInput
  couple: Couple
  report: CoupleReport
  dates: SharedDates
}
const made: Made[] = []
const of = (group: Group) => made.filter((one) => one.group === group)
/** All faults with the pair they belong to, so a failure says what to look at. */
const everywhere = (check: (one: Made) => string[], from = made) =>
  from.flatMap((one, i) => check(one).map((fault) => `${one.group} ${i}: ${fault}`))

const FROM = '2026-12-24'
const TO = '2027-02-17'

/** The dates from made-up marks: the real ones take seconds a pair. */
function madeUpDates(input: CoupleReportInput, seed: number): SharedDates {
  const next = dice(seed)
  const marks = [madeUpMarks(next, FROM, TO), madeUpMarks(next, FROM, TO)] as const
  const { timeZone } = OPTIONS
  const couple = readCouple(input, OPTIONS)
  return writeDates(couple, { today: '2026-12-23', from: FROM, to: TO, timeZone, marks })
}

beforeAll(async () => {
  for (const [group, { kind, count, ...options }] of Object.entries(GROUPS)) {
    for (let i = 0; i < count; i++) {
      const input = inputOf(kind, randomPair(i, options))
      const couple = readCouple(input, OPTIONS)
      const report = await buildCoupleReport(input, OPTIONS)
      made.push({ group: group as Group, input, couple, report, dates: madeUpDates(input, i) })
    }
  }
})

describeRealEphemeris('five hundred reports', () => {
  it('have no gap, no forbidden word, no romance among friends and no long sentence', () => {
    expect(made).toHaveLength(500)
    expect(everywhere(({ report, dates }) => faultsInWords({ ...report, dates }))).toEqual([])
  })

  it('name only signs, animals and hours that are really theirs', () => {
    expect(
      everywhere(({ couple, report, dates }) =>
        untrueReasons(couple, [...allOf(report), ...datesOf(dates)])
      )
    ).toEqual([])
  })

  it('say nothing twice', () => {
    expect(everywhere(({ report, dates }) => saidTwice({ ...report, dates }))).toEqual([])
  })

  it('never show one of the two as quicker in one place and slower in another', () => {
    expect(everywhere(({ report }) => disagreements(report))).toEqual([])
    // With a changed table the check could go blind, so it has to find such scenes at all.
    const seen = made.filter(({ report }) => whoActs(report).length > 1)
    expect(seen.length).toBeGreaterThan(50)
    const arguing = made.filter(({ report }) =>
      whoActs(report).some(({ about }) => about === 'arguing')
    )
    expect(arguing.length).toBeGreaterThan(25)
  })

  it('say only what is true at every hour when a birth time is missing', () => {
    const open = [...of('dating without birth times'), ...of('friends with one birth time')]
    expect(everywhere(({ input, report }) => notTrueAllDay(input, report), open)).toEqual([])
  })

  it('say which readings are our own once, at the end, and never under a line', () => {
    const own = /\bours\b|our (own )?rule|저희(가 만든)? 규칙|저희가 (읽|정)/i
    const reasons: Why[] = []
    const collect = (part: unknown): void => {
      if (!part || typeof part !== 'object') return
      if ('ours' in part && 'text' in part) reasons.push(part as Why)
      Object.values(part).forEach(collect)
    }
    for (const { report, dates } of made) collect([report, dates])
    expect(reasons.some(({ ours }) => ours)).toBe(true)
    const lines = reasons.flatMap(({ text, how }) => [text.en, text.ko, how?.en, how?.ko])
    expect(lines.filter((line) => line && own.test(line))).toEqual([])
    for (const { report } of made) {
      const [en, ko] = OUR_RULES[report.form === 'crush' ? 'crush' : 'two']
      expect(report.basis.ourRules[0]).toEqual({ en, ko })
      expect(report.basis.ourRules.length).toBeLessThanOrEqual(2)
    }
  })

  it('never name a month without its year', () => {
    expect(
      everywhere(({ dates }) =>
        (dates.months?.items ?? []).flatMap(({ label: { en, ko } }) =>
          /202\d/.test(en) && /202\d년/.test(ko) ? [] : [en]
        )
      )
    ).toEqual([])
  })

  it('read the same, whoever of the two fills in the form', async () => {
    /** What the visitor sends or asks is about the other one, and only that may differ. */
    const story = ({ you, picture, messages, ask, ...rest }: CoupleReport) => {
      expect([you, picture, messages, ask]).not.toContain(undefined)
      return JSON.stringify(rest)
    }
    const other: string[] = []
    for (const { group, input, report } of made) {
      if (report.form === 'crush') continue
      const [first, second] = input.people
      const back = await buildCoupleReport({ ...input, people: [second, first] }, OPTIONS)
      if (story(back) !== story(report)) other.push(`${group} | ${report.lead.text.en}`)
    }
    expect(other).toEqual([])
  })

  it('are about friendship only when somebody is under 18, whatever was tapped', () => {
    const young = [...of('two under 18'), ...of('one under 18')]
    for (const { report } of young) {
      expect(report).toMatchObject({ kind: 'friends', form: 'friends', under18: true, ask: null })
      expect(report.basis.ageNote).not.toBeNull()
    }
    const quiet = [...young, ...of('friends'), ...of('friends with one birth time')]
    const romantic = ({ report: { lead, alsoRare } }: Made) =>
      [lead, ...alsoRare].map(({ id }) => id).filter((id) => /venus-mars/i.test(id))
    expect(everywhere(romantic, quiet)).toEqual([])
    expect(everywhere(({ report, dates }) => notForTheYoung({ ...report, dates }), young)).toEqual(
      []
    )
  })

  it('never put the name of a crush into a picture, a message or a link', () => {
    const names = ({ input, report }: Made) =>
      [...Object.entries(report.picture), ...Object.entries(report.messages)]
        .filter(([, value]) => JSON.stringify(value ?? '').includes(input.people[1].name!))
        .map(([part]) => part)
    expect(everywhere(names, of('a crush'))).toEqual([])
  })

  it('have a line of the argument as a picture that a stranger gets, without a name or a digit', () => {
    const alone = new Set(
      Object.values(ARGUE_SCENES)
        .flat()
        .flatMap((scene) => (scene.alone ? [scene.says[0]] : []))
    )
    for (const { group, report } of made) {
      const { argument, picture, people, under18, week } = report
      const shown = picture.argument
      if (!argument || under18) {
        expect(shown, group).toBeNull()
        continue
      }
      const [first, second] = argument.turns
      expect(shown).toEqual(alone.has(first.says.en) ? first : second)
      const { says, hears } = shown!
      const words = [says.en, says.ko, hears.en, hears.ko].join(' ')
      expect(words).not.toMatch(/\d/)
      for (const { name } of people) if (name) expect(words).not.toContain(name)
      // The ticks in a link have room for six lines.
      expect(week.length + 1).toBeLessThanOrEqual(6)
    }
  })

  it('go through one argument from the first word to the last', () => {
    for (const { report } of made) {
      if (!report.argument) continue
      const { turns, end } = report.argument
      expect(turns[0].speaker).not.toBe(turns[1].speaker)
      // Whoever overheard the first sentence is the one who can end it.
      expect(end.speaker).toBe(turns[1].speaker)
    }
  })

  it('let nobody start an argument with what the reason says that person never does', () => {
    let seen = 0
    for (const { report, couple } of made) {
      const [, , sign, index] = report.argument?.starts.id.split('.') ?? []
      if (!sign) continue
      const scene = ARGUE_SCENES[sign as keyof typeof ARGUE_SCENES][Number(index)]
      const signs = couple.people.map(({ sky }) => sky.Mars.sign)
      const upset = signs.findIndex((one) => one === sign)
      const other = signs[0] === signs[1] ? signs[0] : signs[1 - upset]
      if (scene.unlike?.includes(other)) seen += 1
    }
    expect(seen).toBe(0)
  })

  it('call somebody asleep only when the other one has the hours after nine', () => {
    const asleep = (words: string) =>
      /asleep since|was asleep by|has been asleep|stopped answering an hour ago|asleep with the phone/.test(
        words
      )
    let seen = 0
    for (const { report, couple } of made) {
      const hours = report.week?.find(({ title }) => /hours|evenings|mornings/.test(title.en))
      if (!hours || !asleep(hours.text.en)) continue
      seen += 1
      const animals = couple.people.map(({ animal }) => animal)
      expect(animals.some((animal) => ['pig', 'rat', 'ox'].includes(animal))).toBe(true)
    }
    expect(seen).toBeGreaterThan(10)
  })

  it('tell once who gets up first', () => {
    const starts = made.filter(({ report }) =>
      report.inShort?.work?.id.startsWith('short.work.start.')
    )
    expect(starts.length).toBeGreaterThan(20)
    for (const { report } of starts) {
      expect(report.week!.some(({ id }) => id.startsWith('week.start.'))).toBe(false)
    }
  })

  it('speak of two people without names as of anybody else', async () => {
    const faults: string[] = []
    for (let i = 0; i < 80; i++) {
      const kind = (['dating', 'married', 'friends', 'crush'] as const)[i % 4]
      const pair = randomPair(i, { times: i % 3 ? 'both' : 'none', cities: i % 5 !== 0 })
      const input = inputOf(kind, [
        { ...pair[0], name: i % 8 > 3 ? pair[0].name : null },
        { ...pair[1], name: null },
      ])
      const report = { ...(await buildCoupleReport(input, OPTIONS)), dates: madeUpDates(input, i) }
      const texts = allOf(report)
      faults.push(
        ...[...faultsInWords(report), ...wrongCapitals(report, texts), ...saidTwice(report)].map(
          (fault) => `${kind} ${i}: ${fault}`
        )
      )
    }
    expect(faults).toEqual([])
  })

  it('name days in order, with the right weekday, and never one as good and hard', () => {
    expect(everywhere(({ dates }) => faultsInDates(dates))).toEqual([])
  })

  it('are mostly their own: two strangers share less than a quarter of their sentences', () => {
    for (const group of Object.keys(GROUPS) as Group[]) {
      const shared = sharedSentences(of(group).map(({ report }) => report))
      // What keeps a crush safe is said to everybody.
      expect(shared, group).toBeLessThan(group === 'a crush' ? 45 : 25)
    }
  })
})
