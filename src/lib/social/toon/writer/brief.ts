// src/lib/social/toon/writer/brief.ts
//
// What is true on a day, for one series: the calendar, the sky from our own engine (US Eastern time), the
// zodiac year, the meaning of the cards. The writer may joke with these facts and must not invent others;
// validate.ts reads the same tables to refuse a wrong date, a wrong Moon or a wrong pair of animals.
//
// Pure: everything follows from the date that is handed in, no clock.

import { localHourUtc, skyLongitudeAt, sweLongitudeAt } from '@/lib/calendar-engine/exactContacts'
import { logger } from '@/lib/logger'
import { BRANCHES } from '@/lib/saju/constants'
import { computeDayPillarIndices } from '@/lib/saju/dayPillar'
import { SOCIAL_DAY_TIMEZONE } from '../../dayKey'
import { LUNAR_NEW_YEAR_US, koreanSeollal, usHolidayName } from '../../holidays'
import { TOON_ANIMALS } from '../types'
import type { ToonAnimal, ToonFormat, ToonSeries, ToonWho } from '../types'
import { TOON_BIBLE, capital } from './bible'
import { dayNumber, takeFromShelf } from './shelf'

const DAY_MS = 86_400_000

export const addDays = (date: string, n: number): string =>
  new Date((dayNumber(date) + n) * DAY_MS).toISOString().slice(0, 10)

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const
const WEEKDAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
] as const

/** 'February 6' */
export const monthDay = (date: string): string =>
  `${MONTHS[Number(date.slice(5, 7)) - 1]} ${Number(date.slice(8, 10))}`
const weekday = (date: string): string => WEEKDAYS[new Date(dayNumber(date) * DAY_MS).getUTCDay()]
const dayLabel = (date: string): string => `${weekday(date)}, ${monthDay(date)}`

/** The same comic is shown on the other platform up to this many days later, so "today" would be wrong. */
export const SHOWN_AGAIN_DAYS = 2

/* ------------------------------------------------------------------ days */

/** Days on which jokes about the day itself (and Death, the Tower, the Devil) are out of place. */
export function solemnDay(date: string): string | null {
  const fixed: Record<string, string> = {
    '06-19': 'Juneteenth',
    '09-11': 'the anniversary of September 11',
    '11-11': 'Veterans Day',
  }
  const name = fixed[date.slice(5)] ?? usHolidayName(date)
  if (!name) return null
  return ['Martin Luther King Jr. Day', 'Memorial Day'].includes(name) ||
    fixed[date.slice(5)] !== undefined
    ? name
    : null
}

/** A solemn day on which this comic is seen: the day itself or the day of the second showing. */
export function quietDay(date: string): { date: string; name: string } | null {
  for (const d of [date, addDays(date, SHOWN_AGAIN_DAYS)]) {
    const name = solemnDay(d)
    if (name) return { date: d, name }
  }
  return null
}

/** People who stay at home on a solemn day. */
export const NOT_ON_SOLEMN_DAYS: ReadonlySet<ToonWho> = new Set<ToonWho>([
  'death',
  'tower',
  'devil',
])

