/**
 * Period charts laid over a natal chart: ten years, year, month, day, hour. They read only the
 * chart object, so a stored chart works too. Rules: docs/doctrine/ziwei.md §6, §7.
 */
import { CALCULATION_STANDARDS } from '@/lib/config/calculationStandards'
import { normalizeTimeZone } from '@/lib/datetime/timezone'
import { getSolarTermKST } from '@/lib/saju/constants'
import { computeDayPillarIndices } from '@/lib/saju/dayPillar'
import {
  assertSolarDate,
  effectiveMonth,
  effectiveMonthSpans,
  lunarDateOf,
  lunarYearSpan,
  shiftDate,
  type DateSpan,
} from './calendar'
import { readClock, wallClock } from './clock'
import { mod12, ratStem, sexagenaryOfYear, tigerStem } from './cycle'
import { branchAt, pillarOf } from './data/ganzhi'
import { notice } from './data/labels'
import { palaceNameAt, PALACES } from './data/palaces'
import {
  hongluanBranch,
  lucunBranch,
  qingyangBranch,
  tiankuiBranch,
  tianmaBranch,
  tianxiBranch,
  tianyueBranch,
  tuoluoBranch,
} from './data/placement'
import { STARS } from './data/stars'
import { TRANSFORMATIONS, transformedStars } from './data/transformations'
import { byDirection, minorYearStep } from './direction'
import { ZiweiInputError } from './errors'
import type {
  ZiweiByDirection,
  ZiweiChart,
  ZiweiDayLayer,
  ZiweiDecade,
  ZiweiDecadeAt,
  ZiweiDecadeLayer,
  ZiweiHourLayer,
  ZiweiLabel,
  ZiweiLayer,
  ZiweiLayers,
  ZiweiLayersNow,
  ZiweiMinorYear,
  ZiweiMonthLayer,
  ZiweiMovingStar,
  ZiweiPillar,
  ZiweiScope,
  ZiweiYearLayer,
} from './types'

/** 流昌 and 流曲 have their own stem tables; the other moving stars use the natal rules. */
const MOVING_CHANG_BY_STEM = [5, 6, 8, 9, 8, 9, 11, 0, 2, 3] as const
const MOVING_QU_BY_STEM = [9, 8, 6, 5, 6, 5, 3, 2, 0, 11] as const
/** 小限 starts at age 1 by the year's branch group: 申子辰 戌, 巳酉丑 未, 寅午戌 辰, 亥卯未 丑. */
const MINOR_YEAR_START_BY_GROUP = [10, 7, 4, 1] as const

/* ---------- Shared builder ---------- */

interface LayerSpec<S extends ZiweiScope> {
  scope: S
  label: ZiweiLabel
  /** Branch of the period's life palace. */
  life: number
  pillar: ZiweiPillar
  dates: ZiweiLayer['dates']
  inLeapMonth?: boolean
}

