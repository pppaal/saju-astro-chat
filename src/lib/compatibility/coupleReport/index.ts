/**
 * The door of the text machine: two births in, a finished report out. Everything comes from the two
 * engines and from fixed sentence tables. There is no model call, no random choice and no clock.
 */
import type { BuildCoupleDates, BuildCoupleReport } from './types'
import { readCouple } from './write/couple'
import { writeDates } from './write/dates'
import { writeReport } from './write/report'

export { isRefused } from './write/couple'

/** Milliseconds. The dates are null in it, they come from the next one. */
export const buildCoupleReport: BuildCoupleReport = async (input, options) =>
  writeReport(readCouple(input, options))

/** Seconds: it needs the marks of whole calendar months for both. */
export const buildCoupleDates: BuildCoupleDates = async (input, options) =>
  writeDates(readCouple(input, options), options)
