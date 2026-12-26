/**
 * What Western astrology can say about one date of one birth chart, beyond the exact angles of dayFacts.ts:
 * how long the Moon stands in each house, which planet rules a house, and, without a birth time, which angles
 * are a fact whatever the hour of birth was.
 *
 * It is asked when the page's month is built, not when the engine's cells are: a new field in the cells would
 * need a new engine version, and that would throw away every month people have stored.
 */

import { SIGN_RULERS_BY_SIGN } from '@/lib/astrology/foundation/dignities'
import { resolveBirthInstantFromDate } from '@/lib/datetime/resolveBirthInstant'
import {
  exactFastContacts,
  localHourUtc,
  skyLongitudeAt,
  sweLongitudeAt,
  type ExactContact,
} from './exactContacts'

/** One exact angle of a fast body to a birth planet on this date. */
export interface SkyAngle {
  body: string
  target: string
  aspect: 'conjunction' | 'sextile' | 'square' | 'trine' | 'opposition'
  /** inferAspectPolarity: above 0 good, below 0 hard. */
  polarity: number
  /** 'HH:MM' where the reader is. Without a birth time: the earliest possible minute, never shown. */
  time: string
  /** Without a birth time: the latest possible minute. */
  latest?: string
  /** The house the moving body stands in (1 to 12). null: not known. */
  house: number | null
}

export interface DaySky {
  /** The exact angles of the date, in the order of time. Without a birth time only the ones that are sure. */
  angles: readonly SkyAngle[]
  /** Without a birth time: birth planets that get an angle on this date for some hours of birth only. */
  maybe: ReadonlySet<string>
  /** The angles behind `maybe`: they can hold against a sure one. */
  loose?: readonly SkyAngle[]
  /** Minutes the Moon stands in each house between 6 am and midnight. null: the houses are not known. */
  moon: Readonly<Partial<Record<number, number>>> | null
  /** The planet that rules each house. null: the houses are not known. */
  rulers: Readonly<Record<number, string>> | null
  /** What is missing for the houses. */
  missing: 'time' | 'place' | null
}

const SIGNS = [
  'Aries',
  'Taurus',
  'Gemini',
  'Cancer',
  'Leo',
  'Virgo',
  'Libra',
  'Scorpio',
  'Sagittarius',
  'Capricorn',
  'Aquarius',
  'Pisces',
] as const

/**
 * The planet that rules each house: whole signs counted from the rising sign, the old rulers (Mars for
 * Scorpio, Saturn for Aquarius, Jupiter for Pisces), as in the rest of the engine.
 */
export function houseRulers(rising: string): Readonly<Record<number, string>> | null {
  const from = (SIGNS as readonly string[]).indexOf(rising)
  if (from < 0) return null
  return Object.fromEntries(
    SIGNS.map((_, i) => [i + 1, SIGN_RULERS_BY_SIGN[SIGNS[(from + i) % 12]]])
  )
}

const MINUTE = 60_000
const signOf = (longitude: number) => Math.floor((((longitude % 360) + 360) % 360) / 30)

/** Minutes from 6 am to midnight that the Moon spends in each sign (0 = Aries). */
function moonSigns(dateIso: string, timeZone: string): [sign: number, minutes: number][] {
  const from = localHourUtc(dateIso, timeZone, 6)
  const to = localHourUtc(dateIso, timeZone, 24)
  const at = (t: number) => signOf(skyLongitudeAt('Moon', t))
  const [first, last] = [at(from), at(to)]
  if (first === last) return [[first, (to - from) / MINUTE]]
  // Eighteen hours are at most 11.5 degrees of the Moon: one change, never two.
  let [a, b] = [from, to]
  while (b - a > MINUTE) {
    const m = Math.floor((a + b) / 2 / MINUTE) * MINUTE
    if (m <= a || m >= b) break
    if (at(m) === first) a = m
    else b = m
  }
  return [
    [first, (b - from) / MINUTE],
    [last, (to - b) / MINUTE],
  ]
}

