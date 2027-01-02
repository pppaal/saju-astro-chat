// src/lib/social/product/facts.ts
//
// The facts of the example card: a made-up birth, and what our own pages answer for it. Nothing is estimated here:
// every function runs the same calculation as the page it advertises.
//   year      /2027                 (src/app/2027/loadYearTeaser.ts)
//   calendar  /calendar             (src/app/calendar/plainMonthServer.ts)
//   couple    /compatibility/free   (api/saju + api/astrology + api/compatibility/report)
//   card      /tarot/daily          (api/tarot/daily)
//
// Reaches the chart engine: only post.ts loads this file, and make.ts loads post.ts when it is needed
// (next.config.ts, ENGINE_TRACE_ROUTES).

import { createHash } from 'node:crypto'
import { loadPlainMonth } from '@/app/calendar/plainMonthServer'
import { buildNatalContext } from '@/lib/calendar-engine/context/build'
import type { KindId } from '@/lib/calendar-engine/plain/plainTypes'
import { collectCompatAstroFacts } from '@/lib/compatibility/compatAstroFacts'
import { buildCompatReport } from '@/lib/compatibility/compatReport'
import { collectCompatSajuFacts } from '@/lib/compatibility/compatSajuFacts'
import { buildFreeCompatNarrative } from '@/lib/compatibility/freeReport/buildNarrative'
import { buildYearCalendar } from '@/lib/destiny/yearReport/calendarModel'
import { isYearReportEnabled, YEAR_REPORT_TARGET_YEAR } from '@/lib/destiny/yearReport/config'
import type { Area } from '@/lib/destiny/yearReport/areas'
import { buildCrossTimeline } from '@/lib/destiny/yearReport/crossTimeline'
import { buildYearReportFacts } from '@/lib/destiny/yearReport/facts'
import { normalizeYearReportInput } from '@/lib/destiny/yearReport/input'
import { tarotDeck } from '@/lib/tarot/data'
import { TAROT_REVERSED_BYTE_THRESHOLD } from '@/lib/tarot/reversedProbability'
import { dice } from '../toon/stage/geometry'
import { TOON_ANIMALS, type ToonAnimal } from '../toon/types'
import type { MonthMark } from './types'

/* ------------------------------------------------------------------ made-up people */

export interface City {
  name: string
  latitude: number
  longitude: number
  timeZone: string
}

const CITIES: readonly City[] = [
  { name: 'Chicago', latitude: 41.8781, longitude: -87.6298, timeZone: 'America/Chicago' },
  { name: 'Boston', latitude: 42.3601, longitude: -71.0589, timeZone: 'America/New_York' },
  { name: 'Seattle', latitude: 47.6062, longitude: -122.3321, timeZone: 'America/Los_Angeles' },
  { name: 'Houston', latitude: 29.7604, longitude: -95.3698, timeZone: 'America/Chicago' },
  { name: 'Denver', latitude: 39.7392, longitude: -104.9903, timeZone: 'America/Denver' },
  { name: 'Atlanta', latitude: 33.749, longitude: -84.388, timeZone: 'America/New_York' },
  { name: 'Portland', latitude: 45.5152, longitude: -122.6784, timeZone: 'America/Los_Angeles' },
  { name: 'Brooklyn', latitude: 40.6782, longitude: -73.9442, timeZone: 'America/New_York' },
  { name: 'Austin', latitude: 30.2672, longitude: -97.7431, timeZone: 'America/Chicago' },
  { name: 'San Diego', latitude: 32.7157, longitude: -117.1611, timeZone: 'America/Los_Angeles' },
  { name: 'Detroit', latitude: 42.3314, longitude: -83.0458, timeZone: 'America/Detroit' },
  { name: 'Miami', latitude: 25.7617, longitude: -80.1918, timeZone: 'America/New_York' },
  { name: 'St. Louis', latitude: 38.627, longitude: -90.1994, timeZone: 'America/Chicago' },
  { name: 'Salt Lake City', latitude: 40.7608, longitude: -111.891, timeZone: 'America/Denver' },
  { name: 'Columbus', latitude: 39.9612, longitude: -82.9988, timeZone: 'America/New_York' },
]

