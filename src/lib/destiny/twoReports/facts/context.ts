/**
 * One birth, calculated once. Everything else in this folder reads this context and asks the
 * engine nothing about the person again.
 *
 * Pure: `now` and `year` are arguments. The same rules hold as in the other readings of the site:
 * without a birth time or a birth place there is no rising sign, no house and no hour pillar.
 */
import { collectAstroFacts } from '@/lib/destiny/astroFacts'
import type { PeriodNatal } from '@/lib/destiny/periodFacts'
import {
  buildYearReportFacts,
  type YearAstroFacts,
  type YearReportFacts,
  type YearReportInput,
} from '@/lib/destiny/yearReport/facts'
import { astroAnchorTime, resolveBirthTimeAnchor } from '@/lib/saju/birthTimeAnchor'
import { defaultLatitudeFor, defaultLongitudeFor } from '@/lib/saju/timezone'
import { ADULT_AGE } from '../config'
import { SIGN_IDS, type SignId, type Span } from '../types'

/** 0 to 11, Aries first. */
export const signIndex = (longitude: number): number =>
  Math.floor((((longitude % 360) + 360) % 360) / 30)

export const signOf = (longitude: number): SignId => SIGN_IDS[signIndex(longitude)]

export interface ReportContext {
  year: number
  /** January 1 to December 31. */
  span: Span
  /** Today where the reader is. */
  today: string
  /** Days are counted here. */
  tz: string
  facts: YearReportFacts
  astro: YearAstroFacts
  natal: PeriodNatal
  sex: 'male' | 'female' | 'other'
  /** Rising point, null when the time or the place of birth is unknown. */
  asc: number | null
  /** Career point, null together with the rising point. */
  mc: number | null
  /** Longitudes of the natal planets, engine names. */
  longitudes: Readonly<Record<string, number>>
  /** Under 19 on January 1: no partner part, no meeting, no word about dating. */
  minor: boolean
  ageOnJan1: number
  /** Days the site calendar calls "Take it easy": never sold as a good day. */
  easyDays: ReadonlySet<string>
}

export interface ReadOptions {
  year: number
  now: Date
  easyDays?: ReadonlySet<string>
}

/** Thrown when the planets could not be calculated. The caller must not charge for such a report. */
export class ReportFactsError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ReportFactsError'
  }
}

export async function readContext(
  input: YearReportInput,
  { year, now, easyDays }: ReadOptions
): Promise<ReportContext> {
  const facts = await buildYearReportFacts(input, { targetYear: year, now })
  if (facts.degraded || !facts.astro) throw new ReportFactsError('planets are not available')

  const { meta } = facts
  const anchor = resolveBirthTimeAnchor(input.birthTime, input.birthTimeUnknown).time
  const sky = await collectAstroFacts(
    {
      birthDate: meta.birthDate,
      birthTime: astroAnchorTime(anchor, meta.timeUnknown),
      timezone: meta.birthTz,
      latitude: input.latitude ?? defaultLatitudeFor(meta.birthTz),
      longitude: input.longitude ?? defaultLongitudeFor(meta.birthTz),
      birthTimeUnknown: meta.timeUnknown,
      birthCityUnknown: meta.cityUnknown,
    },
    now
  )
  if (!sky) throw new ReportFactsError('planets are not available')

  const pillar = (key: 'year' | 'month' | 'day' | 'time') => {
    const p = facts.saju.pillars.find((x) => x.key === key)
    return p ? { stem: p.stem, branch: p.branch } : null
  }
  const day = pillar('day')
  const month = pillar('month')
  const birthYear = pillar('year')
  if (!day || !month || !birthYear) throw new ReportFactsError('pillars are not available')
  const time = pillar('time')

  return {
    year,
    span: { from: `${year}-01-01`, to: `${year}-12-31` },
    today: facts.asOf,
    tz: facts.datesTz,
    facts,
    astro: facts.astro,
    natal: {
      dayStem: day.stem,
      dayBranch: day.branch,
      gender: meta.gender,
      pillars: { year: birthYear, month, day, time },
      includeHour: !!time,
      voidBranches: facts.saju.voidPair,
      roles: null,
    },
    sex: meta.gender,
    asc: sky.natal.ascendant?.longitude ?? null,
    mc: sky.natal.mc?.longitude ?? null,
    longitudes: Object.fromEntries(sky.natal.planets.map((p) => [p.name, p.longitude])),
    minor: facts.age.onJan1 < ADULT_AGE,
    ageOnJan1: facts.age.onJan1,
    easyDays: easyDays ?? new Set(),
  }
}

/** Whole-sign house of a longitude, null without a rising point. */
export const houseIn = (asc: number | null, longitude: number): number | null =>
  asc === null ? null : ((signIndex(longitude) - signIndex(asc) + 12) % 12) + 1