/** The birth planets that stand for a thing and do not need the hour of birth to within a few minutes. */
const TARGETS = ['Venus', 'Jupiter', 'Mercury', 'Saturn', 'Mars'] as const
/** From the first to the last minute of the birth date. The planets move evenly between them. */
const HOURS = [
  [0, 1],
  [6, 0],
  [12, 0],
  [18, 0],
  [23, 59],
] as const
/**
 * Two planets that both move fast: the engine leaves their angles out without a birth time (dayCrossOfCell),
 * so this does too.
 */
const QUICK: ReadonlySet<string> = new Set(['Sun', 'Mercury', 'Venus', 'Mars'])

interface Found {
  angle: SkyAngle & { latest: string }
  date: string
  hours: number
}
/** Every angle that falls on one of the dates for at least one hour of birth. */
function anglesOfAnyHour(
  birthDate: string,
  birthZone: string,
  dates: readonly string[],
  timeZone: string
): Found[] {
  const found = new Map<string, Found>()
  const sorted = [...dates].sort()
  for (const [hour, minute] of HOURS) {
    const at = resolveBirthInstantFromDate(birthDate, hour, minute, birthZone).utc.getTime()
    const contacts = exactFastContacts({
      points: TARGETS.map((name) => ({ name, longitude: sweLongitudeAt(name, at) })),
      ascLongitude: null,
      timeZone,
      firstDate: sorted[0],
      lastDate: sorted[sorted.length - 1],
    })
    for (const { date, body, target, aspect, polarity, time } of contacts) {
      const key = `${date}|${body}|${aspect}|${target}`
      const f = found.get(key)
      if (!f) {
        const angle = { body, target, aspect, polarity, time, latest: time, house: null }
        found.set(key, { angle, date, hours: 1 })
        continue
      }
      f.hours++
      if (time < f.angle.time) f.angle.time = time
      if (time > f.angle.latest) f.angle.latest = time
    }
  }
  return [...found.values()]
}

export interface MonthSkyInput {
  /** The dates of the month 'YYYY-MM-DD', and the zone their days are counted in. */
  dates: readonly string[]
  timeZone: string
  /** The engine's exact angles of a date (dayFacts.contacts). Used only with a birth time. */
  contactsOf: (iso: string) => readonly ExactContact[] | undefined
  natal: {
    birthDate: string
    /** null: unknown. */
    birthTime: string | null
    birthZone: string
    /** The rising sign. null: the birth time or the birth place is unknown, so there are no houses. */
    asc: string | null
  }
}

/** The sky of every date, for one birth. Pure: the same input gives the same answer. */
export function monthSky(input: MonthSkyInput): Map<string, DaySky> {
  const { dates, timeZone, contactsOf, natal } = input
  const out = new Map<string, DaySky>()
  if (!natal.birthTime) {
    const all = anglesOfAnyHour(natal.birthDate, natal.birthZone, dates, timeZone)
    const sure = (f: Found) =>
      f.hours === HOURS.length && !(QUICK.has(f.angle.body) && QUICK.has(f.angle.target))
    for (const iso of dates) {
      const day = all.filter((f) => f.date === iso)
      const loose = day.filter((f) => !sure(f)).map((f) => f.angle)
      out.set(iso, {
        angles: day
          .filter(sure)
          .map((f) => f.angle)
          .sort((a, b) => a.time.localeCompare(b.time)),
        maybe: new Set(loose.map((a) => a.target)),
        loose,
        moon: null,
        rulers: null,
        missing: 'time',
      })
    }
    return out
  }
  const rulers = natal.asc ? houseRulers(natal.asc) : null
  const rising = (SIGNS as readonly string[]).indexOf(natal.asc ?? '')
  for (const iso of dates) {
    out.set(iso, {
      angles: (contactsOf(iso) ?? []).map(({ body, target, aspect, polarity, time, house }) => ({
        body,
        target,
        aspect,
        polarity,
        time,
        house,
      })),
      maybe: new Set(),
      moon: rulers
        ? Object.fromEntries(
            moonSigns(iso, timeZone).map(([sign, minutes]) => [
              ((sign - rising + 12) % 12) + 1,
              minutes,
            ])
          )
        : null,
      rulers,
      missing: rulers ? null : 'place',
    })
  }
  return out
}
