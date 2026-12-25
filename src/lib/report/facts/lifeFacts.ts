/**
 * What the life page says, worked out from the engine's data. Words and numbers only: the page
 * decides for itself how it draws things.
 */

import { GEOKGUK_NAME_EN } from '@/components/calendar/adapters/dayTierEnMaps'
import { lifeTypeStyle } from '@/components/calendar/lifeTypeStyle'
import { MINOR_AGE_THRESHOLD } from '@/components/report/integrated/adapter'
import { getZRChapterTheme } from '@/lib/astrology/foundation/zodiacalReleasing'
import {
  geokgukStatusPlain,
  planetPlain,
  sibsinArea,
  sibsinAreaEn,
} from '@/lib/calendar-engine/derivers/plainLanguage'
import {
  getGeokgukRich,
  getSibsinCategory,
  SIBSIN_NAME_TO_CATEGORY,
  type SibsinCategory,
} from '@/lib/chart-dictionary'
import type { ArabicLotName } from '@/lib/astrology/foundation/arabicParts'
import type { RadarAxis } from '@/lib/report/sibsinRadar'
import { lifeShareHook, type LifeSlope } from '@/lib/share/shareHook'
import type {
  DestinyLifeCurve,
  DestinyLifetime,
  DestinyMilestone,
  DestinyUserSummary,
  DestinyZRChapter,
} from '@/types/calendar'
import { capital, houseText, signName, typeset, type Bilingual, type Lang } from './labels'

export type LifeUser = DestinyUserSummary & { gyeokgukStatus?: string; rootStatus?: string }

/** A place in a life. People look for the age or for the year, so both are always there. */
export interface When {
  age: number
  year: number
}

export interface CurveFacts {
  /** 0 to 100, one for each year of life. */
  values: number[]
  lastAge: number
  /** Null when today is not on the curve. */
  now: number | null
  slope: LifeSlope | null
  /** The next high and the next low, whichever comes first at the front. */
  next: (When & { kind: 'high' | 'low' })[]
  highs: When[]
  lows: When[]
}

export type Level = 1 | 2 | 3 | 4 | 5
export type Talent = RadarAxis['category']

export interface Decade {
  /** Ages and years, the last one included. */
  from: number
  to: number
  years: readonly [number, number]
  /** 'Challenge and pressure' */
  area: string
  /** 'Gyeongja', the two characters that rule these ten years, as they are read. */
  name: string
  level: Level
  now: boolean
}

export interface Turn extends When {
  /** 'First Saturn return' */
  name: string
  text: string
  now: boolean
}

export interface Chapter {
  /** The first year, and the year in which the next chapter starts. */
  years: readonly [number, number]
  sign: string
  ruler: string
  text: string
  now: boolean
}

export interface LifeFacts {
  /** How this life runs, in one name: 'Late bloomer'. */
  pattern: { key: string; name: string; tagline: string; line: string } | null
  now: { age: number; stage: string; turn: When | null }
  curve: CurveFacts | null
  /** The ten years of today first, then what comes. What is over stands on its own. */
  decades: { ahead: Decade[]; behind: Decade[] }
  turns: { ahead: Turn[]; behind: Turn[] }
  /** Where saju and the slow planets say the same about the present ten years. */
  overlap: { saju: string; stars: string; text: string; good: boolean }[]
  help: {
    colors: string[]
    direction: string
    numbers: number[]
    animals: string[]
    money: string
    watch: When[]
  }
  /** Five talents by how many characters of the chart stand for them, the strongest first. */
  strengths: { key: Talent; name: string; count: number }[]
  strongest: string[]
  year: { name: string; area: string } | null
  day: {
    character: string
    strength: string
    weakness: string
    career: string
    love: string
    /** Still a child, by the same rule as in the report. */
    young: boolean
  } | null
  structure: {
    name: string
    tagline: string
    personality: string
    advice: string
    /** Whether the structure holds, in a few words. */
    holds: string
  } | null
  /** The kind of character there is most of. */
  force: { title: string; meaning: string; warning: string } | null
  chart: {
    sign: string
    reading: string
    strength: 'strong' | 'weak' | 'balanced'
    needs: string
    /** The element or elements there is most of. */
    most: { name: string; text: string }[]
  }
  chapters: { path: Chapter[]; body: Chapter[] }
  /** Seven worked-out points of the birth chart, and the area of life each falls in. */
  lots: { key: ArabicLotName; name: string; place: string; house: number; area: string }[]
}