export interface MadeUpPerson {
  /** 'YYYY-MM-DD' */
  birthDate: string
  /** 'HH:MM' */
  birthTime: string
  gender: 'female' | 'male'
  city: City
  animal: ToonAnimal
}

const pad = (n: number): string => String(n).padStart(2, '0')

/**
 * Birth years of the made-up people: grown-ups, all twelve animals but the Horse, whose shirt carries the number of
 * its own year and would be read as a fact of the card.
 */
const YEARS: readonly number[] = Array.from({ length: 20 }, (_, i) => 1984 + i).filter(
  (year) => (year - 4) % 12 !== 6
)

/** The Korean zodiac animal of a birth year. Good from 21 February on, whatever day the year turns. */
const animalOf = (year: number): ToonAnimal => TOON_ANIMALS[(((year - 4) % 12) + 12) % 12]

/**
 * A birth nobody gave us: the same word always makes the same person. Nobody from January or February, where the
 * animal depends on the day, and no birth near midnight.
 */
export function madeUpPerson(seed: string): MadeUpPerson {
  const roll = dice(`example person|${seed}`)
  const among = (from: number, to: number): number => from + Math.floor(roll() * (to - from + 1))
  for (let i = 0; i < 3; i++) roll()
  const year = YEARS[among(0, YEARS.length - 1)]
  return {
    birthDate: `${year}-${pad(among(3, 12))}-${pad(among(1, 28))}`,
    birthTime: `${pad(among(5, 21))}:${pad(among(0, 11) * 5)}`,
    gender: roll() < 0.5 ? 'female' : 'male',
    city: CITIES[among(0, CITIES.length - 1)],
    animal: animalOf(year),
  }
}

/* ------------------------------------------------------------------ calendar */

export interface MonthFacts {
  /** 'YYYY-MM' */
  ym: string
  /** 'January' */
  name: string
  firstDow: number
  marks: MonthMark[]
  good: number
  easy: number
  /** Day of the month, its kind, and the name the page gives it ('Best day for a date'). */
  best: { day: number; kind: KindId; title: string }
}

/** The month as /calendar shows it. null: no best day with a kind in this month. */
export async function monthFacts(
  p: MadeUpPerson,
  ym: string,
  now: Date
): Promise<MonthFacts | null> {
  const birth = {
    birthDate: p.birthDate,
    birthTime: p.birthTime,
    gender: p.gender,
    latitude: p.city.latitude,
    longitude: p.city.longitude,
    timeZone: p.city.timeZone,
  }
  const month = await loadPlainMonth({
    birth,
    natal: () => buildNatalContext({ ...birth, now }),
    ym,
    locale: 'en',
    timeUnknown: false,
    now,
    // a made-up person is nobody's visit: nothing is kept in the calendar's store
    cacheTag: null,
    deferWrite: () => {},
  })
  const day = month.days.find((d) => d.k === 'best')
  const acts = day?.acts
  // A day that is good for everything has no name of its own: another person makes the better picture.
  if (!day || !acts?.kind || acts.kind === 'any' || !acts.title || acts.side !== 'do') return null
  const mark: Partial<Record<(typeof month.days)[number]['k'], MonthMark>> = {
    best: 'b',
    good: 'g',
    easy: 'e',
  }
  return {
    ym,
    name: month.name,
    firstDow: month.firstDow,
    marks: month.days.map((d) => mark[d.k] ?? '-'),
    good: month.days.filter((d) => d.k === 'good').length,
    easy: month.days.filter((d) => d.k === 'easy').length,
    best: { day: day.d, kind: acts.kind, title: acts.title },
  }
}

/* ------------------------------------------------------------------ 2027 */

