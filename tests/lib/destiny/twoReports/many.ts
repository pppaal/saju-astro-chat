/**
 * 320 made-up births, the same in every run, split over four files so that no file takes a minute.
 * Every test shows all of its faults at once.
 */
import { expect, it } from 'vitest'
import {
  buildYearFree,
  buildYearlyReport,
  readYear,
  type ReportFacts,
} from '@/lib/destiny/twoReports'
import {
  inLongBreak,
  monthOf,
  monthSpan,
  overlapDays,
  spanDays,
} from '@/lib/destiny/twoReports/facts/dates'
import { PROP_OF_PLACE } from '@/lib/destiny/twoReports/faceArt'
import { FACES } from '@/lib/destiny/twoReports/text/person'
import { typeset } from '@/lib/destiny/twoReports/compose/typeset'
import * as young from '@/lib/destiny/twoReports/text/young'
import * as youngMore from '@/lib/destiny/twoReports/text/youngMore'
import type { Span, YearlyReport, YearVersion } from '@/lib/destiny/twoReports/types'
import type { YearReportInput } from '@/lib/destiny/yearReport/facts'
import { faultsOf, shared, textsOf } from './check'
import { births, NOW, YEAR } from './people'

const PARTS = 4
const ADULTS = births(20270206, 280)
/** 12 to 19 on January 1: both sides of the age line. */
const TEENS = births(20270207, 40, 2007, 2014)

interface Case {
  who: string
  input: YearReportInput
  facts: ReportFacts
  report: YearlyReport
}
const versionsOf = (c: Case) => Object.values(c.report.versions) as YearVersion[]
const part = <T>(list: readonly T[], n: number) => list.filter((_, i) => i % PARTS === n - 1)

/** The person to meet is "they": nobody told us more. */
const GENDERED = /\b(he|she|him|his|her|hers|himself|herself|man|woman|men|women|guy|girl|boy)\b/i
const GENDERED_KO = /그녀|남자|여자/

/** The fixed ranking, counted again from the facts: which rule does a month deserve? */
function rankingFaults(c: Case): string[] {
  const { facts } = c
  const bad: string[] = []
  for (const v of facts.versions) {
    const used = new Set<unknown>()
    const meetings = new Set(v.windows.map((w) => monthOf(w.day.date)))
    if (meetings.size !== v.windows.length) bad.push(`${c.who} ${v.version}: two days in a month`)
    if (v.version === 'with')
      for (const { day } of v.windows)
        if (facts.touchy.some((t) => t.from <= day.date && day.date <= t.to))
          bad.push(`${c.who}: an evening for two in a touchy month, ${day.date}`)
    const asks = v.path.filter((s) => s.rule === 'ask')
    if (asks.length > 2) bad.push(`${c.who} ${v.version}: ${asks.length} months for asking`)
    let back = false
    let rest = false
    for (const s of v.path) {
      const whole = monthSpan(YEAR, s.month)
      const long = (x: Span, days: number) => overlapDays(x, whole) >= days
      const waits = facts.work.hold.some((h) => long(h, 7) && !used.has(h))
      const returns = facts.returns.some((r) => r.to >= facts.context.today && long(r, 7))
      const heavy = !!facts.heavy?.weeks.some((w) => monthOf(w.date) === s.month)
      const slow = v.slow.some((x) => long(x, 10) && !used.has(x))
      const deserved = meetings.has(s.month)
        ? 'go'
        : s.rule === 'ask'
          ? 'ask'
          : waits
            ? 'wait'
            : returns && !back
              ? 'back'
              : heavy
                ? 'less'
                : slow
                  ? 'slow'
                  : s.rule === 'rest' && !rest
                    ? 'rest'
                    : 'do'
      if (s.rule === 'slow') used.add(s.slow)
      if (s.rule === 'wait') used.add(s.hold)
      if (s.rule === 'back') back = true
      if (s.rule === 'rest') {
        rest = true
        if (s.segment.links.length || s.segment.love.length || s.segment.helper)
          bad.push(`${c.who} ${s.month}: called free, but the month touches the chart`)
      }
      if (s.rule !== deserved)
        bad.push(`${c.who} ${v.version} ${s.month} ${s.rule}, should be ${deserved}`)
    }
  }
  // Being with somebody changes nothing about the weeks for work.
  const work = facts.versions.map((v) =>
    v.path.flatMap((s) => (s.rule === 'ask' ? [`${s.from} ${s.to}`] : [])).join()
  )
  if (new Set(work).size > 1) bad.push(`${c.who}: ${work.join(' | ')}`)
  return bad
}

