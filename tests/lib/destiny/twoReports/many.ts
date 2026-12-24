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
import { inLongBreak, monthOf, monthSpan, overlapDays } from '@/lib/destiny/twoReports/facts/dates'
import { FACES } from '@/lib/destiny/twoReports/text/person'
import { typeset } from '@/lib/destiny/twoReports/compose/typeset'
import * as young from '@/lib/destiny/twoReports/text/young'
import * as youngMore from '@/lib/destiny/twoReports/text/youngMore'
import type { YearlyReport, YearVersion } from '@/lib/destiny/twoReports/types'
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
    const calm = (date: string) =>
      v.version !== 'with' || !facts.touchy.some((t) => t.from <= date && date <= t.to)
    const meetings = facts.windows.flatMap((w) => {
      const day = w.days.find((d) => calm(d.date))
      return day ? [day.date] : []
    })
    const asks = v.path.filter((s) => s.rule === 'ask')
    if (asks.length > 2) bad.push(`${c.who} ${v.version}: ${asks.length} months for asking`)
    for (const s of v.path) {
      const whole = monthSpan(YEAR, s.month)
      const at = `${c.who} ${v.version} ${s.month} ${s.rule}`
      const meets = meetings.some((d) => monthOf(d) === s.month)
      const waits = facts.work.hold.some((h) => overlapDays(h, whole) >= 7)
      const heavy = !!facts.heavy?.exact.some((d) => monthOf(d) === s.month)
      const slow = facts.slow.filter((x) => overlapDays(x, whole) >= 10 && !used.has(x))
      if (s.rule === 'slow') used.add(s.slow)
      const deserved = meets
        ? 'go'
        : s.rule === 'ask'
          ? 'ask'
          : waits
            ? 'wait'
            : heavy
              ? 'less'
              : slow.length
                ? 'slow'
                : 'do'
      if (s.rule !== deserved) bad.push(`${at}, should be ${deserved}`)
    }
  }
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
  if (c.facts.partner || c.facts.windows.length) bad.push(`${c.who}: partner facts at ${age}`)
  return bad
}

function freeFaults(c: Case): string[] {
  return Object.values(buildYearFree(c.facts)).flatMap((free) =>
    textsOf(free)
      .filter(({ text }) =>
        /\b(January|February|March|April|May|June|July|August|September|October|November|December) \d|\d+일/.test(
          `${text.en} ${text.ko}`
        )
      )
      .map(({ where, text }) => `${c.who} ${where}: ${text.en}`)
  )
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
        const strong = v.dates.filter((d) => c.facts.windows[d.window].strength === 'strong')
        const first = strong.find((d) => d.day.date >= c.facts.context.today)
        return first && top !== first.day.date ? [`${c.who} ${v.version}: ${top}`] : []
      })
    )
    expect(bad).toEqual([])
  })

  it('calls the person to meet "they"', () => {
    const bad = cases.flatMap((c) =>
      versionsOf(c).flatMap((v) =>
        textsOf(v)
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
