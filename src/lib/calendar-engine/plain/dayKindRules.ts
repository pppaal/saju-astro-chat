/**
 * The thirteen kinds of days: what saju and what Western astrology say about each of them on one date.
 *
 * Every kind has a rule of its own in both systems. The two are asked apart and never prove each other: when
 * both speak about one thing, they say the same about half the time (docs/doctrine/calculation-standards.md).
 *
 *   kind      saju                                               Western astrology
 *   date      day's animal and the birth day, or 도화            birth Venus
 *   family    day's animal and the birth year                    birth Moon
 *   friends   day stem 비견, 겁재                                11th house
 *   work      day's animal and the birth month                   10th house
 *   project   day's animal and the birth hour (no hour: 편재)    5th house
 *   favor     one of the two helper animals (천을귀인)           birth Jupiter
 *   talk      day stem 식신, 상관                                birth Mercury
 *   chores    day stem 정재                                      6th house
 *   paper     day stem 편관, 정관                                birth Saturn
 *   study     day stem 편인, 정인, or 문창                       9th house
 *   sport     건록, 제왕 (against: 절, 태)                       birth Mars
 *   travel    역마                                               3rd house
 *   rest      묘                                                 12th house
 *
 * A house speaks in two ways, and one is enough: the Moon stands in it for at least half of the day and makes
 * a good angle to a birth planet from there, or a planet makes a good angle to the birth planet that rules it.
 *
 * Rules that hold for all of them:
 *  1. An angle counts from 6 am to midnight. Good and hard angles on one day do not cancel out: `mixed`.
 *  2. Mars and Saturn stand for the thing (exercise, paperwork), not for trouble: a hard angle to them, or to
 *     Jupiter, is named but crosses nothing out. Travel and rest are never crossed out by anybody.
 *  3. A weak tie alone (파, 해) crosses nothing out. A match that adds up to an element the reader should
 *     avoid is no match (dayActs.tieWith).
 *  4. A star (도화, 문창, 역마) says nothing on a day whose animal is against the birth-day animal.
 *  5. Birth time unknown: no hour animal, no birth Moon, no houses, and an angle only when it stays on the
 *     date for every hour of birth. What depends on the hour is `unknown`, never `none`.
 *  6. Nothing is hidden: saju that has something to say against a kind, or that was held back, is not silent.
 *  7. Under 19 a close friend and school take the places of love and work in the sentence of the mark. When
 *     it calls them a bad match, friends and study are not called good.
 *
 * Pure: facts in, words out. No clock, no text.
 */
import type { LuckRelationKind } from '@/lib/saju/currentUnse'
import { getShinsalHitsForDailyTarget, type TwelveStage } from '@/lib/saju/shinsal'
import type { DaySky, SkyAngle } from '../daySky'
import type { Side, Sign } from './dayActBecause'
import type { DayKind, KindId, SkyWord } from './plainTypes'

/** In the order in which the last tie of all is broken. */
export const KIND_IDS: readonly KindId[] = [
  'date',
  'family',
  'friends',
  'work',
  'project',
  'favor',
  'talk',
  'chores',
  'paper',
  'study',
  'sport',
  'travel',
  'rest',
]

/** The birth animal that stands for a kind. */
export const KIND_SIGN: Readonly<Partial<Record<KindId, Sign>>> = {
  date: 'day',
  family: 'year',
  work: 'month',
  project: 'time',
}
/** The birth planet that stands for a kind. */
export const KIND_PLANET: Readonly<Partial<Record<KindId, string>>> = {
  date: 'Venus',
  family: 'Moon',
  favor: 'Jupiter',
  talk: 'Mercury',
  paper: 'Saturn',
  sport: 'Mars',
}
/** The house that stands for a kind. */
export const KIND_HOUSE: Readonly<Partial<Record<KindId, number>>> = {
  project: 5,
  chores: 6,
  study: 9,
  work: 10,
  friends: 11,
  rest: 12,
  travel: 3,
}
const KIND_GODS: Readonly<Partial<Record<KindId, readonly string[]>>> = {
  friends: ['비견', '겁재'],
  talk: ['식신', '상관'],
  chores: ['정재'],
  paper: ['편관', '정관'],
  study: ['편인', '정인'],
}

