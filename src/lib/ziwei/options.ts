/**
 * Every school choice that changes a chart, in one object. The first value of each list is the
 * default. Reasons and sources: docs/doctrine/ziwei.md.
 */
import { ZiweiInputError } from './errors'

export const ZIWEI_OPTION_VALUES = {
  /**
   * §1 Which lunar calendar turns the birth day into a lunar date. `chinese` differs on 3.6% of
   * days. A lunar birthday typed by the user is always read with the Korean table, as saju does.
   */
  lunarCalendar: ['korean', 'chinese'],
  /** §1 `mean-solar` = UT + longitude × 4 min (saju). `true-solar` adds the equation of time. */
  timeBasis: ['mean-solar', 'true-solar', 'clock'],
  /** §1 A birth after 23:00 takes the next lunar day, or keeps the old one until midnight. */
  dayBoundary: ['rat-hour', 'midnight'],
  /** §1 Where the birth year's stem and branch change. Ages always follow the lunar year. */
  yearBoundary: ['lunar-new-year', 'ipchun'],
  /** §1 Leap month: days 1-15 stay and 16+ move on, the whole month moves on, or it stays. */
  leapMonth: ['split', 'next', 'same'],
  /** §5 Table of the four transformations. */
  transformations: ['common', 'zhongzhou', 'gengTongYin'],
  /** §3 天馬 by birth-year branch or by birth month. */
  tianmaBy: ['birth-year', 'birth-month'],
  /** §3 天魁 and 天鉞: today's table, or the reading of the 全書 e-text for 丙 丁 辛. */
  kuiYue: ['modern', 'quanshu'],
  /** §3 天傷 and 天使 fixed, or swapped for yang-year women and yin-year men (中州派). */
  tianshangTianshi: ['fixed', 'zhongzhou'],
  /** §2 Life master by the life-palace branch or by the birth-year branch (中州派). */
  lifeMasterBy: ['life-palace', 'birth-year'],
  /** §6 First ten-year period on the life palace, or one palace on (全書 e-text). */
  decadeStart: ['life-palace', 'next-palace'],
  /** §9 No gender given: leave direction-dependent parts out, or return both, labelled. */
  unspecifiedGender: ['withhold', 'both'],
} as const

type OptionValues = typeof ZIWEI_OPTION_VALUES
export type ZiweiOptionKey = keyof OptionValues
export type ZiweiOptions = { readonly [K in ZiweiOptionKey]: OptionValues[K][number] }

export const DEFAULT_ZIWEI_OPTIONS: ZiweiOptions = Object.freeze({
  lunarCalendar: 'korean',
  timeBasis: 'mean-solar',
  dayBoundary: 'rat-hour',
  yearBoundary: 'lunar-new-year',
  leapMonth: 'split',
  transformations: 'common',
  tianmaBy: 'birth-year',
  kuiYue: 'modern',
  tianshangTianshi: 'fixed',
  lifeMasterBy: 'life-palace',
  decadeStart: 'life-palace',
  unspecifiedGender: 'withhold',
})

/** Defaults filled in. An unknown key or value is refused, never read as the default. */
export function resolveZiweiOptions(options: Partial<ZiweiOptions> = {}): ZiweiOptions {
  for (const [key, value] of Object.entries(options)) {
    if (!Object.hasOwn(ZIWEI_OPTION_VALUES, key)) {
      throw new ZiweiInputError('option', `unknown option ${key}`)
    }
    const allowed: readonly string[] = ZIWEI_OPTION_VALUES[key as ZiweiOptionKey]
    if (value !== undefined && !allowed.includes(value)) {
      throw new ZiweiInputError('option', `${key}=${String(value)}`)
    }
  }
  const given = Object.fromEntries(
    Object.entries(options).filter(([, value]) => value !== undefined)
  )
  return Object.freeze({ ...DEFAULT_ZIWEI_OPTIONS, ...given })
}