export interface YearFacts {
  /** How often in the year both readings point at the same part of life. */
  count: number
  /** The free part of the page, 'YYYY-MM-DD'. */
  first: { from: string; to: string; area: Area }
  /** All of them in time. The page shows when they are, and says what they are about only for the first. */
  weeks: Array<{ from: string; to: string; free: boolean }>
}

/** The free part of /2027. null: not on sale, or the page would show no result either. */
export async function yearFacts(p: MadeUpPerson, now: Date): Promise<YearFacts | null> {
  if (!isYearReportEnabled()) return null
  const input = normalizeYearReportInput(
    {
      birthDate: p.birthDate,
      birthTime: p.birthTime,
      birthTimeUnknown: false,
      gender: p.gender,
      latitude: p.city.latitude,
      longitude: p.city.longitude,
      timezone: p.city.timeZone,
      birthCityUnknown: false,
    },
    p.city.timeZone,
    YEAR_REPORT_TARGET_YEAR
  )
  const facts = await buildYearReportFacts(input.factsInput, {
    now,
    targetYear: YEAR_REPORT_TARGET_YEAR,
  })
  if (facts.degraded) return null
  const cross = buildCrossTimeline(facts)
  const { stretches } = buildYearCalendar(cross, facts, cross.datesTz, now)
  const first = stretches[0]
  if (!first) return null
  return {
    count: stretches.length,
    first: { from: first.from, to: first.to, area: first.area },
    weeks: stretches.map((s) => ({ from: s.from, to: s.to, free: s.ref === first.ref })),
  }
}

/* ------------------------------------------------------------------ couple */

export interface CoupleFacts {
  score: number
  grade: string
  /** What lifts the score and what weighs on it, as the page names them. */
  lifts: Array<{ label: string; score: number }>
  weighs: Array<{ label: string; score: number }>
}

/** The free couple result. null: the page would show no number. */
export async function coupleFacts(
  a: MadeUpPerson,
  b: MadeUpPerson,
  now: Date
): Promise<CoupleFacts | null> {
  const seed = (p: MadeUpPerson) => ({
    birthDate: p.birthDate,
    birthTime: p.birthTime,
    gender: p.gender,
    latitude: p.city.latitude,
    longitude: p.city.longitude,
    timezone: p.city.timeZone,
  })
  const saju = collectCompatSajuFacts(seed(a), seed(b), now)
  const sky = await collectCompatAstroFacts(seed(a), seed(b))
  if (!sky) return null
  const report = buildCompatReport({
    astroA: sky.a.natal,
    astroB: sky.b.natal,
    pillarsA: saju.a.synastryPillars,
    pillarsB: saju.b.synastryPillars,
    timeUnknownA: false,
    timeUnknownB: false,
    genderA: a.gender,
    genderB: b.gender,
    lang: 'en',
  })
  const view = buildFreeCompatNarrative(report, { labelA: 'A', labelB: 'B', lang: 'en' })
  if (view.overallScore == null || !view.overallGrade || !view.scoreDrivers) return null
  return {
    score: view.overallScore,
    grade: view.overallGrade,
    lifts: view.scoreDrivers.lifts,
    weighs: view.scoreDrivers.weighs,
  }
}

/* ------------------------------------------------------------------ card of the day */

export interface CardFacts {
  id: number
  name: string
  reversed: boolean
  /** The first three words of the card, as the page names them. */
  keywords: string[]
}

/** The card /tarot/daily gives this visitor on this date (api/tarot/daily, drawDaily). */
export function cardFacts(visitor: string, date: string): CardFacts {
  const h = createHash('sha256').update(`${visitor}:${date}`).digest()
  const card = tarotDeck[h.readUInt32BE(0) % tarotDeck.length]
  const reversed = h[4] < TAROT_REVERSED_BYTE_THRESHOLD
  return {
    id: card.id,
    name: card.name,
    reversed,
    keywords: (reversed ? card.reversed : card.upright).keywords.slice(0, 3),
  }
}