function buildLayer<S extends ZiweiScope>(
  chart: ZiweiChart,
  spec: LayerSpec<S>
): ZiweiLayer & { readonly scope: S } {
  const { life, pillar } = spec
  const natal = (branch: number) => palaceNameAt(chart.lifeBranch.index, branch)
  const layered = (branch: number) => palaceNameAt(life, branch)
  const starBranch = new Map(
    chart.palaces.flatMap((p) => p.stars.map((s) => [s.id, p.branch.index] as const))
  )
  const stem = pillar.stem.index
  const branch = pillar.branch.index
  const { kuiYue, transformations } = chart.options

  const moving = (
    id: string,
    hanja: string,
    ko: string,
    en: string,
    at: number
  ): ZiweiMovingStar => ({
    id: `moving_${id}`,
    ko: `유${ko}`,
    en: `Moving ${en}`,
    hanja: `流${hanja}`,
    branch: branchAt(at),
    natalPalace: natal(at),
    layerPalace: layered(at),
  })

  return {
    ...spec.label,
    scope: spec.scope,
    lifeBranch: branchAt(life),
    natalPalace: natal(life),
    pillar,
    palaces: PALACES.map((name, i) => ({
      ...name,
      branch: branchAt(life - i),
      natalPalace: natal(life - i),
    })),
    transformations: transformedStars(stem, transformations).map((id, i) => {
      const at = starBranch.get(id)
      if (at === undefined) throw new Error(`transformed star is not placed: ${id}`)
      const change = TRANSFORMATIONS[i]
      return {
        id: `${spec.label.id}:${change.id}`,
        ko: `${STARS[id].ko} ${change.ko} (${natal(at).ko})`,
        en: `${STARS[id].en}: ${change.en} (${natal(at).en})`,
        hanja: `${STARS[id].hanja}${change.hanja}`,
        transformation: change,
        star: STARS[id],
        branch: branchAt(at),
        palace: natal(at),
        layerPalace: layered(at),
      }
    }),
    movingStars: [
      moving('lu', '祿', '록', 'Stored Wealth', lucunBranch(stem)),
      moving('yang', '羊', '양', 'Ram Blade', qingyangBranch(stem)),
      moving('tuo', '陀', '타', 'Spinning Top', tuoluoBranch(stem)),
      moving('kui', '魁', '괴', 'Day Noble', tiankuiBranch(stem, kuiYue)),
      moving('yue', '鉞', '월', 'Night Noble', tianyueBranch(stem, kuiYue)),
      moving('chang', '昌', '창', 'Literary Brilliance', MOVING_CHANG_BY_STEM[stem]),
      moving('qu', '曲', '곡', 'Literary Song', MOVING_QU_BY_STEM[stem]),
      moving('ma', '馬', '마', 'Sky Horse', tianmaBranch(branch)),
      moving('luan', '鸞', '란', 'Red Phoenix', hongluanBranch(branch)),
      moving('xi', '喜', '희', 'Sky Joy', tianxiBranch(branch)),
    ],
    dates: spec.dates,
    confidence: spec.inLeapMonth ? 'low' : 'normal',
    notices: spec.inLeapMonth ? [notice('leapTarget')] : [],
  }
}

/* ---------- Ages ---------- */

/** Count age (세는나이) in a lunar year: 1 in the birth year, one more at each lunar new year. */
export function ziweiCountAge(chart: ZiweiChart, lunarYear: number): number {
  const age = lunarYear - chart.birth.lunar.year + 1
  if (!Number.isInteger(age) || age < 1) {
    throw new ZiweiInputError('target-before-birth', `lunar year ${lunarYear}`)
  }
  return age
}

/** Target date checked against the birth, with its lunar date on the chart's own calendar. */
function target(chart: ZiweiChart, date: string) {
  const solar = assertSolarDate(date)
  // Far west in a wide time zone the solar day can still be the one before the calendar date.
  const { civilDate, chartDate } = chart.birth
  if (solar < (chartDate < civilDate ? chartDate : civilDate)) {
    throw new ZiweiInputError('target-before-birth', `date ${solar}`)
  }
  const lunar = lunarDateOf(solar, chart.options.lunarCalendar)
  // Born after 23:00 on the eve of lunar new year: the evening itself is still the old lunar year.
  const lunarYear = Math.max(lunar.year, chart.birth.lunar.year)
  return { solar, lunar, lunarYear, month: effectiveMonth(lunar, chart.options.leapMonth) }
}

/* ---------- Ten years ---------- */

/** Chart of one ten-year period from `chart.decades`. */
export function ziweiDecade(chart: ZiweiChart, decade: ZiweiDecade): ZiweiDecadeLayer {
  const calendar = chart.options.lunarCalendar
  const { from, to } = decade.lunarYears
  const first = yearSpanOrNull(from, calendar)
  const last = yearSpanOrNull(to, calendar)
  const layer = buildLayer(chart, {
    scope: 'decade',
    label: { id: decade.id, ko: decade.ko, en: decade.en, hanja: decade.hanja },
    life: decade.branch.index,
    pillar: pillarOf(decade.stem.index, decade.branch.index),
    dates: { from: first?.from ?? null, to: last?.to ?? null },
  })
  return { ...layer, decade }
}

function yearSpanOrNull(
  year: number,
  calendar: ZiweiChart['options']['lunarCalendar']
): DateSpan | null {
  try {
    return lunarYearSpan(year, calendar)
  } catch (error) {
    if (error instanceof ZiweiInputError) return null
    throw error
  }
}

function decadeAtAge(
  chart: ZiweiChart,
  decades: readonly ZiweiDecade[],
  countAge: number
): ZiweiDecadeAt {
  const childhood = chart.childhood.find((c) => c.age === countAge)
  if (childhood) return { phase: 'childhood', countAge, childhood }
  const decade = decades.find((d) => d.ages.from <= countAge && countAge <= d.ages.to)
  return decade
    ? { phase: 'decade', countAge, layer: ziweiDecade(chart, decade) }
    : { phase: 'after-last', countAge }
}