/** What saju knows about one date for one birth (dayActs.kindDay builds it from the finished day). */
export interface KindDay {
  k: DayKind
  /** A day off, and a day on which offices are closed. */
  free: boolean
  shut: boolean
  minor: boolean
  /** The birth time is known. */
  timed: boolean
  /** The day stem of the birth, and the animals (branches) of the birth day and of this date. */
  stem: string
  born: string
  branch: string
  /** The ten god of the day stem. null: the element of the birth day depends on the unknown hour. */
  god: string | null
  /** The day stem of the birth is sure: 정재 and 편재 can be told apart. */
  exact: boolean
  /** Does the element of the day help the reader, and how much does the day count it. */
  godSide: Side
  godSize: number
  /** Which of the twelve stages the day's animal is for the birth stem. null: depends on the unknown hour. */
  stage: TwelveStage | null
  /** The element of the day's animal is one the reader should avoid, or one that helps for sure. */
  animalElement: 'hard' | 'helps' | null
  /** The tie of the day's animal with each birth animal, on both sides, and what the day counts for it. */
  ties: Readonly<
    Partial<Record<Sign, { do?: LuckRelationKind; leave?: LuckRelationKind; net?: number }>>
  >
  /** The day's animal is in 충, 형 or 원진 with the birth-day animal. */
  rubs: boolean
  /** One of the two helper animals: how much the day counts it. null: it is none. */
  helper: number | null
  /** Old stars of the birth day that stand on this animal: 도화, 문창, 역마. */
  stars: { charm: boolean; learning: boolean; travel: boolean }
  sky: DaySky
  /** 'Moon|Mars': meetings and hard angles the sentence of the mark has called a bad spot. */
  badSpots: ReadonlySet<string>
}

/** Why saju speaks for or against a kind. */
export type SajuReason =
  | { by: 'tie'; sign: Sign; tie: LuckRelationKind }
  | { by: 'element' }
  | { by: 'helper' }
  | { by: 'strong' | 'weak' | 'resting' }
  | { by: 'star'; star: 'charm' | 'learning' | 'travel' }
export interface SajuSays {
  /** null: nothing on this. */
  side: Side | null
  size: number
  why: SajuReason | null
  /** 도화 or 문창 and nothing else: stands behind every other saju reason. */
  star: boolean
}

export interface SkySays {
  word: SkyWord
  /** The angle the word stands on. */
  angle?: SkyAngle
  /** The planet of the thing, the Moon from inside the house, or the planet that rules the house. */
  source?: 'planet' | 'moon' | 'ruler'
  /** How many angles there were in the night (word `night`). */
  count?: number
}

/**
 * The three old stars this table reads, from the engine's own list. 도화 and 역마 are counted from the birth
 * day there, 문창 from its stem. 역마 has no weight in the engine: it never makes a mark.
 */
export function dayStars(stem: string, born: string, branch: string): KindDay['stars'] {
  const on = new Set(getShinsalHitsForDailyTarget(stem, born, branch).map((h) => h.kind))
  return { charm: on.has('도화'), learning: on.has('문창'), travel: on.has('역마') }
}

const NOTHING: SajuSays = { side: null, size: 0, why: null, star: false }
const HARD_TIES: ReadonlySet<LuckRelationKind> = new Set(['지지충', '원진', '지지형'])
const SOFT: ReadonlySet<SkyAngle['aspect']> = new Set(['trine', 'sextile'])
/** Half of the eighteen hours from 6 am to midnight. */
export const HALF_DAY = 9 * 60
export const MORNING = '06:00'

// ── Saju ────────────────────────────────────────────────────────────

/** The birth hour stands for making things; without it the day stem 편재 stands in. */
const standIn = (d: KindDay, kind: KindId) => kind === 'project' && !d.timed
export const usesStandIn = standIn

/** 양인: the strongest animal of a yang stem. Tempers run hot, so it is no day for sport or a talk. */
const rough = (d: KindDay) => d.stage === '왕지' && '甲丙戊庚壬'.includes(d.stem)
/** A strong day whose element is too much for this reader. */
const tooMuch = (d: KindDay) => d.animalElement === 'hard' || rough(d)