function nthSunday(year: number, month: number, n: number): string {
  const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay()
  const d = 1 + ((7 - first) % 7) + (n - 1) * 7
  return `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/** Light days a joke can hang on, beyond the public holidays. */
function lightDay(date: string): string | null {
  const y = Number(date.slice(0, 4))
  const fixed: Record<string, string> = {
    '01-02': 'the second day of the new year, when most new plans are still alive',
    '02-02': 'Groundhog Day',
    '02-29': 'the leap day',
    '03-14': 'Pi Day',
    '04-01': "April Fools' Day",
    '12-26': 'the day after Christmas, the day of leftovers',
  }
  if (date === nthSunday(y, 3, 2)) return 'the clocks go forward by one hour in most of the US'
  if (date === nthSunday(y, 11, 1)) return 'the clocks go back by one hour in most of the US'
  return fixed[date.slice(5)] ?? null
}

/** Names of days between `date` and `date + days`. */
export function daysAhead(date: string, days = 9): Array<{ date: string; name: string }> {
  const out: Array<{ date: string; name: string }> = []
  for (let i = 0; i <= days; i++) {
    const d = addDays(date, i)
    const name = solemnDay(d) ?? usHolidayName(d) ?? lightDay(d) ?? seasonStart(d)
    if (name) out.push({ date: d, name })
  }
  return out
}

/* ------------------------------------------------------------------- sky */

export const SIGN_NAMES = [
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
type SignName = (typeof SIGN_NAMES)[number]

const HOUR = 3_600_000
const at = (date: string, hour: number): number => localHourUtc(date, SOCIAL_DAY_TIMEZONE, hour)
const norm = (x: number): number => ((x % 360) + 360) % 360
const turned = (x: number): number => (norm(x) > 180 ? norm(x) - 360 : norm(x))
const signAt = (lon: number): SignName => SIGN_NAMES[Math.floor(norm(lon) / 30)]
const localDate = (utcMs: number): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: SOCIAL_DAY_TIMEZONE }).format(new Date(utcMs))

/** First moment after `from` (to about a minute) at which `test` is true; null = not before `to`. */
function firstTrue(
  from: number,
  to: number,
  step: number,
  test: (t: number) => boolean
): number | null {
  for (let t = from; t < to; t += step) {
    if (!test(t + step)) continue
    let [a, b] = [t, t + step]
    while (b - a > 60_000) {
      const m = (a + b) / 2
      if (test(m)) b = m
      else a = m
    }
    return b
  }
  return null
}

export interface MoonStay {
  sign: SignName
  /** first and last calendar day in US Eastern time */
  from: string
  to: string
}

/** The stays of the Moon that touch the days from `date` to `date + days`. */
export function moonStays(date: string, days = SHOWN_AGAIN_DAYS): MoonStay[] {
  const lon = (t: number) => skyLongitudeAt('Moon', t)
  const out: MoonStay[] = []
  const end = at(addDays(date, days), 24)
  let t = at(date, 0)
  // walk back to the entry of the first stay
  const first = signAt(lon(t))
  let entry = t
  for (let i = 0; i < 40 && signAt(lon(entry - 2 * HOUR)) === first; i++) entry -= 2 * HOUR
  while (t < end) {
    const sign = signAt(lon(t))
    const next = firstTrue(t, t + 4 * DAY_MS, 2 * HOUR, (x) => signAt(lon(x)) !== sign)
    if (next === null) break
    out.push({ sign, from: localDate(entry), to: localDate(next) })
    t = entry = next
  }
  return out
}

/** New, first quarter, full and last quarter Moon between two days, as US Eastern dates. */
export function moonPhases(date: string, days: number): Array<{ date: string; name: string }> {
  const gap = (t: number) => norm(skyLongitudeAt('Moon', t) - skyLongitudeAt('Sun', t))
  const names = ['new Moon', 'half Moon, growing', 'full Moon', 'half Moon, shrinking'] as const
  const out: Array<{ date: string; name: string }> = []
  const end = at(addDays(date, days), 24)
  for (let t = at(date, 0); t < end; t += 6 * HOUR) {
    const [a, b] = [Math.floor(gap(t) / 90), Math.floor(gap(t + 6 * HOUR) / 90)]
    if (a === b) continue
    const when = firstTrue(t, t + 6 * HOUR, HOUR, (x) => Math.floor(gap(x) / 90) === b)
    if (when !== null && when < end) out.push({ date: localDate(when), name: names[b] })
  }
  return out
}

/** The first day of a season (the Sun crosses 0, 90, 180 or 270 degrees), in US Eastern time. */
function seasonStart(date: string): string | null {
  const names = [
    'the first day of spring, day and night are almost equally long',
    'the first day of summer, the longest day of the year in the US',
    'the first day of fall, day and night are almost equally long',
    'the first day of winter, the longest night of the year in the US',
  ]
  const month = Number(date.slice(5, 7))
  if (month % 3 !== 0) return null
  try {
    const q = (t: number) => Math.floor(norm(sweLongitudeAt('Sun', t)) / 90)
    const [a, b] = [q(at(date, 0)), q(at(date, 24))]
    return a === b ? null : names[b]
  } catch {
    return null
  }
}

type Walker = 'Mercury' | 'Venus' | 'Mars' | 'Jupiter' | 'Saturn'
export interface BackwardSpell {
  body: Walker
  from: string
  to: string
}

const spellCache = new Map<string, BackwardSpell[]>()

/** The stretches between two days in which a planet seems to move backward, seen from Earth. */
export function backwardSpells(body: Walker, first: string, last: string): BackwardSpell[] {
  const key = `${body}:${first}:${last}`
  const known = spellCache.get(key)
  if (known) return known
  const back = (t: number) =>
    turned(sweLongitudeAt(body, t + 3 * HOUR) - sweLongitudeAt(body, t - 3 * HOUR)) < 0
  const out: BackwardSpell[] = []
  const end = at(last, 24)
  let t = at(first, 0)
  let start: number | null = back(t) ? t : null
  while (t < end) {
    const now = start !== null
    const turn = firstTrue(t, end, DAY_MS, (x) => back(x) !== now)
    if (turn === null) break
    if (start === null) start = turn
    else {
      out.push({ body, from: localDate(start), to: localDate(turn) })
      start = null
    }
    t = turn
  }
  spellCache.set(key, out)
  return out
}

/** Mercury's spells around a day: the running one or the last one, and the next one. */
export function mercuryDates(date: string): {
  now: BackwardSpell | null
  next: BackwardSpell | null
} {
  // whole quarters, so that a month of days shares one calculation
  const q = Math.floor((Number(date.slice(5, 7)) - 1) / 3)
  const y = Number(date.slice(0, 4))
  const first = q === 0 ? `${y - 1}-10-01` : `${y}-${String(q * 3 - 2).padStart(2, '0')}-01`
  const spells = backwardSpells('Mercury', first, addDays(first, 366))
  return {
    now: spells.find((s) => s.from <= date && date <= s.to) ?? null,
    next: spells.find((s) => s.from > date) ?? null,
  }
}

const SKY_TRUTHS: readonly string[] = [
  'Mercury never moves backward. Seen from Earth it only looks that way, three or four times a year, for about three weeks.',
  'The Moon stays in one star sign for about two and a half days.',
  'Saturn needs about 29 years for one lap. That is why people talk about "Saturn coming back" at 29.',
  'A day on Venus is longer than a year on Venus.',
  'A day on Mars is about 40 minutes longer than a day on Earth.',
  'A year on Mercury has 88 days.',
  'Jupiter spends about one year in each star sign.',
  'The Moon always shows Earth the same side.',
  'Almost all the mass of the solar system is in the Sun: more than 99 percent.',
  'Jupiter has a storm that is wider than the Earth. People have watched it for well over a hundred years.',
  'Venus is the brightest planet in the sky. She is often the first light you see in the evening or the last one in the morning.',
  'Mercury is the planet of Gemini and Virgo: one talks, the other corrects.',
]

function skyFacts(date: string): string[] {
  const out: string[] = []
  try {
    const stays = moonStays(date)
    out.push(
      `The Moon by date (US Eastern time): ${stays
        .map((s) => `${s.sign} from ${monthDay(s.from)} to ${monthDay(s.to)}`)
        .join('; ')}.`
    )
    const phases = moonPhases(date, 12)
    if (phases.length > 0) {
      out.push(`Coming up: ${phases.map((p) => `${p.name} on ${dayLabel(p.date)}`).join('; ')}.`)
    }
    const m = mercuryDates(date)
    if (m.now) {
      out.push(
        `Mercury SEEMS to move backward from ${monthDay(m.now.from)} to ${monthDay(m.now.to)}. He is in the middle of it, and very tired of the subject.`
      )
    } else if (m.next) {
      out.push(
        `Mercury is moving forward like everybody else. The next time it only LOOKS as if he moves backward: ${monthDay(m.next.from)} to ${monthDay(m.next.to)}, ${m.next.from.slice(0, 4)}. So right now every complaint about him is made up.`
      )
    }
    const year = Number(date.slice(0, 4))
    for (const body of ['Venus', 'Mars'] as const) {
      const spell = backwardSpells(body, `${year - 1}-07-01`, `${year + 1}-06-30`).find(
        (s) => s.from <= addDays(date, 30) && s.to >= date
      )
      if (spell) {
        out.push(
          `${body} also seems to move backward, from ${monthDay(spell.from)} to ${monthDay(spell.to)}. Nobody ever blames ${body}.`
        )
      }
    }
    out.push(
      `The Sun is in ${signAt(sweLongitudeAt('Sun', at(date, 12)))}: birthday season for that sign.`
    )
  } catch (error) {
    // without the ephemeris the comics still have their timeless facts
    logger.warn('[social/toon] no sky facts', {
      reason: error instanceof Error ? error.name : 'unknown',
    })
  }
  return out
}

/* --------------------------------------------------------------- animals */

/** Animals that sit across from each other on the zodiac wheel (they clash). */
export const OPPOSITES: ReadonlyArray<readonly [ToonAnimal, ToonAnimal]> = [
  ['rat', 'horse'],
  ['ox', 'goat'],
  ['tiger', 'monkey'],
  ['rabbit', 'rooster'],
  ['dragon', 'dog'],
  ['snake', 'pig'],
]
/** Teams of three. */
export const TEAMS: ReadonlyArray<readonly [ToonAnimal, ToonAnimal, ToonAnimal]> = [
  ['rat', 'dragon', 'monkey'],
  ['ox', 'snake', 'rooster'],
  ['tiger', 'horse', 'dog'],
  ['rabbit', 'goat', 'pig'],
]
/** Secret best friends (the six harmonies). */
export const SECRET_FRIENDS: ReadonlyArray<readonly [ToonAnimal, ToonAnimal]> = [
  ['rat', 'ox'],
  ['tiger', 'pig'],
  ['rabbit', 'dog'],
  ['dragon', 'rooster'],
  ['snake', 'monkey'],
  ['horse', 'goat'],
]
/** The two hours of the day that belong to each animal in the old calendar. */
export const ANIMAL_HOURS: Record<ToonAnimal, string> = {
  rat: '11 PM to 1 AM',
  ox: '1 to 3 AM',
  tiger: '3 to 5 AM',
  rabbit: '5 to 7 AM',
  dragon: '7 to 9 AM',
  snake: '9 to 11 AM',
  horse: '11 AM to 1 PM',
  goat: '1 to 3 PM',
  monkey: '3 to 5 PM',
  rooster: '5 to 7 PM',
  dog: '7 to 9 PM',
  pig: '9 to 11 PM',
}

/** Animal of a zodiac year (the year that starts at Lunar New Year). */
export const animalOfYear = (year: number): ToonAnimal =>
  TOON_ANIMALS[(((year - 4) % 12) + 12) % 12]

/** First day of the zodiac year in the US; before our table the Korean date, which is the same or one later. */
export const newYearOf = (year: number): string | null =>
  LUNAR_NEW_YEAR_US[year] ?? koreanSeollal(year)

/** The animal in charge on a day, and the hand-over that comes next. */
export function animalInCharge(date: string): {
  animal: ToonAnimal
  next: { animal: ToonAnimal; from: string } | null
} {
  const y = Number(date.slice(0, 4))
  const start = newYearOf(y)
  const year = start !== null && date >= start ? y : y - 1
  const nextStart = newYearOf(year + 1)
  return {
    animal: animalOfYear(year),
    next: nextStart ? { animal: animalOfYear(year + 1), from: nextStart } : null,
  }
}

const nameOf = (a: ToonAnimal): string => capital(TOON_BIBLE[a].name.replace(/^the /, ''))

/** The animal of a single day in the old Korean calendar. */
export function animalOfDay(date: string): ToonAnimal {
  const [y, m, d] = date.split('-').map(Number)
  const { branchIndex } = computeDayPillarIndices(y, m, d)
  return TOON_ANIMALS[branchIndex % BRANCHES.length]
}

function animalTruths(): string[] {
  const out: string[] = []
  for (const [a, b] of OPPOSITES) {
    out.push(
      `On the zodiac wheel the ${nameOf(a)} and the ${nameOf(b)} sit exactly across from each other. They get on each other's nerves.`
    )
  }
  for (const t of TEAMS) {
    out.push(`A team of three: ${t.map((a) => `the ${nameOf(a)}`).join(', ')}.`)
  }
  for (const [a, b] of SECRET_FRIENDS) {
    out.push(`Secret best friends in the old calendar: the ${nameOf(a)} and the ${nameOf(b)}.`)
  }
  for (const a of TOON_ANIMALS) {
    out.push(`In the old calendar the hours from ${ANIMAL_HOURS[a]} belong to the ${nameOf(a)}.`)
  }
  for (const a of TOON_ANIMALS) {
    const years = [1984, 1985, 1986, 1987, 1988, 1989, 1990, 1991, 1992, 1993, 1994, 1995, 1996]
      .concat([1997, 1998, 1999, 2000, 2001, 2002, 2003, 2004, 2005, 2006])
      .filter((y) => animalOfYear(y) === a)
    out.push(
      `Born in ${years.join(' or ')}: ${nameOf(a)} (in January or early February the year before may count).`
    )
  }
  return out
}

