/**
 * Says what a word means where the page uses it first, and not again after that.
 *
 * "Saju" is a word most readers of the English report have never seen. The first visible place that
 * says it also says what it is. Korean readers know it, so the Korean text never changes. A folded
 * reason that is opened before that says it, too.
 *
 * Mercury, Venus and Mars come with what they stand for. The tables always say it, and every later
 * place of the same report loses it here, in both languages.
 */
import { MARS_AGAIN } from '../text/why'
import type { Bi, CoupleReport, Pull, Why } from '../types'

const FIRST = /\bsaju\b([.,]?)/

export const explained = (text: string): string =>
  text.replace(FIRST, (_, sign) => `saju, Korean birthday reading${sign || ','}`)

/** What the tables say about a planet, and what is left of it the second time. */
const GLOSSES = [
  { planet: 'Mercury', en: /, the planet of messages,/, ko: /연락의 별(?:인)? (?=수성)/ },
  { planet: 'Venus', en: /, the planet of affection,/, ko: /애정의 별(?:인)? (?=금성)/ },
  { planet: 'Mars', en: /, the planet of temper,/, ko: /욱하는 마음의 별 (?=화성)/ },
] as const

/** Goes through the report from top to bottom, in the order of the page. */
export function explainOnce(report: CoupleReport): CoupleReport {
  return explainSaju(explainPlanets(report))
}

/** The sentences of a reason, without "Why:". */
const afterWhy = ({ en, ko }: Bi): Bi => ({
  en: en.replace(/^Why: /, ''),
  ko: ko.replace(/^근거: /, ''),
})

/** "Mars is in a quick sign for both of you" stands under one line, not under two. */
function notAgain<T extends { why: Why }>(row: T, told: Why | undefined): T {
  if (!told) return row
  const { en, ko } = afterWhy(told.text)
  const { text } = row.why
  if (!text.en.includes(en) || !text.ko.includes(ko)) return row
  const again = { en: text.en.replace(en, MARS_AGAIN[0]), ko: text.ko.replace(ko, MARS_AGAIN[1]) }
  return { ...row, why: { ...row.why, text: again } }
}

function explainPlanets(report: CoupleReport): CoupleReport {
  const told = new Set<string>()
  const short = (text: Bi, now = told): Bi => {
    const again = GLOSSES.filter(({ planet }) => now.has(planet))
    for (const { planet, en } of GLOSSES) if (en.test(text.en)) told.add(planet)
    return again.reduce(
      (left, { en, ko }) => ({ en: left.en.replace(en, ''), ko: left.ko.replace(ko, '') }),
      text
    )
  }
  const reasoned = <T extends { why: Why }>(part: T, now?: Set<string>): T => ({
    ...part,
    why: { ...part.why, text: short(part.why.text, now) },
  })
  const { inShort, pulls, argument, misread, gives, notes } = report
  const lead = reasoned(report.lead)
  const alsoRare = report.alsoRare.map((line) => reasoned(line))
  const answer = inShort && {
    pull: inShort.pull && reasoned(inShort.pull),
    easy: reasoned(inShort.easy),
    work: inShort.work && reasoned(inShort.work),
  }
  /** "What Kayla likes (Venus)" has just said it. */
  if (inShort?.pull) told.add('Venus')
  /** Each reader sees the two cards in another order, so both or neither of them say it. */
  const before = new Set(told)
  const card = (pull: Pull): Pull => ({
    ...reasoned(pull, before),
    missing: pull.missing && short(pull.missing, before),
  })
  return {
    ...report,
    lead,
    alsoRare,
    inShort: answer,
    pulls: pulls && [card(pulls[0]), card(pulls[1])],
    week: report.week.map((row) => reasoned(notAgain(row, answer?.work?.why))),
    argument: argument && { ...argument, starts: reasoned(argument.starts) },
    misread: misread && { ...misread, line: reasoned(misread.line) },
    gives: gives && [reasoned(gives[0]), reasoned(gives[1])],
    notes: notes && reasoned(notes),
  }
}

function explainSaju(report: CoupleReport): CoupleReport {
  let told = false
  let toldInFold = false
  const once = (text: Bi): Bi => {
    if (told || !FIRST.test(text.en)) return text
    told = true
    return { ...text, en: explained(text.en) }
  }
  const reason = (why: Why): Why => {
    const text = once(why.text)
    if (told || toldInFold || !why.how || !FIRST.test(why.how.en)) return { ...why, text }
    toldInFold = true
    return { ...why, text, how: { ...why.how, en: explained(why.how.en) } }
  }
  const line = <T extends { text: Bi; why: Why }>(said: T): T => {
    const text = once(said.text)
    return { ...said, text, why: reason(said.why) }
  }
  const reasoned = <T extends { why: Why }>(part: T): T => ({
    ...part,
    why: reason(part.why),
  })
  const lead = line(report.lead)
  const alsoRare = report.alsoRare.map(line)
  const { pull, easy, work } = report.inShort ?? {}
  const inShort = easy
    ? { pull: pull ? line(pull) : null, easy: line(easy), work: work ? line(work) : null }
    : null
  const pulls = report.pulls && ([reasoned(report.pulls[0]), reasoned(report.pulls[1])] as const)
  const week = report.week.map(line)
  return { ...report, lead, alsoRare, inShort, pulls: pulls && [...pulls], week }
}