/** The birth animal of that pillar is against the day, and the two are no partners. */
const crossed = (d: KindDay, sign: Sign) => {
  const tie = d.ties[sign]?.leave
  return !!tie && HARD_TIES.has(tie)
}
/** Rule 7. */
const barred = (d: KindDay, kind: KindId) =>
  d.minor &&
  ((kind === 'friends' && crossed(d, 'day')) || (kind === 'study' && crossed(d, 'month')))

function byElement(d: KindDay, gods: readonly string[]): SajuSays {
  if (!d.god || !gods.includes(d.god)) return NOTHING
  return { side: d.godSide, size: Math.max(1, d.godSize), why: { by: 'element' }, star: false }
}

function firstReason(d: KindDay, kind: KindId): SajuSays {
  const says = (side: Side, size: number, why: SajuReason): SajuSays => ({
    side,
    size,
    why,
    star: false,
  })
  if (standIn(d, kind)) return d.exact ? byElement(d, ['편재']) : NOTHING
  const sign = KIND_SIGN[kind]
  if (sign) {
    const t = d.ties[sign]
    if (!t || t.net === undefined || Math.abs(t.net) < 1) return NOTHING
    if (t.net > 0) return t.do ? says('do', t.net, { by: 'tie', sign, tie: t.do }) : NOTHING
    return t.leave && HARD_TIES.has(t.leave)
      ? says('leave', -t.net, { by: 'tie', sign, tie: t.leave })
      : NOTHING
  }
  if (kind === 'favor')
    return d.helper === null ? NOTHING : says('do', d.helper || 0.5, { by: 'helper' })
  if (kind === 'talk' && rough(d) && d.godSide === 'do') return NOTHING
  if (kind === 'chores' && !d.exact) return NOTHING
  const gods = KIND_GODS[kind]
  if (gods) return byElement(d, gods)
  if (kind === 'sport') {
    if ((d.stage === '임관' || d.stage === '왕지') && !tooMuch(d))
      return says('do', 1.5, { by: 'strong' })
    if ((d.stage === '절' || d.stage === '태') && d.animalElement !== 'helps')
      return says('leave', 1.5, { by: 'weak' })
    return NOTHING
  }
  if (kind === 'rest' && d.stage === '묘') return says('do', 1, { by: 'resting' })
  return NOTHING
}

/** The birth-day animal holds nothing against the day, not even 파 or 해. */
const calm = (d: KindDay) => !d.ties.day?.leave && (d.ties.day?.net ?? 0) > -1 && !d.rubs

/** 도화, 문창, 역마: they only ever speak for a kind (rule 4). */
function starOf(d: KindDay, kind: KindId): Extract<SajuReason, { by: 'star' }> | null {
  if (kind === 'travel' && d.stars.travel && !d.rubs) return { by: 'star', star: 'travel' }
  // An old star of love: not for anybody under 19.
  if (kind === 'date' && d.stars.charm && calm(d) && !d.minor) return { by: 'star', star: 'charm' }
  if (kind === 'study' && d.stars.learning && !d.rubs) return { by: 'star', star: 'learning' }
  return null
}

export function sajuOf(d: KindDay, kind: KindId): SajuSays {
  const no = barred(d, kind)
  const star = no ? null : starOf(d, kind)
  const f = firstReason(d, kind)
  const first = no && f.side === 'do' ? NOTHING : f
  if (first.side === 'do') return first
  // One for it and one against it: saju says neither.
  if (first.side === 'leave') return star ? NOTHING : first
  return star ? { side: 'do', size: 1, why: star, star: kind !== 'travel' } : NOTHING
}

/** Saju has no reason on the other side of `kind`, not even a small one, and none that was held back. */
export function silentOn(d: KindDay, kind: KindId, side: Side): boolean {
  if (side === 'do' && barred(d, kind)) return false
  const sign = KIND_SIGN[kind]
  if (sign && !standIn(d, kind)) {
    if (kind === 'date' && d.stars.charm && !d.minor) return false
    const t = d.ties[sign] ?? {}
    return !t[side === 'do' ? 'leave' : 'do'] && (t.net ?? 0) * (side === 'do' ? 1 : -1) > -1
  }
  switch (kind) {
    case 'talk':
      return (
        side !== 'do' ||
        (!rough(d) && !(KIND_GODS.friends?.includes(d.god ?? '') && d.godSide === 'leave'))
      )
    case 'sport':
      return side !== 'do' || !((d.stage === '임관' || d.stage === '왕지') && tooMuch(d))
    case 'chores':
      return d.god !== '편재' || d.godSide === side
    case 'travel':
      return side === 'do' && !d.rubs
    case 'study':
      return !d.stars.learning
    default:
      return true
  }
}