/** Every description of a face, and the words for what turns with the hour. */
const NEEDS_TIME = [
  ...Object.values(FACES).flatMap((x) => [x.short.en, x.full.en]),
  'rising sign',
  '7th house',
]
/** What may not stand in a report without a birth time. */
function timelessFaults(c: Case): string[] {
  if (c.report.timeKnown) return []
  const bad: string[] = []
  if (c.facts.partner?.west) bad.push(`${c.who}: a face without a birth time`)
  if (c.facts.partner?.place.startsWith('h')) bad.push(`${c.who}: a house without a birth time`)
  if (c.report.timeEdge) bad.push(`${c.who}: ten minutes of a time nobody knows`)
  for (const v of versionsOf(c)) {
    if (v.top.art.kind === 'face' || v.share?.art.kind === 'face') bad.push(`${c.who}: face drawn`)
    if (v.version === 'single' && !v.top.artNote)
      bad.push(`${c.who}: no word about the missing face`)
    const names = v.parts.find((p) => p.id === 'person')?.facts.map((x) => x.name.en) ?? []
    if (names.includes('Face') || names.includes('Work')) bad.push(`${c.who}: ${names.join()}`)
    for (const { where, text } of textsOf({ ...v, sure: null }))
      if (NEEDS_TIME.some((x) => text.en.includes(x))) bad.push(`${c.who} ${where}: ${text.en}`)
  }
  return bad
}

/** The words to say in every row that needs a lesson or a teacher. */
function classWords(x: unknown): string[] {
  if (Array.isArray(x)) return x.flatMap(classWords)
  if (!x || typeof x !== 'object') return []
  if ('inClass' in x) return [typeset((x as unknown as { say: { en: string } }).say.en)]
  return Object.values(x).flatMap(classWords)
}
const IN_CLASS = new Set(classWords([Object.values(young), Object.values(youngMore)]))

/** In the long break nobody is told to talk to a teacher or to do anything at school. */
function breakFaults(c: Case): string[] {
  const v = c.report.versions.young
  if (!v) return []
  const away = c.facts.versions[0].path.filter(inLongBreak).map((s) => s.month)
  const bad = v.months.rows
    .filter((m) => away.includes(m.month) && m.say && IN_CLASS.has(m.say.en))
    .map((m) => `${c.who} ${m.month}: ${m.order.en}`)
  if (/at school (?:June 2|July|Dec)/.test(v.top.headline.en))
    bad.push(`${c.who}: ${v.top.headline.en}`)
  return bad
}

/** Under 19: school, friends and nothing about love. */
function ageFaults(c: Case): string[] {
  const names = Object.keys(c.report.versions).join()
  const age = c.facts.context.ageOnJan1
  if (age >= 19) return names === 'single,with' ? [] : [`${c.who}: ${names} at ${age}`]
  const v = c.report.versions.young
  const bad: string[] = []
  if (names !== 'young' || !v) return [`${c.who}: ${names} at ${age}`]
  if (v.scene || v.share || v.top.button || v.top.date) bad.push(`${c.who}: a meeting at ${age}`)
  if (v.top.art.kind !== 'desk') bad.push(`${c.who}: ${v.top.art.kind} at ${age}`)
  const parts = v.parts.map((p) => p.id).filter((id) => !['work', 'you', 'hard'].includes(id))
  if (parts.length) bad.push(`${c.who}: ${parts.join()} at ${age}`)
  if (v.months.rows.some((m) => m.rule === 'go')) bad.push(`${c.who}: a date at ${age}`)
  if (c.facts.partner || c.facts.versions[0].windows.length)
    bad.push(`${c.who}: partner facts at ${age}`)
  return bad
}

