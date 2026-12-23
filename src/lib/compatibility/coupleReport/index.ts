/**
 * The door of the text machine: two births in, a finished report out. Everything comes from the two
 * engines and from fixed sentence tables. There is no model call, no random choice and no clock.
 */
import type { BuildCoupleReport } from './types'
import { readCouple } from './write/couple'
import { writeReport } from './write/report'

export { isRefused } from './write/couple'

export const buildCoupleReport: BuildCoupleReport = async (input, options) =>
  writeReport(readCouple(input, options))