// ── Western astrology ───────────────────────────────────────────────

const sign = (n: number) => (n > 0 ? 1 : n < 0 ? -1 : 0)
/** 1 for it, -1 against it, 0 nothing, -0.5 a hard angle that is named and not counted. */
function planetValue(d: KindDay, kind: KindId, a: SkyAngle): number {
  if (kind === 'sport' || kind === 'paper' || kind === 'favor') {
    if (SOFT.has(a.aspect)) return 1
    if (a.aspect !== 'conjunction') return -0.5
    if (kind === 'sport') return d.badSpots.has(`${a.body}|${a.target}`) ? 0 : 1
    return kind === 'favor' && a.polarity > 0 ? 1 : 0
  }
  return sign(a.polarity)
}
/** An angle to a house's ruler, or of the Moon from inside the house. The planet stands for the house. */
function houseValue(kind: KindId, a: SkyAngle): number {
  if (SOFT.has(a.aspect)) return 1
  const no = kind === 'travel' || kind === 'rest' ? -0.5 : -1
  if (a.aspect === 'conjunction')
    return a.polarity > 0 ? 1 : a.polarity < 0 && a.body === 'Mars' ? no : 0
  return a.polarity < 0 ? no : 0
}

/** The word for a handful of angles: what the ones of the day add up to. */
function wordOf(angles: readonly SkyAngle[], value: (a: SkyAngle) => number): SkySays {
  if (!angles.length) return { word: 'none' }
  const inDay = angles.filter((a) => a.time >= MORNING)
  if (!inDay.length) {
    // Without a birth time an angle can be over before six for one hour of birth and come later for another.
    if (angles.some((a) => (a.latest ?? a.time) >= MORNING)) return { word: 'unknown' }
    return { word: 'night', angle: angles[angles.length - 1], count: angles.length }
  }
  const up = inDay.find((a) => value(a) > 0)
  const down = inDay.find((a) => value(a) < 0)
  if (up && down) return { word: 'mixed', angle: up }
  if (up) return { word: 'help', angle: up }
  if (inDay.some((a) => value(a) === -1)) return { word: 'against', angle: down }
  return { word: 'touch', angle: inDay[0] }
}

function moonInHouse(d: KindDay, kind: KindId, house: number): SkySays {
  const minutes = d.sky.moon?.[house] ?? 0
  if (!minutes) return { word: 'none' }
  if (minutes < HALF_DAY) return { word: 'short', source: 'moon' }
  // The rising point and the midheaven are no planets: with whole signs the Moon makes the same angle to
  // them on nearly every passage, for everybody.
  const from = d.sky.angles.filter(
    (a) => a.body === 'Moon' && a.house === house && a.target !== 'Ascendant' && a.target !== 'MC'
  )
  const says = wordOf(from, (a) => houseValue(kind, a))
  return says.word === 'none' || says.word === 'night' || says.word === 'touch'
    ? { word: 'place', source: 'moon' }
    : { ...says, source: 'moon' }
}

/** Without a birth time: an opposite angle that some hours of birth have in the day would make it mixed. */
function isOpen(d: KindDay, kind: KindId, planet: string, word: SkyWord): boolean {
  if (word !== 'help' && word !== 'against') return false
  const early = d.sky.angles.filter((a) => a.time < MORNING)
  return [...early, ...(d.sky.loose ?? [])].some((a) => {
    if (a.target !== planet || (a.latest ?? a.time) < MORNING) return false
    const value = planetValue(d, kind, a)
    return word === 'help' ? value < 0 : value > 0
  })
}

const SKY_ORDER: readonly SkyWord[] = ['help', 'against', 'place', 'short', 'touch', 'night']