const ELEMENTS: readonly { key: string; name: Bilingual; text: Bilingual }[] = [
  {
    key: '목',
    name: { ko: '나무', en: 'Wood' },
    text: { ko: '자라남·뻗어나감', en: 'growth and reaching out' },
  },
  {
    key: '화',
    name: { ko: '불', en: 'Fire' },
    text: { ko: '드러냄·열정', en: 'expression and passion' },
  },
  {
    key: '토',
    name: { ko: '흙', en: 'Earth' },
    text: { ko: '쌓음·지킴', en: 'building and holding' },
  },
  {
    key: '금',
    name: { ko: '쇠', en: 'Metal' },
    text: { ko: '다듬음·결단', en: 'refining and resolve' },
  },
  {
    key: '수',
    name: { ko: '물', en: 'Water' },
    text: { ko: '흐름·헤아림', en: 'flow and depth' },
  },
]

const mean = (numbers: readonly number[]) => numbers.reduce((sum, n) => sum + n, 0) / numbers.length

/**
 * How high each ten years lie, against the middle of this very life. A hard life gets no golden
 * decade only because the others are harder, and the word always fits the curve.
 */
function levelOf({ lifeCurve, lifePattern }: DestinyLifetime): (startAge: number) => Level {
  const points = lifeCurve?.points ?? []
  const values = points.map(({ value }) => value)
  const middle = values.length ? mean(values) : 0
  const spread = Math.sqrt(mean(values.length ? values.map((v) => (v - middle) ** 2) : [0])) || 1
  return (startAge) => {
    const own = points
      .filter(({ age }) => age >= startAge && age < startAge + 10)
      .map(({ value }) => value)
    const height =
      points.length >= 10 && own.length
        ? ((mean(own) - middle) / spread) * 1.1
        : (lifePattern?.daeun.find((decade) => decade.startAge === startAge)?.favor ?? 0)
    if (height >= 1.2) return 5
    if (height >= 0.35) return 4
    if (height <= -1.2) return 1
    return height <= -0.35 ? 2 : 3
  }
}

const when = ({ age, year }: When): When => ({ age, year })

function curveFacts(curve: DestinyLifeCurve | undefined): CurveFacts | null {
  const points = curve?.points ?? []
  if (!curve || points.length < 2) return null
  const lastAge = points[points.length - 1].age
  const { nextPeak, nextTrough, slope } = curve.now ?? {}
  // Where the line starts and ends, nothing turns.
  const inside = ({ age }: When) => age > 0 && age < lastAge
  return {
    values: points.map(({ value }) => Math.round(Math.max(0, Math.min(1, value)) * 100)),
    lastAge,
    now: curve.nowAge >= 0 && curve.nowAge <= lastAge ? curve.nowAge : null,
    slope: slope ?? null,
    next: [
      ...(nextPeak && inside(nextPeak) ? [{ ...when(nextPeak), kind: 'high' as const }] : []),
      ...(nextTrough && inside(nextTrough) ? [{ ...when(nextTrough), kind: 'low' as const }] : []),
    ].sort((a, b) => a.age - b.age),
    highs: curve.peaks.filter(inside).map(when),
    lows: curve.troughs.filter(inside).map(when),
  }
}

/** 'Hurting-Officer (Sanggwan) decade opens — a decade of standout talent' says it all in the second half. */
const plainTurn = (text: string) => text.replace(/^.+ decade opens — /, '')

const sentence = (text: string) => (text && !/[.!?…”]$/.test(text) ? `${text}.` : text)

function turnOf(milestone: DestinyMilestone, lang: Lang): Turn {
  const { label, labelEn, meaning, meaningEn, now, kind } = milestone
  const [name, rest] = (lang === 'en' ? (labelEn ?? label) : label).split(' — ')
  const text = (lang === 'en' ? (meaningEn ?? meaning) : meaning)?.trim() || rest || ''
  return {
    ...when(milestone),
    name:
      lang === 'en' && kind === 'daewoon'
        ? `New ten-year cycle: ${name.replace(/ luck cycle$/, '')}`
        : name,
    text: lang === 'en' ? sentence(capital(plainTurn(text))) : sentence(text),
    now: !!now,
  }
}

function chapterOf(chapter: DestinyZRChapter, lang: Lang): Chapter {
  const { sign, ruler, calendarStartYear, calendarEndYear, now } = chapter
  return {
    years: [calendarStartYear, calendarEndYear],
    sign: signName(sign, lang),
    ruler: lang === 'en' ? ruler : planetPlain(ruler, true),
    text: sentence(capital(getZRChapterTheme(sign, lang))),
    now,
  }
}