function animalFacts(date: string): string[] {
  const { animal, next } = animalInCharge(date)
  const out = [
    `The ${nameOf(animal)} is in charge of the house (the zodiac year of the ${nameOf(animal)}).`,
  ]
  if (next) {
    const y = Number(next.from.slice(0, 4))
    const seollal = koreanSeollal(y)
    out.push(
      `The ${nameOf(next.animal)} takes over on Lunar New Year, ${monthDay(next.from)}, ${y} in the US${
        seollal && seollal !== next.from ? ` (${monthDay(seollal)} in Korea)` : ''
      }.${next.animal === 'goat' ? ' The Goat did not ask for it.' : ''}`
    )
  }
  const today = animalOfDay(date)
  out.push(
    `In the old Korean calendar every single day belongs to an animal too: ${monthDay(date)} is a ${nameOf(today)} day.`
  )
  return out
}

/* ----------------------------------------------------------------- cards */

export interface MajorCard {
  name: string
  /** what the card stands for, in plain words */
  up: string
  /** the same, card upside down */
  down: string
  /** who plays this card */
  who: ToonWho
}

/** The 22 great cards. Index = number of the card. */
export const MAJOR_CARDS: readonly MajorCard[] = [
  { name: 'The Fool', up: 'a fresh start, a leap', down: 'jumping before looking', who: 'fool' },
  {
    name: 'The Magician',
    up: 'you have the tools, use them',
    down: 'big talk, no plan',
    who: 'jess',
  },
  {
    name: 'The High Priestess',
    up: 'you know it already',
    down: 'secrets, ignoring your gut',
    who: 'priestess',
  },
  {
    name: 'The Empress',
    up: 'care, growth, comfort',
    down: 'mothering everybody but yourself',
    who: 'empress',
  },
  {
    name: 'The Emperor',
    up: 'order, rules, structure',
    down: 'control for the sake of it',
    who: 'saturn',
  },
  {
    name: 'The Hierophant',
    up: 'tradition, the proper way',
    down: 'doing it your own way',
    who: 'ox',
  },
  {
    name: 'The Lovers',
    up: 'a choice of the heart',
    down: 'two people, two different plans',
    who: 'venus',
  },
  { name: 'The Chariot', up: 'drive, willpower', down: 'full speed, no direction', who: 'horse' },
  {
    name: 'Strength',
    up: 'patience, a soft kind of courage',
    down: 'doubting yourself',
    who: 'jess',
  },
  {
    name: 'The Hermit',
    up: 'time alone, looking inside',
    down: 'hiding from people',
    who: 'hermit',
  },
  {
    name: 'Wheel of Fortune',
    up: 'things turn, a turning point',
    down: 'holding the wheel still',
    who: 'fool',
  },
  { name: 'Justice', up: 'fairness, the plain truth', down: 'excuses', who: 'queen' },
  { name: 'The Hanged Man', up: 'waiting, seeing it differently', down: 'stalling', who: 'hanged' },
  {
    name: 'Death',
    up: 'an ending that makes room, change; not a death',
    down: 'holding on to something that is over',
    who: 'death',
  },
  {
    name: 'Temperance',
    up: 'the right amount, balance',
    down: 'too much of everything',
    who: 'empress',
  },
  {
    name: 'The Devil',
    up: 'temptation, a habit that owns you',
    down: 'letting go of it',
    who: 'devil',
  },
  {
    name: 'The Tower',
    up: 'a sudden change, a shaky plan falls',
    down: 'seeing it coming and not moving',
    who: 'tower',
  },
  {
    name: 'The Star',
    up: 'hope, calm after the noise',
    down: 'being hard on yourself',
    who: 'jess',
  },
  { name: 'The Moon', up: 'things look different at night', down: 'the fog lifts', who: 'moon' },
  { name: 'The Sun', up: 'joy, being seen', down: 'forgetting to have fun', who: 'sun' },
  { name: 'Judgement', up: 'a wake-up call', down: 'pressing snooze on it', who: 'rooster' },
  { name: 'The World', up: 'finished, really finished', down: 'ninety percent done', who: 'jess' },
]

