/**
 * What was answered before the purchase, kept while the tab is open: signing in leaves the page and comes
 * back. It stays on the device, one entry per birthday, and is one of three words.
 */
import type { Answer } from '@/lib/destiny/twoReports/types'
import type { YearReportBirthBody } from '@/lib/destiny/yearReport/input'

const PREFIX = 'year-report:answer:'
const ANSWERS: readonly string[] = ['single', 'with', 'unsaid'] satisfies Answer[]

/** A short number for the birthday, so that no birthday stands in the name of the entry. */
function entryFor(birth: YearReportBirthBody): string {
  let n = 5381
  for (const char of JSON.stringify(birth)) n = (n * 33 + char.charCodeAt(0)) | 0
  return PREFIX + (n >>> 0).toString(36)
}

export function keptAnswer(birth: YearReportBirthBody): Answer | null {
  try {
    const word = window.sessionStorage.getItem(entryFor(birth))
    return word && ANSWERS.includes(word) ? (word as Answer) : null
  } catch {
    return null
  }
}

export function keepAnswer(birth: YearReportBirthBody, answer: Answer): void {
  try {
    window.sessionStorage.setItem(entryFor(birth), answer)
  } catch {
    // Without storage the question is simply asked again.
  }
}