function forceOf({ dominantSibsin }: LifeUser, lang: Lang): LifeFacts['force'] {
  if (!dominantSibsin?.name || dominantSibsin.pct <= 0) return null
  const category = (SIBSIN_NAME_TO_CATEGORY[dominantSibsin.name] ??
    dominantSibsin.name) as SibsinCategory
  const text = getSibsinCategory(category, 'dominant', lang)
  return (
    text && {
      title: text.title.replace(/ \/ /g, ', '),
      meaning: text.meaning ?? '',
      warning: text.warning ?? '',
    }
  )
}

function structureOf(user: LifeUser, lang: Lang): LifeFacts['structure'] {
  const { gyeokguk, gyeokgukStatus, rootStatus } = user
  const text = gyeokguk && gyeokguk !== '미정' ? getGeokgukRich(gyeokguk, lang) : null
  if (!text) return null
  // The engine writes the state as 'name · state (reasons)', in Korean only.
  const state = gyeokgukStatus?.split(' · ')[1]?.split(' (')[0]
  return {
    name: lang === 'en' ? (GEOKGUK_NAME_EN[gyeokguk] ?? '') : gyeokguk,
    tagline: text.tagline ?? '',
    personality: text.personality ?? '',
    advice: text.advice ?? '',
    holds:
      lang === 'en'
        ? sentence(capital(geokgukStatusPlain(state, 'en')))
        : gyeokgukStatus || rootStatus || '',
  }
}

/** 'steady wealth' and 'duty & standing' become 'Steady wealth' and 'Duty and standing'. */
const areaOf = (area: string) => capital(area.replace(/ & /g, ' and '))

export function lifeFacts(user: LifeUser, lifetime: DestinyLifetime, lang: Lang): LifeFacts {
  const en = lang === 'en'
  const { lifePattern, lifeCurve, lifeStrategy, thisYear, currentYear, birthYear } = lifetime
  const level = levelOf(lifetime)
  const decades = lifetime.daewoon.map(
    ({ startAge, endAge, start, end, sibsin, gz, now }): Decade => ({
      from: startAge,
      to: endAge - 1,
      years: [start, end - 1],
      area: !sibsin || sibsin === '—' ? '' : areaOf((en ? sibsinAreaEn : sibsinArea)(sibsin)),
      name: en ? capital(gz.en) : gz.kr,
      level: level(startAge),
      now: !!now,
    })
  )
  const present = decades.findIndex(({ now }) => now)
  const milestones = [...lifetime.milestones].sort((a, b) => a.year - b.year)
  const isOver = ({ year, now }: DestinyMilestone) => year < currentYear && !now
  const nextTurn = milestones.find(({ year }) => year > currentYear)
  const stage = lifetime.lifeStages.find(({ now }) => now)
  const counts = lifetime.sibsinRadar ?? []
  const most = Math.max(0, ...counts.map(({ count }) => count))
  const strengths = counts
    .map(({ category, labelKo, labelEn, count }) => ({
      key: category,
      name: en ? labelEn : labelKo,
      count,
    }))
    .sort((a, b) => b.count - a.count)
  const elements = Object.entries(user.elements ?? {}).map(([key, count]) => [key, Number(count)])
  const mostOf = Math.max(0, ...elements.map(([, count]) => Number(count)))
  const { lucky, guin, wealth, caution } = lifeStrategy ?? {}
  const day = user.iljuArchetype?.[lang]
  // The calendar age is a last resort: before a birthday it is one year too many.
  const age = lifetime.nowAge ?? lifeCurve?.nowAge ?? currentYear - birthYear
  const facts: LifeFacts = {
    pattern: lifePattern
      ? {
          key: lifePattern.key,
          name: en ? (lifePattern.en ?? lifePattern.ko) : lifePattern.ko,
          tagline: lifeTypeStyle(lifePattern.key)[en ? 'taglineEn' : 'taglineKo'],
          line: en ? (lifePattern.lineEn ?? lifePattern.line) : lifePattern.line,
        }
      : null,
    now: {
      age,
      stage: stage ? (en ? (stage.nameEn ?? stage.name) : stage.name) : '',
      turn: nextTurn ? when(nextTurn) : null,
    },
    curve: curveFacts(lifeCurve),
    decades: {
      ahead: decades.slice(Math.max(0, present)),
      behind: decades.slice(0, Math.max(0, present)),
    },
    turns: {
      ahead: milestones.filter((each) => !isOver(each)).map((each) => turnOf(each, lang)),
      behind: milestones.filter(isOver).map((each) => turnOf(each, lang)),
    },
    overlap: (lifetime.decadeCross ?? []).map((row) => ({
      saju: en ? (row.sajuEn ?? row.saju) : row.saju,
      stars: en ? (row.astroEn ?? row.astro) : row.astro,
      text: sentence(capital(en ? (row.meaningEn ?? row.meaning) : row.meaning)),
      good: row.polarity > 0,
    })),
    help: {
      colors: (en ? lucky?.colorsEn : lucky?.colors) ?? [],
      direction: (en ? lucky?.directionEn : lucky?.direction) ?? '',
      numbers: lucky?.numbers ?? [],
      // Every other page of ours calls the year of 2027 the year of the Goat.
      animals:
        (en
          ? guin?.animalsEn.map((animal) => (animal === 'Sheep' ? 'Goat' : animal))
          : guin?.animals) ?? [],
      money: wealth ? (en ? wealth.styleEn : wealth.styleKo) : '',
      watch: (caution?.years ?? []).map(when),
    },
    strengths,
    strongest: most > 0 ? strengths.filter(({ count }) => count === most).map((s) => s.name) : [],
    year: thisYear
      ? {
          name: en ? capital(thisYear.gzEn || thisYear.gz) : thisYear.gzKr || thisYear.gz,
          area: en ? thisYear.areaEn.replace(/ & /g, ' and ') : thisYear.area,
        }
      : null,
    day: day ? { ...day, young: age < MINOR_AGE_THRESHOLD } : null,
    structure: structureOf(user, lang),
    force: forceOf(user, lang),
    chart: {
      sign: user.ilgan.hanja,
      reading: en ? (user.ilgan.en ?? user.ilgan.kr) : user.ilgan.kr,
      // The engine writes '강(强)', '약(弱)' or '중화(中和)'.
      strength: user.gangyak.startsWith('강')
        ? 'strong'
        : user.gangyak.startsWith('약')
          ? 'weak'
          : 'balanced',
      needs: en ? (user.yongsin.en ?? user.yongsin.kr) : user.yongsin.kr,
      most: ELEMENTS.filter(
        ({ key }) =>
          mostOf > 0 && elements.some(([name, count]) => name === key && count === mostOf)
      ).map(({ name, text }) => ({ name: name[lang], text: text[lang] })),
    },
    chapters: {
      path: (lifetime.zrSpiritChapters ?? []).map((each) => chapterOf(each, lang)),
      body: (lifetime.zrFortuneChapters ?? []).map((each) => chapterOf(each, lang)),
    },
    lots: (user.lots ?? []).map(({ name, korean, sign, degree, house }) => ({
      key: name,
      name: en ? name : (korean ?? name),
      place: `${signName(sign, lang)} ${Math.floor(degree)}°`,
      house,
      area: houseText(house, lang).first,
    })),
  }
  return typeset(facts, lang)
}