export function skyOf(d: KindDay, kind: KindId): SkySays {
  const planet = KIND_PLANET[kind]
  if (planet) {
    // A few hours, or another time zone of birth, move the birth Moon by degrees.
    if (planet === 'Moon' && d.sky.missing) return { word: 'unknown' }
    const says = wordOf(
      d.sky.angles.filter((a) => a.target === planet),
      (a) => planetValue(d, kind, a)
    )
    if ((says.word === 'none' || says.word === 'night') && d.sky.maybe.has(planet))
      return { word: 'unknown' }
    if (isOpen(d, kind, planet, says.word)) return { word: 'unknown' }
    return says.word === 'none' || says.word === 'unknown' ? says : { ...says, source: 'planet' }
  }
  const house = KIND_HOUSE[kind] as number
  if (!d.sky.moon || !d.sky.rulers) return { word: 'unknown' }
  const ruler = d.sky.rulers[house]
  const parts: SkySays[] = [
    moonInHouse(d, kind, house),
    {
      ...wordOf(
        d.sky.angles.filter((a) => a.target === ruler),
        (a) => houseValue(kind, a)
      ),
      source: 'ruler',
    },
  ]
  const words = new Set(parts.map((p) => p.word))
  if (words.has('mixed') || (words.has('help') && words.has('against')))
    return {
      word: 'mixed',
      angle: parts.find((p) => p.word === 'mixed' || p.word === 'help')?.angle,
    }
  for (const word of SKY_ORDER) {
    const p = parts.find((x) => x.word === word)
    if (p) return p
  }
  return { word: 'none' }
}

/** The side a mark asks for: a cloud asks what to leave for another day. */
export const sideOfMark = (k: DayKind): Side => (k === 'easy' ? 'leave' : 'do')

/**
 * No office on a day off; no form where the door is closed, and nobody cleans the house on Christmas. Nobody
 * is told to put the family off on such a day either: everybody is at the table already.
 */
export const canShow = (d: KindDay, kind: KindId, side: Side = sideOfMark(d.k)): boolean =>
  !(
    (kind === 'rest' && (d.k === 'best' || d.k === 'good')) ||
    (kind === 'work' && (d.free || d.shut)) ||
    ((kind === 'paper' || kind === 'chores') && d.shut) ||
    (kind === 'family' && side === 'leave' && d.shut)
  )

const SOURCES = ['planet', 'moon', 'ruler'] as const
export type SkyFor = SkySays & {
  kind: KindId
  angle: SkyAngle
  source: 'planet' | 'moon' | 'ruler'
}
/** The first true reason in Western astrology for a kind that is not the shown one. */
function skyFor(
  d: KindDay,
  shown: KindId | 'any',
  wanted: (kind: KindId, side: Side) => boolean
): SkyFor | null {
  const side = sideOfMark(d.k)
  const want: SkyWord = side === 'do' ? 'help' : 'against'
  const found = KIND_IDS.flatMap((kind, i) => {
    if (kind === shown || kind === 'rest' || !canShow(d, kind)) return []
    const { word, angle, source } = skyOf(d, kind)
    if (word !== want || !angle || !source || !wanted(kind, side)) return []
    return [{ says: { kind, word, angle, source }, i, rank: SOURCES.indexOf(source) }]
  }).sort(
    (a, b) =>
      a.rank - b.rank ||
      Math.abs(b.says.angle.polarity) - Math.abs(a.says.angle.polarity) ||
      a.i - b.i
  )
  return found[0]?.says ?? null
}
/** Saju has nothing to say against that side of a kind, and nothing was held back. */
const free = (d: KindDay, kind: KindId, side: Side) =>
  sajuOf(d, kind).side !== (side === 'do' ? 'leave' : 'do') && silentOn(d, kind, side)
/**
 * What Western astrology says about another kind on a day whose own kind has nothing from it. Only where saju
 * holds nothing against that. The planet of a thing goes first, then the Moon in the house, then its ruler.
 * `refused`: things the list under the month turns down that day (dayPurpose.ts). They are not called good.
 */
export const extraSky = (
  d: KindDay,
  shown: KindId | 'any',
  refused: (kind: KindId) => boolean = () => false
): SkyFor | null =>
  skyFor(d, shown, (kind, side) => free(d, kind, side) && !(side === 'do' && refused(kind)))
/** On a day without a kind: what Western astrology speaks for, and saju holds something against. */
export const heldSky = (d: KindDay): SkyFor | null =>
  skyFor(d, 'any', (kind, side) => !free(d, kind, side))