const TAROT_TRUTHS: readonly string[] = [
  'A tarot deck has 78 cards: 22 great ones and 56 small ones.',
  'The Death card almost never stands for a death. It stands for an ending, a change.',
  'The Fool has the number 0.',
  'The Hanged Man hangs by one foot, and his face is completely calm.',
  'The Hermit has the number 9, the Tower 16, Death 13.',
  'Asking the same question again does not make the first answer go away.',
  'A card that lands upside down is read a little differently. Many people simply turn it back.',
]

/** Cards with a face of their own in this cast: the best ones for "pick one of three". */
const CARDS_WITH_A_FACE = [0, 2, 3, 9, 12, 13, 15, 16, 18, 19] as const

/** Three cards of a day, never the same three two days running. */
export function cardsOfDay(date: string, slot = 0): number[] {
  const faces = quietDay(date)
    ? CARDS_WITH_A_FACE.filter((c) => !NOT_ON_SOLEMN_DAYS.has(MAJOR_CARDS[c].who))
    : CARDS_WITH_A_FACE
  return takeFromShelf(faces, (dayNumber(date) + slot) * 3, 3)
}

/* ----------------------------------------------------------------- brief */

const TRUTHS: Record<ToonSeries, readonly string[]> = {
  tarot: TAROT_TRUTHS,
  animals: animalTruths(),
  sky: SKY_TRUTHS,
}