function freeFaults(c: Case): string[] {
  return Object.values(buildYearFree(c.facts)).flatMap((free) =>
    textsOf(free)
      .filter(({ text }) =>
        /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? \d|\d+일/.test(
          `${text.en} / ${text.ko}`
        )
      )
      .map(({ where, text }) => `${c.who} ${where}: ${text.en}`)
  )
}

const MONTH_NAME = {
  en: /January|February|March|April|May|June|July|August|September|October|November|December/g,
  ko: /\d+월/g,
}

/** What the readers of the round before stopped at: two parts of one report against each other. */
function againstItself(c: Case): string[] {
  const bad: string[] = []
  const texts = (v: YearVersion, id: string) => {
    const p = v.parts.find((x) => x.id === id)
    return p ? [p.headline, ...p.lines, ...p.facts.map((f) => f.text)].map((t) => t.en) : []
  }
  for (const v of versionsOf(c)) {
    const who = `${c.who} ${v.version}`
    const facts = c.facts.versions.find((x) => x.version === v.version)
    // A calm year at work may not say that nothing touches it: single months do.
    if (texts(v, 'work').some((t) => /nothing .* touches/i.test(t))) bad.push(`${who}: work`)
    // Every week of "better not" stands on the page with the whole year.
    if (v.version !== 'young')
      for (const h of c.facts.work.hold)
        if (
          h.to >= c.facts.context.today &&
          spanDays(h) >= 7 &&
          ![
            ...v.calendar.marks,
            ...v.calendar.days.map((d) => ({ from: d.date, to: d.to ?? d.date })),
          ].some((m) => m.from <= h.from && h.to <= m.to)
        )
          bad.push(`${who}: better not ${h.from} is missing on the page of the year`)
    // The free page promises the days that the report has.
    const free = buildYearFree(c.facts)[v.version]
    const named = v.version === 'young' ? null : v.scene ? 1 + v.scene.more.length : 0
    if (named !== null && free?.days !== named)
      bad.push(`${who}: ${free?.days} days, ${named} named`)
    if (free?.parts.join() !== v.parts.map((p) => p.id).join()) bad.push(`${who}: parts`)
    // The clothes of the free drawing come from the place. The job is part of what is bought.
    if (
      free?.art.kind === 'face' &&
      c.facts.partner &&
      free.art.prop !== PROP_OF_PLACE[c.facts.partner.place]
    )
      bad.push(`${who}: the free face wears ${free.art.prop}`)
    // The month of the good evening is never named as the touchy one in the next sentence.
    if (free && v.version === 'with')
      for (const lang of ['en', 'ko'] as const)
        for (const [first, next] of [
          [free.headline, free.sentence],
          [v.top.headline, v.top.sentence],
        ] as const)
          for (const month of next?.[lang].match(MONTH_NAME[lang]) ?? [])
            if (first[lang].match(MONTH_NAME[lang])?.includes(month))
              bad.push(`${who}: ${month} is good and touchy: ${next?.en}`)
    // Heavy weeks are weeks, not half a year.
    const heavy = v.calendar.marks.filter((m) => m.tone === 'hard')
    if (heavy.some((m) => spanDays(m) > 9) || heavy.length > 3) bad.push(`${who}: heavy too long`)
    // Lending and earning never share a month.
    const { money } = c.facts
    if (money?.careful && money.good.some((g) => overlapDays(g, money.careful as Span) > 0))
      bad.push(`${who}: money`)
    if (facts?.path.some((s) => s.rule === 'back') && v.parts.some((p) => p.id === 'before'))
      bad.push(`${who}: the person from before twice`)
  }
  return bad
}