/** Ten-year period in force on a date, or the childhood palace before the first one. */
export function ziweiDecadeAt(chart: ZiweiChart, date: string): ZiweiByDirection<ZiweiDecadeAt> {
  const countAge = ziweiCountAge(chart, target(chart, date).lunarYear)
  const { decades } = chart
  if (decades.status === 'withheld') return decades
  const at = (list: readonly ZiweiDecade[]) => decadeAtAge(chart, list, countAge)
  if (decades.status === 'known') return { ...decades, value: at(decades.value) }
  return {
    ...decades,
    forward: { ...decades.forward, value: at(decades.forward.value) },
    backward: { ...decades.backward, value: at(decades.backward.value) },
  }
}

/* ---------- Year ---------- */

/** Year chart by lunar year number. */
export function ziweiYear(chart: ZiweiChart, lunarYear: number): ZiweiYearLayer {
  const countAge = ziweiCountAge(chart, lunarYear)
  const index = sexagenaryOfYear(lunarYear)
  const pillar = pillarOf(index, index)
  const layer = buildLayer(chart, {
    scope: 'year',
    label: {
      id: `year_${lunarYear}`,
      ko: `유년(流年) ${lunarYear} ${pillar.ko}`,
      en: `Year chart ${lunarYear}, ${pillar.en}`,
      hanja: `流年${pillar.hanja}`,
    },
    life: pillar.branch.index,
    pillar,
    dates: lunarYearSpan(lunarYear, chart.options.lunarCalendar),
  })
  const birthBranch = chart.birth.yearPillar.branch.index
  const minorYear = byDirection(
    chart.gender,
    chart.options.unspecifiedGender,
    minorYearStep,
    (step): ZiweiMinorYear => {
      const branch = mod12(MINOR_YEAR_START_BY_GROUP[birthBranch % 4] + step * (countAge - 1))
      return {
        id: `minor_year_${countAge}`,
        ko: `소한 ${countAge}세`,
        en: `Minor yearly palace, count age ${countAge}`,
        hanja: `小限${countAge}歲`,
        age: countAge,
        branch: branchAt(branch),
        palace: palaceNameAt(chart.lifeBranch.index, branch),
      }
    }
  )
  const ipchun = getSolarTermKST(lunarYear, 2)
  return {
    ...layer,
    lunarYear,
    countAge,
    minorYear,
    sajuYearStartsAt: ipchun?.toISOString() ?? null,
  }
}

export const ziweiYearAt = (chart: ZiweiChart, date: string): ZiweiYearLayer =>
  ziweiYear(chart, target(chart, date).lunarYear)

/* ---------- Month ---------- */

/** 斗君: life palace of a month chart. Month 1 = year branch − (birth month − 1) + birth hour. */
const monthLifeBranch = (chart: ZiweiChart, lunarYear: number, month: number): number =>
  mod12(
    sexagenaryOfYear(lunarYear) - (chart.birth.month - 1) + chart.birth.hour.index + (month - 1)
  )

function monthLayer(
  chart: ZiweiChart,
  lunarYear: number,
  month: number,
  dates: DateSpan,
  inLeapMonth: boolean
): ZiweiMonthLayer {
  const yearStem = sexagenaryOfYear(lunarYear) % 10
  const ownBranch = mod12(month + 1)
  const pillar = pillarOf(tigerStem(yearStem, ownBranch), ownBranch)
  const layer = buildLayer(chart, {
    scope: 'month',
    label: {
      id: `month_${lunarYear}-${String(month).padStart(2, '0')}`,
      ko: `유월(流月) ${lunarYear}년 음력 ${month}월`,
      en: `Month chart, lunar month ${month} of ${lunarYear}`,
      hanja: `流月${month}月`,
    },
    life: monthLifeBranch(chart, lunarYear, month),
    pillar,
    dates,
    inLeapMonth,
  })
  return { ...layer, lunarYear, month }
}

