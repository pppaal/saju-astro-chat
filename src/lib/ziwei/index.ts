/**
 * Zi Wei Dou Shu (자미두수, 紫微斗數) calculation engine. Calculation only. The two counselors read it as
 * tables (lib/destiny/rawTables/ziwei.ts); no screen shows a chart. Rules, sources and disputes:
 * docs/doctrine/ziwei.md.
 *
 *   const result = calculateZiweiChart(birth)          // natal chart, or "needs the birth hour"
 *   if (result.status === 'ok') ziweiLayersNow(result.chart, reader, now)
 */
import { genderOf, isTimeUnknown, resolveBirthMoment } from './birth'
import { castChart } from './chart'
import { resolveZiweiOptions, type ZiweiOptions } from './options'
import type { ZiweiBirthInput, ZiweiResult } from './types'
import { needsBirthHour } from './unknownHour'

/**
 * Natal chart for a birth. The input has the fields of `calculateSajuData`. Without a known time the
 * result says so and holds only what is true for every hour; it never contains a guessed chart.
 * Throws ZiweiInputError or InvalidLunarDateError for input that cannot be read.
 */
export function calculateZiweiChart(
  input: ZiweiBirthInput,
  options: Partial<ZiweiOptions> = {}
): ZiweiResult {
  const resolved = resolveZiweiOptions(options)
  if (isTimeUnknown(input)) return needsBirthHour(input, resolved)
  const { moment, notices } = resolveBirthMoment(input, resolved)
  return { status: 'ok', chart: castChart(moment, genderOf(input), resolved, notices) }
}

export { listZiweiCandidates, type ZiweiTimeWindow } from './unknownHour'
export {
  ziweiCountAge,
  ziweiDayAt,
  ziweiDecade,
  ziweiDecadeAt,
  ziweiHourAt,
  ziweiLayersAt,
  ziweiLayersNow,
  ziweiMonthAt,
  ziweiMonths,
  ziweiYear,
  ziweiYearAt,
} from './layers'
export {
  DEFAULT_ZIWEI_OPTIONS,
  resolveZiweiOptions,
  ZIWEI_OPTION_VALUES,
  type ZiweiOptionKey,
  type ZiweiOptions,
} from './options'
export { ZIWEI_ENGINE_VERSION } from './engineVersion'
export { ZiweiInputError, type ZiweiInputErrorReason } from './errors'
export type * from './types'
