/**
 * Birth without a known time. The hour sets the life palace, so there is no chart: only what holds
 * for every hour, and the list of possibilities. The noon anchor of saju is never used here.
 * Rules: docs/doctrine/ziwei.md §9.
 */
import { resolveBirthInstantFromDate } from '@/lib/datetime/resolveBirthInstant'
import { civilDateOf, genderOf, momentAt, parseClockTime } from './birth'
import { shiftDate } from './calendar'
import { castChart } from './chart'
import { formatMinute, wallClock } from './clock'
import { BIRTH_TIME_UNKNOWN } from './data/labels'
import { STAR_IDS } from './data/stars'
import { ZiweiInputError } from './errors'
import { ZIWEI_ENGINE_VERSION } from './engineVersion'
import { resolveZiweiOptions, type ZiweiOptions } from './options'
import { placeNotices, zoneOf } from './place'
import type {
  ZiweiBirthInput,
  ZiweiCandidate,
  ZiweiChart,
  ZiweiNeedsBirthHour,
  ZiweiTrueForAllHours,
} from './types'

const MINUTE_MS = 60_000

/** A partly known time, as birthplace clock times on the birth date. `to` is not included. */
export interface ZiweiTimeWindow {
  /** 'HH:MM', default the start of the day. */
  readonly from?: string
  /** 'HH:MM', default the end of the day. */
  readonly to?: string
}

interface CandidateChart {
  readonly from: number
  readonly to: number
  readonly chart: ZiweiChart
}

/**
 * One chart per (lunar day, 時辰) pair the birth date touches: 13 in Seoul, because the last half
 * hour already belongs to the next day.
 */
function candidateCharts(
  input: ZiweiBirthInput,
  options: ZiweiOptions,
  window: ZiweiTimeWindow
): CandidateChart[] {
  const zone = zoneOf(input)
  const civilDate = civilDateOf(input)
  const instantOf = (date: string, time: string): number => {
    const { h, m } = parseClockTime(time)
    return resolveBirthInstantFromDate(date, h, m, zone).utc.getTime()
  }
  const start = instantOf(civilDate, window.from ?? '00:00')
  const end = window.to
    ? instantOf(civilDate, window.to)
    : instantOf(shiftDate(civilDate, 1), '00:00')
  if (start >= end) throw new ZiweiInputError('time', 'the time window is empty')

  const gender = genderOf(input)
  const found: { from: number; to: number; chart: ZiweiChart }[] = []
  for (let at = start; at < end; ) {
    const moment = momentAt(new Date(at), input, civilDate, options)
    const [hours, minutes] = [moment.solarTime.slice(0, 2), moment.solarTime.slice(3)].map(Number)
    const minute = hours * 60 + minutes
    // Next 時辰 boundary, or midnight when the day turns there.
    const toBoundary = 120 - ((minute + 60) % 120)
    const toMidnight = options.dayBoundary === 'midnight' ? 1440 - minute : Infinity
    const wholeMinute = Math.floor(at / MINUTE_MS)
    const next = Math.min(end, (wholeMinute + Math.min(toBoundary, toMidnight)) * MINUTE_MS)
    const last = found[found.length - 1]
    const { hour, chartDate } = moment
    if (last?.chart.birth.hour.id === hour.id && last.chart.birth.chartDate === chartDate) {
      last.to = next
    } else {
      found.push({ from: at, to: next, chart: castChart(moment, gender, options) })
    }
    at = next
  }
  return found
}

function describe({ from, to, chart }: CandidateChart, end: string): ZiweiCandidate {
  const { birth } = chart
  const { hour } = birth
  const zone = birth.timezone
  const clockAt = (ms: number): string => {
    const wall = wallClock(new Date(ms), zone)
    return wall.date === birth.civilDate ? formatMinute(wall.minute) : end
  }
  const ziwei = chart.palaces.find((p) => p.stars.some((s) => s.id === 'ziwei')) ?? chart.palaces[0]
  // With the midnight rule one date has two 子 pieces, 朝子時 at its start and 夜子時 at its end.
  const late = chart.options.dayBoundary === 'midnight' && birth.solarTime.startsWith('23')
  return {
    id: `candidate_${birth.chartDate}_${hour.pinyin.toLowerCase()}${late ? '_late' : ''}`,
    ko: `${birth.chartDate} ${late ? '야' : ''}${hour.ko}시`,
    en: `${birth.chartDate}, ${late ? 'late ' : ''}${hour.en} hour`,
    hanja: `${birth.chartDate} ${late ? '夜' : ''}${hour.hanja}時`,
    clock: { from: clockAt(from), to: clockAt(to) },
    hour,
    chartDate: birth.chartDate,
    lunar: birth.lunar,
    lifeBranch: chart.lifeBranch,
    bureau: chart.bureau,
    ziweiBranch: ziwei.branch,
  }
}

/**
 * Every 時辰 the birth could be, with the clock times it covers. A window narrows the list; it never
 * picks one. To see a candidate's chart, cast it with a time inside its clock range and say that
 * the time is assumed.
 */
export function listZiweiCandidates(
  input: ZiweiBirthInput,
  options: Partial<ZiweiOptions> = {},
  window: ZiweiTimeWindow = {}
): ZiweiCandidate[] {
  return candidateCharts(input, resolveZiweiOptions(options), window).map((c) =>
    describe(c, '24:00')
  )
}

const unique = <T extends { readonly id: string }>(items: readonly T[]): T[] => [
  ...new Map(items.map((item) => [item.id, item])).values(),
]
const onlyOne = <T extends { readonly id: string }>(items: readonly T[]): T | null => {
  const different = unique(items)
  return different.length === 1 ? different[0] : null
}

function trueForAllHours(charts: readonly ZiweiChart[]): ZiweiTrueForAllHours {
  const yearPillar = onlyOne(charts.map((c) => c.birth.yearPillar))
  const starsOf = charts.map(
    (c) => new Map(c.palaces.flatMap((p) => p.stars.map((s) => [s.id, s])))
  )
  const starBranches = STAR_IDS.flatMap((id) => {
    const placed = starsOf.map((stars) => stars.get(id))
    const first = placed[0]
    const same = first && placed.every((s) => s?.branch.id === first.branch.id)
    if (!same) return []
    const { ko, en, hanja, pinyin, group, branch } = first
    return [{ star: { id, ko, en, hanja, pinyin, group }, branch }]
  })
  return {
    yearPillar,
    bodyMaster: onlyOne(charts.map((c) => c.bodyMaster)),
    transformations: yearPillar
      ? charts[0].transformations.map(({ transformation, star }) => ({ transformation, star }))
      : null,
    starBranches,
    possible: {
      lunarDates: unique(charts.map((c) => c.birth.lunar)),
      hours: unique(charts.map((c) => c.birth.hour)),
      lifeBranches: unique(charts.map((c) => c.lifeBranch)),
      bureaus: unique(charts.map((c) => c.bureau)),
      ziweiBranches: unique(
        charts.map((c) => describe({ from: 0, to: 0, chart: c }, '').ziweiBranch)
      ),
    },
  }
}

export function needsBirthHour(input: ZiweiBirthInput, options: ZiweiOptions): ZiweiNeedsBirthHour {
  const charts = candidateCharts(input, options, {}).map((c) => c.chart)
  return {
    status: 'needs-birth-hour',
    engineVersion: ZIWEI_ENGINE_VERSION,
    options,
    chart: null,
    reason: BIRTH_TIME_UNKNOWN,
    trueForAllHours: trueForAllHours(charts),
    notices: placeNotices(input, new Date(charts[0].birth.instant), options.timeBasis),
  }
}