/** What the page behind a shared link gets to know. */
export interface SharedLife {
  isKo: boolean
  typeName?: string
  headline: string
  subline?: string
  curve: number[]
  /** Ages, never years: the first year would be the birth year of the person who shares. */
  axisLabels: string[]
  markerIndex?: number
  peakIndex: number
}

export function sharedLife(lifetime: DestinyLifetime, lang: Lang): SharedLife | null {
  const { lifeCurve, lifePattern, birthYear } = lifetime
  const facts = curveFacts(lifeCurve)
  if (!lifeCurve || !facts) return null
  const { points, nowAge } = lifeCurve
  const nearest = points.reduce(
    (best, { age }, i) => (Math.abs(age - nowAge) < Math.abs(points[best].age - nowAge) ? i : best),
    0
  )
  const peakIndex = points.reduce(
    (best, { value }, i) => (value > points[best].value ? i : best),
    0
  )
  const { headline, subline } = lifeShareHook({
    slope: lifeCurve.now?.slope ?? 'plateau',
    nowAge,
    peakAge: points[peakIndex].age,
    peakYear: points[peakIndex].year,
    seed: birthYear,
    ko: lang === 'ko',
  })
  return {
    isKo: lang === 'ko',
    typeName: lifePattern && (lang === 'en' ? (lifePattern.en ?? lifePattern.ko) : lifePattern.ko),
    headline,
    subline: subline || undefined,
    curve: facts.values,
    axisLabels: [0, 1 / 3, 2 / 3, 1].map(
      (part) => `${points[Math.round(part * (points.length - 1))].age}`
    ),
    markerIndex: nowAge >= 0 ? nearest : undefined,
    peakIndex,
  }
}