/** True facts for one day and one series, in plain English lines. */
export function toonBrief(date: string, series: ToonSeries): string {
  const lines: string[] = [
    `This comic comes out on ${dayLabel(date)}, ${date.slice(0, 4)}, and is shown again ${SHOWN_AGAIN_DAYS} days later on another app. So never write "today", "tonight", "tomorrow" or "this week" about the calendar or the sky, and never which weekday it is. A date is fine.`,
  ]
  const quiet = quietDay(date)
  if (quiet) {
    lines.push(
      `${monthDay(quiet.date)} is ${quiet.name}. Do not mention it and do not joke about it, about a day off or about sales. Write an ordinary, warm, everyday comic. Death, the Tower and the Devil stay at home.`
    )
  }
  const ahead = daysAhead(date).filter((d) => !solemnDay(d.date))
  if (ahead.length > 0) {
    lines.push(
      `Days that people have in mind: ${ahead
        .map((d) => `${dayLabel(d.date)}: ${d.name}`)
        .join('; ')}. A holiday is never a bad or careful day in our comics.`
    )
  }
  if (series === 'tarot') {
    const three = cardsOfDay(date).map((c) => {
      const m = MAJOR_CARDS[c]
      return `${m.name} (card ${c}): ${m.up}; upside down: ${m.down}`
    })
    lines.push(`Cards that would fit well: ${three.join('. ')}.`)
  }
  if (series === 'animals') lines.push(...animalFacts(date))
  if (series === 'sky') lines.push(...skyFacts(date))
  lines.push(
    ...takeFromShelf(TRUTHS[series], dayNumber(date) * 2, 2).map((t) => `Always true: ${t}`)
  )
  return lines.map((l) => `- ${l}`).join('\n')
}

