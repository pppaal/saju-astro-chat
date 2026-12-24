/**
 * "Saju" is a word most readers of the English report have never seen. The first visible place of
 * the page that says it also says what it is. After that the word stands alone. Korean readers know
 * it, so the Korean text never changes.
 */
import type { Bi, CoupleReport, Why } from '../types'

const FIRST = /\bsaju\b([.,]?)/

export const explained = (text: string): string =>
  text.replace(FIRST, (_, sign) => `saju, Korean birthday reading${sign || ','}`)

/** Goes through the report from top to bottom, in the order of the page. */
export function explainSaju(report: CoupleReport): CoupleReport {
  let told = false
  const once = (text: Bi): Bi => {
    if (told || !FIRST.test(text.en)) return text
    told = true
    return { ...text, en: explained(text.en) }
  }
  const line = <T extends { text: Bi; why: Why }>(said: T): T => {
    const text = once(said.text)
    return { ...said, text, why: { ...said.why, text: once(said.why.text) } }
  }
  const lead = line(report.lead)
  const pairName = { ...report.pairName, who: once(report.pairName.who) }
  const alsoRare = report.alsoRare.map(line)
  const week = report.week.map(line)
  return { ...report, lead, pairName, alsoRare, week }
}
