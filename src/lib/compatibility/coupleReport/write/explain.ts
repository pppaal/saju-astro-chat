/**
 * "Saju" is a word most readers of the English report have never seen. The first place of the first
 * screen that says it also says what it is: the reason under the headline, else the line about the
 * two pictures. After that the word stands alone. Korean readers know it.
 */
import type { CoupleReport } from '../types'

const FIRST = /\bsaju\b([.,]?)/

export const explained = (text: string): string =>
  text.replace(FIRST, (_, sign) => `saju, the Korean way of reading a birthday${sign || ','}`)

export function explainSaju(report: CoupleReport): CoupleReport {
  const { lead, pairName } = report
  const { why } = lead
  if (FIRST.test(why.text.en)) {
    const text = { ...why.text, en: explained(why.text.en) }
    return { ...report, lead: { ...lead, why: { ...why, text } } }
  }
  const who = { ...pairName.who, en: explained(pairName.who.en) }
  return { ...report, pairName: { ...pairName, who } }
}