/* ------------------------------------------------------------------ plan */

/**
 * Every day has a story (strip) and a comic in which the reader looks for herself (her animal among twelve, her
 * card among three). The offsets keep the three series from showing the same kind on the same day.
 */
const FORMAT_CYCLE: Record<ToonSeries, readonly ToonFormat[]> = {
  tarot: ['strip', 'pick', 'spot', 'pick', 'strip', 'pick', 'strip', 'pick'],
  animals: ['twelve', 'strip', 'twelve', 'strip', 'twelve', 'spot', 'twelve', 'strip'],
  sky: ['strip', 'strip', 'strip', 'spot'],
}

/** The week before Lunar New Year, the day itself included: people look for their own animal. */
const NEW_YEAR_WEEK_DAYS = 7
/** The first year with comics. */
const FIRST_YEAR = 2027

function newYearWeek(date: string): boolean {
  const start = newYearOf(Number(date.slice(0, 4)))
  return start !== null && date <= start && date >= addDays(start, -NEW_YEAR_WEEK_DAYS)
}

const cycleFormat = (date: string, series: ToonSeries): ToonFormat => {
  const cycle = FORMAT_CYCLE[series]
  return cycle[dayNumber(date) % cycle.length]
}

/** The kind of comic of a day. */
export function toonFormatOf(date: string, series: ToonSeries): ToonFormat {
  return series === 'animals' && newYearWeek(date) ? 'twelve' : cycleFormat(date, series)
}

/** How many comics of this kind the series had before this day (a counter for the shelf). */
export function occurrenceOf(date: string, series: ToonSeries, format: ToonFormat): number {
  const cycle = FORMAT_CYCLE[series]
  const n = dayNumber(date)
  const perRound = cycle.filter((f) => f === format).length
  const before = cycle.slice(0, n % cycle.length).filter((f) => f === format).length
  let count = Math.floor(n / cycle.length) * perRound + before
  if (series !== 'animals') return count
  // the lists of the weeks before Lunar New Year stand where the cycle had another kind
  for (let year = FIRST_YEAR; year <= Number(date.slice(0, 4)); year++) {
    const start = newYearOf(year)
    if (!start) continue
    for (let i = NEW_YEAR_WEEK_DAYS; i >= 0; i--) {
      const day = addDays(start, -i)
      if (day >= date) break
      const was = cycleFormat(day, series)
      if (was === 'twelve') continue
      if (format === 'twelve') count++
      else if (format === was) count--
    }
  }
  return count
}
