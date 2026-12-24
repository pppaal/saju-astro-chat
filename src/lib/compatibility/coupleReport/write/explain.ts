/**
 * "Saju" is a word most readers of the English report have never seen. The first visible place of
 * the page that says it also says what it is. After that the word stands alone. Korean readers know
 * it, so the Korean text never changes. A folded reason that is opened before that says it, too.
 */
import type { Bi, CoupleReport, Why } from '../types'

const FIRST = /\bsaju\b([.,]?)/

export const explained = (text: string): string =>
  text.replace(FIRST, (_, sign) => `saju, Korean birthday reading${sign || ','}`)

/** Goes through the report from top to bottom, in the order of the page. */
export function explainSaju(report: CoupleReport): CoupleReport {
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
  const inShort = report.inShort && reasoned(report.inShort)
  const pulls = report.pulls && ([reasoned(report.pulls[0]), reasoned(report.pulls[1])] as const)
  const week = report.week.map(line)
  return { ...report, lead, alsoRare, inShort, pulls: pulls && [...pulls], week }
}