/** Month charts of a lunar year, in order. Lunar 2050 has 11, because the lunar table ends there. */
export function ziweiMonths(chart: ZiweiChart, lunarYear: number): ZiweiMonthLayer[] {
  ziweiCountAge(chart, lunarYear)
  return [...effectiveMonthSpans(lunarYear, chart.options)].map(([month, dates]) =>
    monthLayer(chart, lunarYear, month, dates, false)
  )
}

export function ziweiMonthAt(chart: ZiweiChart, date: string): ZiweiMonthLayer {
  const { solar, lunar, month } = target(chart, date)
  const dates = effectiveMonthSpans(lunar.year, chart.options).get(month) ?? {
    from: solar,
    to: null,
  }
  return monthLayer(chart, lunar.year, month, dates, lunar.leap)
}

/* ---------- Day and hour ---------- */

function dayParts(chart: ZiweiChart, date: string) {
  const at = target(chart, date)
  const [y, m, d] = at.solar.split('-').map(Number)
  const { stemIndex, branchIndex } = computeDayPillarIndices(y, m, d)
  const life = mod12(monthLifeBranch(chart, at.lunar.year, at.month) + at.lunar.day - 1)
  return { ...at, stemIndex, branchIndex, life }
}

/** Day chart. The day is the calendar date in the reader's zone, as for the calendar's 일진. */
export function ziweiDayAt(chart: ZiweiChart, date: string): ZiweiDayLayer {
  const { solar, lunar, stemIndex, branchIndex, life } = dayParts(chart, date)
  const pillar = pillarOf(stemIndex, branchIndex)
  const layer = buildLayer(chart, {
    scope: 'day',
    label: {
      id: `day_${solar}`,
      ko: `유일(流日) ${solar} ${pillar.ko}`,
      en: `Day chart ${solar}, ${pillar.en}`,
      hanja: `流日${pillar.hanja}`,
    },
    life,
    pillar,
    dates: { from: solar, to: solar },
    inLeapMonth: lunar.leap,
  })
  return { ...layer, date: solar, lunar }
}

/**
 * Hour chart. `hour` is the 時辰 number, 子=0 … 亥=11. 子 of `date` begins at 23:00 mean solar time
 * on the evening before.
 */
export function ziweiHourAt(chart: ZiweiChart, date: string, hour: number): ZiweiHourLayer {
  if (!Number.isInteger(hour) || hour < 0 || hour > 11) {
    throw new ZiweiInputError('time', `hour number ${hour}`)
  }
  const { solar, lunar, stemIndex, life } = dayParts(chart, date)
  const branch = branchAt(hour)
  const layer = buildLayer(chart, {
    scope: 'hour',
    label: {
      id: `hour_${solar}_${branch.pinyin.toLowerCase()}`,
      ko: `유시(流時) ${solar} ${branch.ko}시(${branch.hanja}時)`,
      en: `Hour chart ${solar}, ${branch.en} hour`,
      hanja: `流時${branch.hanja}時`,
    },
    life: mod12(life + hour),
    pillar: pillarOf(ratStem(stemIndex, hour), hour),
    dates: { from: hour === 0 ? shiftDate(solar, -1) : solar, to: solar },
    inLeapMonth: lunar.leap,
  })
  return { ...layer, date: solar, hour: branch }
}

/* ---------- All layers ---------- */

/** Ten-year, year, month and day charts for one calendar date. */
export function ziweiLayersAt(chart: ZiweiChart, date: string): ZiweiLayers {
  const { solar, lunar } = target(chart, date)
  return {
    date: solar,
    lunar,
    decade: ziweiDecadeAt(chart, solar),
    year: ziweiYearAt(chart, solar),
    month: ziweiMonthAt(chart, solar),
    day: ziweiDayAt(chart, solar),
  }
}

/**
 * The layers in force at `now` for a reader in `place`. The date is the reader's calendar date; the
 * hour follows the sun over the reader's longitude, so from 23:00 it belongs to the next day.
 */
export function ziweiLayersNow(
  chart: ZiweiChart,
  place: { readonly timezone: string; readonly longitude?: number | null },
  now: Date = new Date()
): ZiweiLayersNow {
  const timezone = normalizeTimeZone(place.timezone, CALCULATION_STANDARDS.saju.baseTimezone)
  const clock = readClock(now, timezone, place.longitude, chart.options)
  return {
    ...ziweiLayersAt(chart, wallClock(now, timezone).date),
    hour: ziweiHourAt(chart, clock.date, clock.hour),
  }
}