/** Runs the whole list of checks over one part of the births. */
export function checkManyBirths(n: number): void {
  const cases: Case[] = []

  it('builds a report for every birth', async () => {
    for (const input of [...part(ADULTS, n), ...part(TEENS, n)]) {
      const facts = await readYear(input, { year: YEAR, now: NOW })
      cases.push({
        who: `${input.birthDate} ${input.birthTime ?? 'no time'} ${input.gender}`,
        input,
        facts,
        report: buildYearlyReport(facts),
      })
    }
    expect(cases).toHaveLength((ADULTS.length + TEENS.length) / PARTS)
  }, 170_000)

  it('has no empty text, no sentence twice, no wrong weekday and no two orders against each other', () => {
    const bad = cases.flatMap((c) =>
      versionsOf(c).flatMap((v) => faultsOf(c.report, v).map((x) => `${c.who} ${v.version}: ${x}`))
    )
    expect(bad).toEqual([])
  })

  it('gives every month the first rule that fits', () => {
    expect(cases.flatMap(rankingFaults)).toEqual([])
  })

  it('has no two parts that disagree', () => {
    expect(cases.flatMap(againstItself)).toEqual([])
  })

  it('claims no face and no place without a birth time', () => {
    expect(cases.some((c) => !c.report.timeKnown)).toBe(true)
    expect(cases.flatMap(timelessFaults)).toEqual([])
  })

  it('says nothing about love under 19', () => {
    expect(cases.some((c) => c.report.versions.young)).toBe(true)
    expect(cases.flatMap(ageFaults)).toEqual([])
  })

  it('sends nobody to school in the long break', () => {
    expect(IN_CLASS.size).toBeGreaterThan(20)
    expect(cases.flatMap(breakFaults)).toEqual([])
  })

  it('puts a day on screen 1 for which saju and the planets agree, when there is one', () => {
    const bad = cases.flatMap((c) =>
      c.facts.versions.flatMap((v) => {
        const top = c.report.versions[v.version]?.top.date
        const strong = v.windows.filter((w) => w.strength === 'strong')
        const first = strong.find((w) => w.day.date >= c.facts.context.today)
        return first && top !== first.day.date ? [`${c.who} ${v.version}: ${top}`] : []
      })
    )
    expect(bad).toEqual([])
  })

  it('calls the person to meet "they"', () => {
    const bad = cases.flatMap((c) =>
      versionsOf(c).flatMap((v) =>
        // "Your chart does not say whether it is a man or a woman" is the one place with both words.
        textsOf({ ...v, sure: null })
          .filter(({ text }) => GENDERED.test(text.en) || GENDERED_KO.test(text.ko))
          .map(({ where, text }) => `${c.who} ${where}: ${text.en} | ${text.ko}`)
      )
    )
    expect(bad).toEqual([])
  })

  it('names the month in the free part and never the day', () => {
    expect(cases.flatMap(freeFaults)).toEqual([])
  })

  // Measured on all pairs, not promised in the texts: two people born on a day of the same animal
  // have the same partner seat and so the same rule about it.
  it.each(['single', 'with', 'young'] as const)(
    'shares little text between two people: %s',
    (id) => {
      const list = cases.flatMap((c) => c.report.versions[id] ?? [])
      for (const lang of ['en', 'ko'] as const) {
        const pairs = list.flatMap((a, i) => list.slice(i + 1).map((z) => shared(a, z, lang)))
        pairs.sort((a, z) => a - z)
        const half = pairs[Math.floor(pairs.length / 2)]
        const many = pairs.filter((x) => x > 0.25).length / pairs.length
        expect(half, `${id} ${lang}: half of the pairs`).toBeLessThan(id === 'young' ? 0.21 : 0.15)
        expect(many, `${id} ${lang}: pairs over a quarter`).toBeLessThan(
          id === 'young' ? 0.15 : 0.03
        )
      }
    }
  )
}
