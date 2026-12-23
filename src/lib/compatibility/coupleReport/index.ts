/**
 * The door of the text machine: two births in, a finished report out. Everything comes from the two
 * engines and from fixed sentence tables. There is no model call, no random choice and no clock.
 */
import { datesToStore, inputToStore } from './store'
import type {
  BuildCoupleDates,
  BuildCoupleReport,
  CoupleReportInput,
  CoupleReportOptions,
  SharedDates,
} from './types'
import { readCouple } from './write/couple'
import { markForBoth, writeDates } from './write/dates'
import { writeReport } from './write/report'

export { inputToStore, reportToStore, withoutDayNote } from './store'
export { isRefused } from './write/couple'

/** Milliseconds. The dates are null in it, they come from the next one. */
export const buildCoupleReport: BuildCoupleReport = async (input, options) =>
  writeReport(readCouple(input, options))

/** Seconds: it needs the marks of whole calendar months for both. */
export const buildCoupleDates: BuildCoupleDates = async (input, options) => {
  const couple = readCouple(input, options)
  return writeDates(couple, await markForBoth(couple, options))
}

/** The same dates twice, once for the visitor and once as they may lie behind a link. */
export async function buildDatesToStore(input: CoupleReportInput, options: CoupleReportOptions) {
  const couple = readCouple(input, options)
  const marked = await markForBoth(couple, options)
  const write = (people: CoupleReportInput): SharedDates =>
    writeDates(readCouple(people, options), marked)
  return { dates: write(input), stored: datesToStore(write(inputToStore(input))) }
}
