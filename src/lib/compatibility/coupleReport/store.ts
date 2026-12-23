/** What of a report may lie behind a link, and what a guest of an invite may see. */
import type { CoupleReport, CoupleReportInput, SharedDates, StoredCoupleReport } from './types'

/**
 * The input a stored report is written from. A crush never agreed to be talked about, so the other
 * name is gone before a single sentence is written: the picture of the birth day stands in for it.
 */
export function inputToStore(input: CoupleReportInput): CoupleReportInput {
  if (input.kind !== 'crush') return input
  const [visitor, crush] = input.people
  return { ...input, people: [visitor, { ...crush, name: null }] }
}

/** Without the round number: whoever knows one of the two birthdays gets the other one from it. */
export const datesToStore = ({
  together: _onlyForTheVisitor,
  ...dates
}: SharedDates): NonNullable<StoredCoupleReport['dates']> => dates

/** Without the note about midnight: it hints at the time somebody was born. */
export function withoutDayNote(report: CoupleReport): CoupleReport {
  const { dayNote: _onlyForTheVisitor, ...basis } = report.basis
  return { ...report, basis }
}

/** Null when somebody is under 18: such a report is never stored. */
export function reportToStore(
  report: CoupleReport,
  dates: StoredCoupleReport['dates']
): StoredCoupleReport | null {
  if (report.under18) return null
  const { dayNote: _dayNote, ageNote: _ageNote, ...basis } = report.basis
  return { ...report, you: null, under18: false, dates, basis }
}
