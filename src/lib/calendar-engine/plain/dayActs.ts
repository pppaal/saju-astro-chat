/**
 * One thing to do and one to leave, each with its own true "because" (calendar words).
 *
 * The element of a day says how good it is, its animal says which part of life it touches: birth year =
 * family, birth month = work, birth day = love, birth hour = own projects. This module only reads the
 * finished day (mark, evidence, dayFacts) and the birth pillars. It decides nothing about marks. The
 * sentences live in dayActBecause.ts, the lines in dayActWords.ts.
 *
 * The reason of a day (`mark`, the "Why:" of the window):
 *  1. It names what counted: the element, the animal, and only when those two do not explain the mark the
 *     strongest thing left that has a name: another animal, one of the reader's own planets, an old named
 *     day (`extra`). What cannot be named is left out: no "small things add up", no verdict of a whole
 *     system, nothing that is the same for everybody. An animal that helps one sign and argues with another
 *     counts by what is left over (PlainEvidence.groups), and a big tie is never passed over for a small one.
 *  2. An element stands on one side all month: best, good or hard for this birthday, or it says nothing.
 *     Only the kind that pairs up with the reader's own element is another case, and the sentence says so.
 *  3. Two days with the same reasons and different marks never read alike: a third reason says what tips it
 *     (tipOf). A day without a mark says what evens out, or that one reason is not enough.
 *  4. Birth time unknown: only what holds for the birth date. A saju day turns shortly before or after
 *     midnight, so the page says at what time (`turn`). A pillar that is another one for two hours or more
 *     gives no sign, a birth element or helper animals that can change then give no sentence.
 *
 * The two lines:
 *  5. Every day gets one of thirteen kinds first (dayKindPick.ts): the first line is a line of that kind, on
 *     its side. On a day to take it easy that is a thing to leave, or rest itself; on every other day a thing
 *     to do. The line, the name of the day and the picture are always about the same thing.
 *  6. The other line stands on the other side and under another kind, one saju has a reason for. When the
 *     first one is about the animal of the day and that animal argues with another sign (or the other way
 *     round), the second line says so. Without such a reason there is none, but a day to take it easy always
 *     has something small to do. It asks for no start (`start`), no chore (`chore`), no favor and no sport.
 *     Christmas, New Year's Day and the like ask for no chore and no hard talk either.
 *  7. A kind comes up as a second line a few times a month at most (`often`). Weekends and holidays have no
 *     line about the office.
 *  8. A line whose reason stands in `mark` has none of its own (`short: null`). Inside a month a sentence
 *     comes back only when every other way to say it is used up.
 *  9. Under 19: school instead of work, close friends instead of love, and no line meant for grown-ups.
 * 10. A line with a time of day ("before lunch", "at dinner") never fights the best hours of that day, and
 *     two lines that argue never stand on one day (NOT_TOGETHER, ARGUES).
 * 11. The best day names another one only when that one is later and good for the same kind of thing. It
 *     stands in a field of its own (`next`): the page leaves it out once that day is over.
 * 12. `title` names every day by its kind ("Good day for family", "Family plans: another day"). The month
 *     line and the shared text use the same name, and the list of days for one thing never leaves such a day
 *     out (dayPurpose.ts).
 * 13. The birth pillars choose the order of a list and the month where it starts: one birthday always reads
 *     the same, two birthdays do not read alike, and a month does not repeat the one before.
 *
 * Pure: no clock, no locale switch, same input, same text.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { FiveElement } from '@/lib/saju/types'
import type { LuckRelationKind } from '@/lib/saju/currentUnse'
import { BRANCHES, BRANCH_ELEMENT_KO, CHEONEUL_GWIIN_MAP, STEMS } from '@/lib/saju/constants'
import { getTwelveStage } from '@/lib/saju/shinsal'
import type { DayFacts } from '../dayFacts'
import type { DaySky, SkyAngle } from '../daySky'
import { isMinorAge } from '../minorSafe'
import { formedElementOf } from './dayCross'
import { ANIMAL, ELEMENT_WORD, STEM_ELEMENT, clock, josa } from './dayCrossWords'
import {
  LIFT_TIES,
  PULL_TIES,
  aloneWays,
  an,
  andBut,
  bestSentence,
  both,
  butAnd,
  butAlone,
  butWhole,
  dateTie,
  elementClause as sayElement,
  evensOut,
  fitsCard,
  fitting,
  helperClause,
  helperRow,
  makesClause,
  namedDay,
  notEnough,
  pairClause,
  planetClause,
  quietWays,
  secondSign,
  moreOf,
  seeList,
  signKey,
  signRow,
  strength,
  suits,
  themeRow,
  tieClause,
  tieRow,
  unsureWays,
  usuallyHard,
  weighs,
  whole,
  type Balance,
  type Clause,
  type Side,
  type Sign,
  type TieFact,
} from './dayActBecause'
import { linesOf, type LineSet } from './dayActLines'
import {
  ARGUES,
  KIND_EFFECTS,
  NOT_TOGETHER,
  effectOf,
  effectsOf,
  themeWhy,
  type ActNeed,
  type ActPart,
  type ActRow,
  type ThemeTopic,
} from './dayActWords'
import { pickKinds, type PickedKind } from './dayKindPick'
import {
  KIND_IDS,
  KIND_SIGN,
  canShow,
  dayStars,
  extraSky,
  heldSky,
  sajuOf,
  sideOfMark,
  skyOf,
  usesStandIn,
  type KindDay,
  type SkySays,
} from './dayKindRules'
import {
  extraLine,
  heldNote,
  kindThings,
  kindTitle,
  lineOnly,
  noteLine,
  restNote,
  sajuLine,
  sajuRow,
  skyLine,
  skyNothing,
  type NoteId,
  type SajuFact,
} from './dayKinds'
import { longestSpan } from './hourSpan'
import { monthName, say as pageWords } from './plainWords'
import { holidaysInMonth, nthWeekday } from './publicHolidays'
import type {
  DayAct,
  DayActs,
  DayKind,
  KindId,
  MonthKey,
  PlainEvidence,
  SignRow,
  SkyWord,
} from './plainTypes'

/** What the picker needs of a birth (a part of PlainNatal). */
export interface ActsNatal {
  pillars: { year: string; month: string; day: string; time?: string }
  /** 'YYYY-MM-DD'. */
  birthDate: string
  yongsin: { primary: FiveElement; secondary?: FiveElement; avoid: readonly FiveElement[] }
  /** Birth time unknown: another pillar for a part of the birth date, until `switchHm` (altBefore) or from it on. */
  pillarAlts: ReadonlyArray<{
    pillar: 'year' | 'month' | 'day'
    alt: string
    switchHm: string
    altBefore: boolean
  }>
  /** The animal of the zodiac year ('Rooster', counted from the Lunar New Year), null when unknown. */
  zodiacAnimal: string | null
}

export interface ActsDay {
  iso: string
  k: DayKind
  /** The rounded score behind the mark: only to say how close the next day comes to the best one. */
  score: number
  ev: PlainEvidence | null
  /** The smoother hours as the page shows them ('3:00 pm – 11:00 pm'). */
  hours: string | null
}

export interface MonthActsInput {
  locale: AppLocale
  /** 'YYYY-MM'. */
  ym: string
  days: readonly ActsDay[]
  factsOf: (iso: string) => DayFacts | null | undefined
  natal: ActsNatal
  /** Birth time unknown and the helping elements depend on the hour: false. */
  balanceStable: boolean
  /** Western astrology for the kind of a day (daySky.monthSky). Without it no kind has a reason there. */
  skyOf?: (iso: string) => DaySky | undefined
}

// ── The birth, in words ─────────────────────────────────────────────

const SIGNS: readonly Sign[] = ['year', 'month', 'day', 'time']

const THEME_OF: Readonly<Record<string, ThemeTopic>> = {
  식신: 'talk',
  상관: 'talk',
  편재: 'things',
  정재: 'things',
  편관: 'duty',
  정관: 'duty',
  편인: 'learn',
  정인: 'learn',
  비견: 'friends',
  겁재: 'friends',
}

interface ChartFacts extends Balance {
  /** The elements the engine counts a pair against, exactly as it has them (natal yongsin.avoid). */
  burdens: ReadonlySet<string>
  /** How many of the four pillars' eight parts are of the reader's own element. */
  ownParts: number
  helpers: ReadonlySet<string>
  /** Animals (branches) of the pillars that hold for the birth date (rule 9). */
  signs: Partial<Record<Sign, string>>
  /** Every pillar holds for the birth date (rule 9). */
  sure: boolean
  /** Every day stem the birth date can have. More than one only without a birth time. */
  stems: readonly string[]
}

type PillarAlt = ActsNatal['pillarAlts'][number]
/** Minutes of the birth date that belong to the other pillar. */
const altMinutes = (a: PillarAlt): number => {
  const at = Number(a.switchHm.slice(0, 2)) * 60 + Number(a.switchHm.slice(3))
  return a.altBefore ? at : 24 * 60 - at
}

function chartFacts(natal: ActsNatal, balanceStable: boolean): ChartFacts {
  const p = natal.pillars
  const parts = SIGNS.flatMap((s) => {
    const x = p[s]
    return x ? [STEM_ELEMENT[x[0]], BRANCH_ELEMENT_KO[x[1]]] : []
  })
  const { primary, secondary, avoid } = natal.yongsin
  const helps = [primary, ...(secondary && secondary !== primary ? [secondary] : [])]
  const alts = natal.pillarAlts.filter((a) => altMinutes(a) >= 120)
  const dayStems = [p.day[0], ...alts.filter((a) => a.pillar === 'day').map((a) => a.alt[0])]
  const own = STEM_ELEMENT[p.day[0]]
  const signs: Partial<Record<Sign, string>> = {}
  for (const s of SIGNS) {
    const x = p[s]
    if (x && !alts.some((a) => a.pillar === s)) signs[s] = x[1]
  }
  return {
    own: dayStems.every((x) => STEM_ELEMENT[x] === own) ? own : null,
    helps,
    avoid: [...new Set(avoid)].filter((e) => !helps.includes(e)),
    burdens: new Set(avoid),
    ownParts: parts.filter((e) => e === own).length,
    much: [...new Set(avoid)].filter((e) => !helps.includes(e) && parts.includes(e)),
    helpers: new Set(
      (CHEONEUL_GWIIN_MAP[p.day[0]] ?? []).filter((b) =>
        dayStems.every((x) => CHEONEUL_GWIIN_MAP[x]?.includes(b))
      )
    ),
    signs,
    stable: balanceStable,
    sure: alts.length === 0,
    stems: dayStems,
  }
}

// ── The reasons of a day ────────────────────────────────────────────

/**
 * What moved the day besides its element, as the reader can check it. `key`: the row of the evidence it comes
 * from (PlainEvidence.groups). `makes`: a pair that adds up to an element the chart has no room for; it
 * touches no part of life.
 */
type Reason =
  | { kind: 'helper'; key: string; side: Side; size: number }
  | { kind: 'animal'; key: string; side: Side; size: number; fact: TieFact }
  | { kind: 'makes'; key: string; side: 'leave'; size: number; clause: Clause }
/** Something else the window can name: another animal of the day, or a finished sentence about one row. */
type Extra = { size: number; key: string } & (
  | { animal: Reason; said?: undefined }
  | { animal?: undefined; said: Clause }
)

/** What the day's animal does with the animal of one birth pillar that is sure. Biggest tie first. */
function tieKind(
  facts: DayFacts,
  c: ChartFacts,
  sign: Sign,
  side: Side
): LuckRelationKind | undefined {
  const on = facts.relations.filter((r) => r.natalPillar === sign)
  // The engine counts a pair against the day when it adds up to an element the chart has no room for
  // (comboPolarity in saju-hyeongchung.ts), so it is no good match here either.
  const lift = LIFT_TIES.find((k) =>
    on.some((r) => {
      const made = formedElementOf(r)
      return r.kind === k && !(made && c.burdens.has(made))
    })
  )
  if (side === 'do') return lift
  // The Monkey and the Snake (and the Tiger and the Pig) are partners and rub against each other at once.
  // One birth chart hears one word about them all month, never "close match" beside "not a good match".
  return lift ? undefined : PULL_TIES.find((k) => on.some((r) => r.kind === k))
}

export function tieWith(
  facts: DayFacts,
  c: ChartFacts,
  sign: Sign,
  side: Side,
  minor: boolean
): TieFact | null {
  const y = c.signs[sign]
  const tie = tieKind(facts, c, sign, side)
  return y && tie ? { x: facts.pillar.branch, y, sign: signKey(sign, minor), tie } : null
}

/** The counted animal reasons of a day, the biggest first. */
function animalsOf(ev: PlainEvidence, facts: DayFacts, c: ChartFacts, minor: boolean): Reason[] {
  const out: Reason[] = []
  for (const g of ev.groups) {
    // Some pairs lift and pull at once (the Tiger and the Pig): what is left over is what counts.
    const net = g.lift - g.pull
    const side: Side = net > 0 ? 'do' : 'leave'
    const size = Math.abs(net)
    const key = g.key
    if (size < 1) continue
    if (key === 'marker:천을귀인') {
      if (side === 'do' && c.helpers.has(facts.pillar.branch))
        out.push({ kind: 'helper', key, side, size })
      continue
    }
    // Stem pairs with the other pillars ('s') touch no part of life anybody could check.
    const m = /^rel:(.)\|(year|month|day|time)\|b$/.exec(key)
    if (!m) continue
    const sign = m[2] as Sign
    const y = c.signs[sign]
    if (!y) continue
    const fact = tieWith(facts, c, sign, side, minor)
    if (fact) {
      out.push({ kind: 'animal', key, side, size, fact })
      continue
    }
    // Two animals that get along can still add up to an element the chart has no room for.
    const pair = facts.relations.find((r) => r.natalPillar === sign && LIFT_TIES.includes(r.kind))
    const made = pair && formedElementOf(pair)
    if (side === 'leave' && pair && made && c.stable && c.much.includes(made))
      out.push({
        kind: 'makes',
        key,
        side,
        size,
        clause: makesClause(
          { x: facts.pillar.branch, y, sign: signKey(sign, minor), tie: pair.kind },
          made
        ),
      })
  }
  return out.sort((a, b) => b.size - a.size)
}

/**
 * What each element does to this birthday, read from the whole month: the same all month long, whatever kind
 * of it the day has. The kind that pairs up with the reader's own element is left out (pairClause).
 */
function elementPulls(input: MonthActsInput): Map<FiveElement, number> {
  const sums = new Map<FiveElement, number[]>()
  for (const d of input.days) {
    const f = input.factsOf(d.iso)
    const g = d.ev?.groups.find((x) => x.key === 'stem')
    if (!f || !g || pairsUp(f)) continue
    const e = STEM_ELEMENT[f.pillar.stem]
    sums.set(e, [...(sums.get(e) ?? []), g.lift - g.pull])
  }
  return new Map([...sums].map(([e, xs]) => [e, xs.reduce((a, b) => a + b, 0) / xs.length]))
}
/** Does the day's own kind of element make a pair with the reader's? */
const pairsUp = (f: DayFacts) =>
  f.relations.some((o) => o.kind === '천간합' && o.natalPillar === 'day')

/** 'Monday the 4th' · '4일 월요일'. */
const dayInMonth = (iso: string, L: AppLocale): string => {
  const n = Number(iso.slice(8))
  const dow = dowOf(iso)
  if (L === 'ko') return `${n}일 ${'일월화수목금토'[dow]}요일`
  const th =
    n % 10 === 1 && n !== 11
      ? 'st'
      : n % 10 === 2 && n !== 12
        ? 'nd'
        : n % 10 === 3 && n !== 13
          ? 'rd'
          : 'th'
  return `${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dow]} the ${n}${th}`
}
/** 'It’s an Earth Rooster day.' · '흙 닭의 날이에요.' */
const dayIntro = (facts: DayFacts, L: AppLocale) => {
  const e = ELEMENT_WORD[STEM_ELEMENT[facts.pillar.stem]][L]
  const a = ANIMAL[facts.pillar.branch][L]
  return L === 'ko' ? `${e} ${a}의 날이에요.` : `It’s ${an(e)} ${a} day.`
}

// ── Which list, which line ──────────────────────────────────────────

const dowOf = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay()
/** No reason told yet. */
const NONE: ReadonlySet<string> = new Set()
/** Does the day count its animal against this birth animal? Two that get along can still add up to too much. */
const against = (r: DayReading, sign: Sign): boolean =>
  r
    .left(false, NONE)
    .some(({ g, size }) => size >= 1 && /^rel:.\|(\w+)\|b$/.exec(g.key)?.[1] === sign)
/** Family days on which shops and museums are mostly shut. */
const SHUT = new Set(['01-01', '12-24', '12-25', '12-31'])

/** The summer without school (month-day). It starts and ends a little earlier or later from town to town. */
const SUMMER = { en: ['06-15', '08-20'], ko: ['07-21', '08-16'] } as const

/**
 * Days off of a month: public holidays of the reader's calendar, Dec 24, Dec 31, the day after Thanksgiving.
 * `minor`: American schools are closed from Christmas to New Year and in the summer as well.
 */
function daysOff(
  ym: string,
  L: AppLocale,
  minor: boolean
): { free: Set<string>; shut: Set<string> } {
  const [y, m] = ym.split('-').map(Number)
  const [from, to] = SUMMER[L === 'ko' ? 'ko' : 'en']
  const dates = Array.from(
    { length: new Date(Date.UTC(y, m, 0)).getUTCDate() },
    (_, i) => `${ym}-${String(i + 1).padStart(2, '0')}`
  )
  const summer = minor ? dates.filter((iso) => iso.slice(5) >= from && iso.slice(5) <= to) : []
  const free = new Set(holidaysInMonth(y, m, L).map((h) => h.iso))
  for (const iso of summer) free.add(iso)
  const shut = new Set<string>()
  for (const md of SHUT) {
    if (!md.startsWith(ym.slice(5))) continue
    free.add(`${ym.slice(0, 4)}-${md}`)
    shut.add(`${ym.slice(0, 4)}-${md}`)
  }
  if (L === 'en') {
    // A fixed holiday on a Saturday or Sunday is taken on the Friday before or the Monday after.
    for (const iso of [...free]) {
      if (!/-(?:01-01|06-19|07-04|11-11|12-25)$/.test(iso)) continue
      const shift = { 0: 1, 6: -1 }[dowOf(iso) as 0 | 6]
      if (shift) free.add(`${ym}-${String(Number(iso.slice(8)) + shift).padStart(2, '0')}`)
    }
    if (m === 11) {
      const t = nthWeekday(y, 11, 4, 4)
      shut.add(`${ym}-${t}`)
      free.add(`${ym}-${t + 1}`)
    }
    if (m === 12 && minor) for (let d = 26; d <= 30; d++) free.add(`${ym}-${d}`)
  }
  return { free, shut }
}

const ST = STEMS.map((s) => s.name)
const BR = BRANCHES.map((b) => b.name)
/** Same birthday, same lines on every device. */
export function seedOf(p: ActsNatal['pillars']): number {
  return SIGNS.reduce((s, k, i) => {
    const x = p[k]
    return x ? s + (i + 1) * (ST.indexOf(x[0]) + BR.indexOf(x[1])) : s
  }, 0)
}

function ageOn(birthDate: string, iso: string): number {
  const y = Number(iso.slice(0, 4)) - Number(birthDate.slice(0, 4))
  return iso.slice(5) < birthDate.slice(5) ? y - 1 : y
}

/** How often one kind comes up as the second line of a day in a month. Nobody wants to be warned all the time. */
const often = (side: Side, kind: KindId): number =>
  side === 'do' ? 4 : kind === 'work' || kind === 'family' ? 2 : 3
/** Nothing of these beside a day to take it easy: they are the opposite of it. */
const NOT_EASY: readonly KindId[] = ['chores', 'sport', 'favor', 'travel']

/** A list in the order of this birthday: no two people walk through it side by side. */
function shuffled<T>(xs: readonly T[], seed: number): T[] {
  const out = [...xs]
  let n = (seed * 2654435761) >>> 0
  for (let i = out.length - 1; i > 0; i--) {
    n = (Math.imul(n ^ (n >>> 15), 2246822519) + 1013904223) >>> 0
    const j = n % (i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
const KEYS: readonly (KindId | 'any')[] = [...KIND_IDS, 'any']

/** 0: a cloud, 1: no mark, 2: a sun or the star. */
const LEVEL: Readonly<Record<DayKind, number>> = {
  easy: 0,
  mixed: 1,
  ordinary: 1,
  good: 2,
  best: 2,
}

const markSideOf = (k: DayKind): Side | null =>
  k === 'good' || k === 'best' ? 'do' : k === 'easy' ? 'leave' : null

/** Reasons that count at least "somewhat" (the bands of the evidence card). */
const BIG = 2.5
/** Tags of lines, and keys of their reasons, that mean "start now". */
const STARTS = ['start', 'begin', 'wait'] as const

/** Would the two lines of a window argue with each other? */
const argue = (a: string, b: string): boolean =>
  !!NOT_TOGETHER[a]?.includes(b) || !!NOT_TOGETHER[b]?.includes(a)

/**
 * What every day of a month brings this birthday: the reader the day window works with. The "What do you need
 * a day for?" list (dayPurpose.ts) uses the same one, so the two never tell two different stories.
 */
export function monthReader(input: MonthActsInput) {
  const { locale: L, ym, natal } = input
  const c = chartFacts(natal, input.balanceStable)
  const off = daysOff(ym, L, minorInMonth(natal.birthDate, ym))
  const pulls = elementPulls(input)

  /** What counts on a day: the element, the animals, and the rest. */
  const read = (day: ActsDay) => {
    const facts = input.factsOf(day.iso)
    if (!facts || !day.ev) return null
    const minor = isMinorAge(ageOn(natal.birthDate, day.iso))
    const dow = dowOf(day.iso)
    const part: ActPart = dow === 0 || dow === 6 || off.free.has(day.iso) ? 'free' : 'week'
    const e = STEM_ELEMENT[facts.pillar.stem]
    const x = facts.pillar.branch
    const theme = c.own ? THEME_OF[facts.tenGod] : undefined
    const { groups } = day.ev
    const stem = groups.find((g) => g.key === 'stem')
    const stemNet = stem ? stem.lift - stem.pull : 0
    /** This kind of the element makes a pair with the reader's own one, and the pair was counted for the day. */
    const pair = !!c.own && pairsUp(facts) && stemNet > 0
    const good = suits(e, c)
    const hard = !good && !pair && (c.stable ? c.avoid.includes(e) : (pulls.get(e) ?? 0) < 0)
    const elementWay = pair
      ? pairClause(e, c.own as FiveElement, c.stable && c.avoid.includes(e))
      : good
        ? sayElement(e, c.helps[0] === e ? 'best' : 'good')
        : !hard
          ? null
          : c.stable
            ? sayElement(e, 'hard')
            : c.own && ['duty', 'things', 'talk'].includes(theme ?? '')
              ? usuallyHard(e, c.own)
              : null
    /** The element of the day, on the one side it stands on all month. null: it says nothing about the day. */
    const element: { side: Side; size: number } | null = elementWay
      ? { side: good || pair ? 'do' : 'leave', size: Math.max(1, Math.abs(stemNet)) }
      : null
    /**
     * The side on which the element tells what it means. An element without a side of its own that the day
     * still counts against the reader makes nothing easier: the list of reasons says that it slows the day.
     */
    const themeSide: Side = element?.side ?? (stemNet <= -1 ? 'leave' : 'do')
    const animals = animalsOf(day.ev, facts, c, minor)
    /** What each row of the evidence adds on one side, without the ones the window has named already. */
    const left = (forIt: boolean, told: ReadonlySet<string>) =>
      groups.flatMap((g) => {
        const size = forIt ? g.lift - g.pull : g.pull - g.lift
        return size > 0 && !told.has(g.key) ? [{ g, size }] : []
      })
    /**
     * The strongest thing left on one side that has a name. What is the same for everybody (a planet at a
     * bright star) is no reason of the reader's, so it is never one. `old`: an old named day will do as well,
     * when no animal and no planet is left.
     */
    const extra = (forIt: boolean, told: ReadonlySet<string>, old: boolean): Extra | null => {
      const rows = left(forIt, told).filter((r) => r.size >= 1 && !r.g.everyone)
      const first = (xs: Extra[]) => xs.sort((a, b) => b.size - a.size)[0]
      /** What the animal of the day does with the signs on that side has been said already. */
      const tied = animals.some(
        (r) => r.kind === 'animal' && r.side === (forIt ? 'do' : 'leave') && told.has(r.key)
      )
      const own = rows.flatMap(({ g, size }): Extra[] => {
        const animal = animals.find((r) => r.key === g.key && r.kind !== 'makes')
        if (animal) return tied ? [] : [{ size, key: g.key, animal }]
        const m = /^astro:(\S+) \S (\S+)$/u.exec(g.key)
        // Without a birth time nobody knows exactly where the Moon stood.
        const said =
          m && (natal.pillars.time || m[2] !== 'Moon') && planetClause(m[1], m[2], forIt, minor)
        return said ? [{ size, key: g.key, said }] : []
      })
      const named = (): Extra[] =>
        rows.flatMap(({ g, size }) => {
          const said = namedDay(g.key, forIt)
          return said ? [{ size, key: g.key, said }] : []
        })
      return first(own) ?? (old ? first(named()) : undefined) ?? null
    }
    /** Is there a big reason the page has to keep to itself, because the birth time could change it? */
    const blind = (forIt: boolean | null) =>
      !(c.sure && c.stable) &&
      groups.some((g) => {
        const net = g.lift - g.pull
        if (Math.abs(net) < 2.5 || (forIt !== null && net > 0 !== forIt)) return false
        const sign = /^rel:.\|(\w+)\|b$/.exec(g.key)?.[1] as Sign | undefined
        return sign
          ? !c.signs[sign]
          : g === stem
            ? !elementWay
            : g.key === 'marker:천을귀인' && !c.helpers.has(x)
      })
    return {
      facts,
      minor,
      part,
      e,
      x,
      theme,
      themeSide,
      stem,
      elementWay,
      element,
      animals,
      left,
      extra,
      blind,
    }
  }
  return { c, off, read }
}
export type DayReading = NonNullable<ReturnType<ReturnType<typeof monthReader>['read']>>

// ── The kind of a day ───────────────────────────────────────────────

/** No sky was handed over: no kind has a reason there, and the page says that it could not look. */
const noSky = (facts: DayFacts, timed: boolean): DaySky => ({
  angles: timed ? facts.contacts : [],
  maybe: new Set(timed ? [] : ['Venus', 'Jupiter', 'Mercury', 'Saturn', 'Mars']),
  moon: null,
  rulers: null,
  missing: timed ? 'place' : 'time',
})

/** What the table of the thirteen kinds needs to know about one day (dayKindRules.ts). */
function kindDay(
  input: MonthActsInput,
  c: ChartFacts,
  shut: ReadonlySet<string>,
  day: ActsDay,
  r: DayReading,
  covers: ReadonlySet<string>
): KindDay {
  const { facts, x, minor } = r
  const { pillars } = input.natal
  const groups = day.ev?.groups ?? []
  const net = (key: string) => {
    const g = groups.find((o) => o.key === key)
    return g && g.lift - g.pull
  }
  const born = c.signs.day ?? ''
  const stages = new Set(c.stems.map((s) => getTwelveStage(s, x)))
  const element = BRANCH_ELEMENT_KO[x]
  const ties: Partial<
    Record<Sign, { do?: LuckRelationKind; leave?: LuckRelationKind; net?: number }>
  > = {}
  for (const s of SIGNS)
    ties[s] = {
      do: tieWith(facts, c, s, 'do', minor)?.tie,
      leave: tieWith(facts, c, s, 'leave', minor)?.tie,
      net: net(`rel:${x}|${s}|b`),
    }
  return {
    k: day.k,
    free: r.part === 'free',
    shut: shut.has(day.iso),
    minor,
    timed: !!pillars.time,
    stem: pillars.day[0],
    born,
    branch: x,
    god: c.own ? facts.tenGod : null,
    exact: c.stems.length === 1,
    godSide: r.themeSide,
    godSize: Math.abs(net('stem') ?? 0),
    stage: c.own && stages.size === 1 ? [...stages][0] : null,
    animalElement: c.avoid.includes(element)
      ? 'hard'
      : c.stable && c.helps.includes(element)
        ? 'helps'
        : null,
    ties,
    rubs:
      !born ||
      facts.relations.some(
        (o) => o.natalPillar === 'day' && ['지지충', '원진', '지지형'].includes(o.kind)
      ),
    helper: c.helpers.has(x) ? (r.animals.find((a) => a.kind === 'helper')?.size ?? 0) : null,
    stars: born
      ? dayStars(pillars.day[0], born, x)
      : { charm: false, learning: false, travel: false },
    sky: input.skyOf?.(day.iso) ?? noSky(facts, !!pillars.time),
    badSpots: new Set(
      [...covers].flatMap((key) => {
        const m = /^astro:(\S+) \S (\S+)$/u.exec(key)
        return m && (net(key) ?? 0) < 0 ? [`${m[1]}|${m[2]}`] : []
      })
    ),
  }
}

/** iso → what the table knows about the day, and the kind it got. Days without evidence are left out. */
function kindsOf(
  input: MonthActsInput,
  c: ChartFacts,
  shut: ReadonlySet<string>,
  readings: ReadonlyMap<string, DayReading | null>,
  whys: ReadonlyMap<string, { covers: ReadonlySet<string> }>
): Map<string, { facts: KindDay; pick: PickedKind }> {
  const days = [...input.days]
    .sort((a, b) => (a.iso < b.iso ? -1 : 1))
    .flatMap((day) => {
      const r = readings.get(day.iso)
      const covers = whys.get(day.iso)?.covers
      return r && covers ? [{ iso: day.iso, facts: kindDay(input, c, shut, day, r, covers) }] : []
    })
  const picks = pickKinds(days.map((d) => d.facts))
  return new Map(days.map((d, i) => [d.iso, { facts: d.facts, pick: picks[i] }]))
}

/** The reason saju has for (or against) a kind, as the page can say it. */
function sajuFactOf(
  d: KindDay,
  r: DayReading,
  c: ChartFacts,
  /** What the element of the day does: a key of THEME_WHY. */
  effect: (kind: KindId, side: Side) => string
): (kind: KindId) => SajuFact {
  const tieFact = (sign: Sign, on: Side): SajuFact => {
    const fact = tieWith(r.facts, c, sign, on, d.minor) as TieFact
    const twins = SIGNS.flatMap((s) => {
      const t = s === sign ? null : tieWith(r.facts, c, s, on, d.minor)
      return t?.y === fact.y ? [t] : []
    })
    return { by: 'tie', fact, twins }
  }
  return (k) => {
    const { side, why } = sajuOf(d, k)
    if (!why || !side) return { by: 'nothing' }
    switch (why.by) {
      case 'tie':
        return tieFact(why.sign, side)
      case 'element':
        return {
          by: 'element',
          day: r.e,
          own: c.own as FiveElement,
          means: themeWhy(KIND_EFFECTS[k]!.theme, side, effect(k, side)),
          standIn: usesStandIn(d, k),
        }
      case 'helper':
      case 'resting':
        return { by: why.by }
      case 'strong':
      case 'weak':
        return { by: why.by, own: c.own as FiveElement }
      default:
        return why.star === 'learning'
          ? { by: 'learning', stem: d.stem, own: c.own as FiveElement }
          : { by: why.star, from: d.born }
    }
  }
}

/** The line of Western astrology for a kind on a day. `over`: it says the opposite, and saju was followed. */
const westWhy = (d: KindDay, kind: KindId, says: SkySays, over: boolean, L: AppLocale): string => {
  const a = says.angle
  /** The sentence of the mark names this angle as a bad spot. */
  const marked = !!a && d.badSpots.has(`${a.body}|${a.target}`)
  return skyLine(
    kind,
    { ...says, timed: d.timed, missing: d.sky.missing, young: d.minor, over, marked },
    L
  )
}

/** What the table of the thirteen kinds says about one kind on one day, with its two sentences. */
export interface KindSays {
  saju: Side | null
  sky: SkyWord
  sajuWhy: string
  skyWhy: string
}
/** iso → what the table says about any kind that day. */
export type MonthKinds = ReadonlyMap<string, (kind: KindId) => KindSays>
/** iso → the second line of Western astrology (`skyExtra`), without the things that are turned down that day. */
export type MonthExtras = ReadonlyMap<
  string,
  (refused: (kind: KindId) => boolean) => string | undefined
>

/** 'By Western astrology it is also a good day for …': only where it has no reason for the kind of the day. */
function extraOf(
  d: KindDay,
  { kind, level }: PickedKind,
  L: AppLocale,
  refused?: (kind: KindId) => boolean
): string | undefined {
  if (level !== 2 && level !== 2.5) return undefined
  const extra = extraSky(d, kind as KindId, refused)
  if (!extra) return undefined
  const { kind: of, angle } = extra
  return extraLine(of, { angle, timed: d.timed, young: d.minor, side: sideOfMark(d.k) }, L)
}

/** Why a day is of its kind: one line from saju, one from Western astrology, and what else belongs there. */
function kindWords(
  d: KindDay,
  { kind, side, level }: PickedKind,
  o: {
    sajuFact: (kind: KindId) => SajuFact
    /** How often this kind has come up before, moved by the birthday. */
    turn: number
    /** The line of the day asks for a hard talk, so its things may name one. */
    hard: boolean
    L: AppLocale
  }
): Pick<
  DayActs,
  | 'kind'
  | 'side'
  | 'young'
  | 'sajuWhy'
  | 'skyWhy'
  | 'skyState'
  | 'skyExtra'
  | 'basis'
  | 'note'
  | 'words'
> {
  const { sajuFact, L } = o
  const { minor: young } = d
  const { missing } = d.sky
  const west = (k: KindId, says: SkySays, over = false) => westWhy(d, k, says, over, L)
  const say = (id: NoteId) => noteLine(id, L)

  if (level === 5) {
    const want = sideOfMark(d.k)
    const held = heldSky(d)
    const against = held && sajuOf(d, held.kind).side
    return {
      kind,
      side,
      ...(young ? { young: true as const } : {}),
      sajuWhy: sajuLine(d.branch, against ? sajuFact(held.kind) : { by: 'none', side: want }, L),
      skyWhy: held ? west(held.kind, held) : skyNothing(want, missing, L),
      skyState: 'none',
      basis: 'none',
      note:
        kind === 'any'
          ? say('any')
          : want === 'leave'
            ? say('nothingToLeave')
            : held
              ? heldNote(held.kind, young, L)
              : say('nothingGood'),
      ...(kind === 'any'
        ? {}
        : { words: kindThings(kind, { young, free: d.free, side, turn: o.turn }, L) }),
    }
  }
  const shown = kind as KindId
  const saju = sajuOf(d, shown)
  const sky = skyOf(d, shown)
  const over = level === 4
  const extra = extraOf(d, { kind, side, level }, L)
  const basis = level === 1 ? 'both' : level === 3 ? 'sky' : 'saju'
  const note: NoteId | null =
    saju.why?.by === 'star' && saju.why.star === 'travel'
      ? 'trip'
      : saju.why?.by === 'resting'
        ? 'resting'
        : basis === 'both'
          ? 'both'
          : null
  return {
    kind,
    side,
    ...(young ? { young: true as const } : {}),
    sajuWhy: sajuLine(d.branch, level === 3 ? { by: 'nothing' } : sajuFact(shown), L),
    skyWhy: west(shown, sky, over),
    skyState: sky.word,
    ...(extra ? { skyExtra: extra } : {}),
    basis,
    ...(note ? { note: say(note) } : {}),
    words: kindThings(
      shown,
      { young, free: d.free, side, turn: o.turn, light: side === 'do' && !o.hard },
      L
    ),
  }
}

/** One line of a day while it is being written: its reason in saju, or else in Western astrology. */
interface Row {
  kind: KindId | 'any'
  side: Side
  row: ActRow
  /** null: the line has no reason of its own in saju. */
  fact: SajuFact | null
  sky?: string
  /** The row of the evidence the reason comes from. */
  key: string
}

/** The animal of the day is a close or a good match for the one of the birth day. Some such pairs rub as well. */
export const matchesBirthDay = (facts: DayFacts): boolean =>
  facts.relations.some((r) => r.natalPillar === 'day' && LIFT_TIES.includes(r.kind))

/**
 * iso → what to do and what to leave, and what the table of the kinds says about every kind (dayPurpose.ts asks for
 * one thing). A day without evidence is left out.
 */
export function monthDays(input: MonthActsInput): {
  acts: Map<string, DayActs>
  kinds: MonthKinds
  extras: MonthExtras
} {
  const { locale: L, ym, natal } = input
  const { c, off, read } = monthReader(input)
  const seed = seedOf(natal.pillars)
  const monthNo = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5))
  /** Lines and sentences already read this month, and how often a sentence was. */
  const used = new Set<string>()
  const said = new Map<string, number>()
  /** Of several ways to say a thing, the one read least this month. `d`: the day, so they take turns. */
  const least = <T>(ways: readonly T[], text: (w: T) => string, d: number): T => {
    const order = ways.map((_, i) => ways[(monthNo + d + i) % ways.length])
    const n = (w: T) => said.get(text(w)) ?? 0
    const best = order.reduce((m, w) => (n(w) < n(m) ? w : m))
    said.set(text(best), n(best) + 1)
    return best
  }

  const out = new Map<string, DayActs>()

  // The best day chooses first, then the other marked days: a part of life that has come up often enough
  // makes way on the days that say least.
  const turnOf = (k: DayKind) => (k === 'best' ? 0 : LEVEL[k] === 2 ? 1 : LEVEL[k] === 0 ? 2 : 3)
  const order = [...input.days].sort(
    (a, b) => turnOf(a.k) - turnOf(b.k) || (a.iso < b.iso ? -1 : 1)
  )

  const readings = new Map(input.days.map((d) => [d.iso, read(d)] as const))
  /**
   * Two days with an element of the same side and the same animal (or two animals that do the same) have the
   * same reasons. When their marks differ, a third one says what tips it: on the marked day, or else on the
   * day without a mark.
   */
  const ties = (r: NonNullable<ReturnType<typeof read>>) =>
    (['do', 'leave'] as const)
      // Beside an element only the animal of the other side is named.
      .filter((side) => side !== r.element?.side)
      .map((side) => {
        const a = r.animals.find((o) => o.side === side)
        return !a ? '' : a.kind === 'animal' ? `${strength(a.fact.tie)}|${a.fact.sign}` : a.kind
      })
      .join(' ')
  const step = (d: ActsDay) => LEVEL[d.k]
  const alike = (d: ActsDay) => {
    const r = readings.get(d.iso)
    return input.days.filter((o) => {
      const q = readings.get(o.iso)
      if (!r || !q || q.element?.side !== r.element?.side) return false
      if (q.x !== r.x && ties(q) !== ties(r)) return false
      const [up, low] = step(d) > step(o) ? [r, q] : [q, r]
      // 'the element you need most' beside 'your second-best element': the words say it already.
      return step(o) !== step(d) && !(c.stable && up.e === c.helps[0] && low.e !== c.helps[0])
    })
  }
  /** Which side needs a third reason: true for the day, false against it, null for none. */
  const tipOf = (d: ActsDay): boolean | null => {
    const others = alike(d)
    if (!others.length) return null
    if (step(d) !== 1) return step(d) > 1
    const own = (o: ActsDay) => {
      const r = readings.get(o.iso)
      const told = r?.animals.find((a) => a.side !== r.element?.side)?.key ?? ''
      return !!r?.extra(step(o) > 1, new Set([told]), true)
    }
    const open = others.find((o) => !own(o))
    return open ? step(open) < 1 : null
  }

  /** Why the day has its mark, or what evens out on a day without one. */
  const whyOf = (day: ActsDay, reading: DayReading) => {
    const { facts, x, stem, elementWay, element, animals } = reading
    const fresh = (ways: readonly string[]) => least(ways, (w) => w, Number(day.iso.slice(8)))
    const markSide = markSideOf(day.k)
    const up = animals.find((r) => r.side === 'do')
    const down =
      animals.find((r) => r.side === 'leave' && r.kind !== 'makes') ??
      animals.find((r) => r.side === 'leave')
    const covers = new Set<string>()
    /** The evidence rows the window names. The fold shows them first. */
    const from = new Set<string>()
    const cover = (key: string) => {
      covers.add(key)
      from.add(key)
    }
    /** The reasons the sentence below names, each one as a sentence that stands alone. */
    const told: { side: Side; size: number; text: string }[] = []
    const elementClause = (): Clause => {
      if (stem) cover('stem')
      const way = elementWay as Clause
      if (element) told.push({ ...element, text: `${dayIntro(facts, L)} ${whole(way, L)}` })
      return way
    }
    /** The other signs the same animal touches on that side: named in the same breath. */
    const mates = (r: Reason) =>
      r.kind === 'animal'
        ? animals.flatMap((o) =>
            o !== r && o.kind === 'animal' && o.side === r.side && o.size >= BIG ? [o] : []
          )
        : []
    /** The ones the sentence really names. */
    const named = (r: Reason) => {
      if (r.kind !== 'animal') return []
      const more = mates(r)
      const second = secondSign(
        r.fact,
        more.map((m) => m.fact)
      )
      return more.filter((m) => m.fact.y === r.fact.y || m.fact === second)
    }
    /** `brief`: one sign only, where the sentence has three parts already. */
    const animalClause = (r: Reason, brief = false): Clause => {
      cover(r.key)
      if (r.kind === 'makes') {
        told.push({ side: r.side, size: r.size, text: whole(r.clause, L) })
        return r.clause
      }
      if (r.kind !== 'animal') {
        told.push({ side: r.side, size: r.size, text: helperRow(x, false, L)[0] })
        return helperClause(x)
      }
      const more = named(r).filter((m) => !brief || m.fact.y === r.fact.y)
      more.forEach((m) => cover(m.key))
      told.push({ side: r.side, size: r.size, text: dateTie(r.fact, L) })
      return tieClause(
        r.fact,
        more.map((m) => m.fact)
      )
    }
    const sizeOf = (r: Reason | undefined): number =>
      r ? named(r).reduce((sum, m) => sum + m.size, r.size) : 0
    /**
     * Is `a` the biggest animal tie of the day? Then it is never left out: a helper animal is no tie, and two
     * smaller ties do not hide a bigger one.
     */
    const biggest = (a: Reason, b: Reason) =>
      a.kind === 'animal' && a.size >= BIG && (b.kind !== 'animal' || a.size > b.size)

    /** The strongest thing left that has a name, once the rest of the sentence stands. */
    const extra = (forIt: boolean, old = false): Clause | null => {
      const x = reading.extra(forIt, covers, old)
      if (!x) return null
      if (x.animal) return animalClause(x.animal)
      cover(x.key)
      told.push({ side: forIt ? 'do' : 'leave', size: x.size, text: whole(x.said, L) })
      return x.said
    }

    /** The element and the animal of one side, as far as they are on it, and the bigger one of the two. */
    const sideOf = (side: Side) => {
      const animal = side === 'do' ? up : down
      const el = element?.side === side ? element : null
      return { animal, el, size: (el?.size ?? 0) + sizeOf(animal) }
    }
    /** The sentence itself says which of two reasons counts for more. */
    let settled = false
    const settles = (pro: Clause, against: Clause, forIt: boolean): string => {
      settled = true
      return weighs(pro, against, forIt, L)
    }
    const whyMark = (): string | null => {
      const plus = sideOf('do')
      const minus = sideOf('leave')
      const tip = tipOf(day)
      if (markSide) {
        const forIt = markSide === 'do'
        const [mine, other] = forIt ? [plus, minus] : [minus, plus]
        const elFirst = (s: typeof mine) => !!s.el && s.el.size >= sizeOf(s.animal)
        if (!mine.size) {
          // Neither speaks for the mark: name what does, and what stands against it.
          const more = extra(forIt, true)
          if (!more) return reading.blind(forIt) ? fresh(unsureWays(L)) : null
          if (other.size < 1.5) return whole(more, L)
          const against = elFirst(other) ? elementClause() : animalClause(other.animal as Reason)
          return butWhole(against, more, L)
        }
        // The other side is left out only when it is small and nobody would miss it: the reader knows from
        // the line under the birthday, and from every other day, on which side an element stands.
        // An animal that helps one sign and argues with another counts by what is left over.
        const paid =
          (!!mine.animal &&
            sizeOf(mine.animal) >= sizeOf(other.animal) &&
            !(other.animal && biggest(other.animal, mine.animal))) ||
          // The best day does not open with an odd reason that did not matter.
          (day.k === 'best' && other.animal?.kind === 'makes')
        const loud = !!other.animal && sizeOf(other.animal) >= BIG && !(mine.el && paid)
        // For the day the element and a helper animal, against it a big tie of the same animal: all three.
        if (loud && !other.el && mine.el && mine.animal?.kind === 'helper')
          return butAnd(
            animalClause(other.animal as Reason, true),
            animalClause(mine.animal),
            elementClause(),
            L
          )
        if (other.el || loud) {
          const weight = (other.el?.size ?? 0) + (loud ? sizeOf(other.animal) : 0)
          const first = elFirst(mine)
          const enough = (first ? (mine.el?.size ?? 0) : sizeOf(mine.animal)) > weight
          const two = !!other.el && loud && !elFirst(other)
          const brief = two || !enough || tip !== null
          const against = [
            ...(other.el ? [elementClause()] : []),
            ...(!other.el || two ? [animalClause(other.animal as Reason, brief)] : []),
          ]
          const pro = first ? elementClause() : animalClause(mine.animal as Reason, brief)
          if (against.length > 1) return andBut(against[0], against[1], pro, L)
          if (!brief) return settles(pro, against[0], forIt)
          const third = !first && mine.el ? elementClause() : extra(forIt, true)
          return third
            ? butAnd(against[0], pro, third, L)
            : enough
              ? settles(pro, against[0], forIt)
              : butWhole(against[0], pro, L)
        }
        if (mine.el && mine.animal) {
          const two = both(elementClause(), animalClause(mine.animal), L)
          const more = tip === null ? null : extra(forIt, true)
          return more ? `${two} ${whole(more, L)}` : two
        }
        const one = mine.el ? elementClause() : animalClause(mine.animal as Reason)
        const more = extra(forIt, tip !== null)
        return more ? both(one, more, L) : whole(one, L)
      }
      // No mark.
      if (plus.size && minus.size) {
        // The element and an animal on one side, another animal on the other: the bigger tie is never left out.
        const [strong, weak] = plus.el ? [plus, minus] : [minus, plus]
        if (
          strong.el &&
          strong.animal &&
          strong.animal.kind !== 'makes' &&
          weak.animal &&
          (sizeOf(strong.animal) >= sizeOf(weak.animal) || biggest(strong.animal, weak.animal))
        )
          return andBut(
            elementClause(),
            animalClause(strong.animal, true),
            animalClause(weak.animal, true),
            L
          )
        const pro = plus.el ? elementClause() : animalClause(plus.animal as Reason)
        const con = minus.el ? elementClause() : animalClause(minus.animal as Reason)
        const third = tip === null ? null : extra(tip, true)
        // The tip stands beside the side it speaks for.
        if (third) return tip ? butAnd(con, pro, third, L) : butAnd(pro, con, third, L)
        const [small, big] = [plus.size, minus.size].sort((a, b) => a - b)
        return small >= big * 0.6 ? evensOut(pro, con, L) : butWhole(pro, con, L)
      }
      const some = plus.size ? plus : minus
      const most = (forIt: boolean) =>
        Math.max(0, ...reading.left(forIt, covers).map((r) => r.size))
      if (!some.size)
        return fresh(
          reading.blind(null)
            ? unsureWays(L)
            : quietWays(Math.max(most(true), most(false)) < BIG, L)
        )
      const forIt = some === plus
      const one = some.el ? elementClause() : animalClause(some.animal as Reason)
      if (some.el && some.animal && some.animal.size >= BIG) {
        const two = animalClause(some.animal)
        const more = extra(!forIt)
        return more ? andBut(one, two, more, L) : `${both(one, two, L)} ${notEnough(forIt, L)}`
      }
      const more = extra(!forIt)
      return more
        ? butWhole(one, more, L)
        : butAlone(
            one,
            fresh(
              aloneWays(forIt, reading.left(forIt, covers).reduce((n, r) => n + r.size, 0) < BIG, L)
            ),
            L
          )
    }
    const sentence = whyMark()
    /**
     * What the sentence names, for the mark minus against it, is less than one big reason: then the reader is
     * told that more stands on that side. Else two days with the same words would have different marks.
     */
    const more = ((): string => {
      if (!sentence || settled || !markSide || !covers.size || reading.blind(null)) return ''
      const forIt = markSide === 'do'
      const sum = (side: boolean, told: ReadonlySet<string>) =>
        reading.left(side, told).reduce((n, r) => n + r.size, 0)
      const rest = sum(forIt, covers) - sum(!forIt, covers)
      const all = sum(forIt, NONE) - sum(!forIt, NONE)
      const others = reading.left(forIt, covers).filter((r) => r.size >= 1)
      return all - rest < BIG && rest > 0 && others.length > 1 ? ` ${moreOf(forIt, L)}` : ''
    })()
    return { sentence, more, covers, from, told }
  }

  // Every mark gets its sentence before any day gets its kind: the kind must not call a meeting good that the
  // sentence of the mark calls a bad spot.
  const whys = new Map(
    order.flatMap((d) => {
      const r = readings.get(d.iso)
      return r ? [[d.iso, whyOf(d, r)] as const] : []
    })
  )
  const kinds = kindsOf(input, c, off.shut, readings, whys)
  /** How often a kind comes up this month: as the kind of a day, all counted before, and as a second line. */
  const times = new Map<string, number>()
  for (const { pick } of kinds.values()) {
    const at = `${pick.side}|${pick.kind}`
    times.set(at, (times.get(at) ?? 0) + 1)
  }
  /** How often a kind has come up so far, for its three words. */
  const turns = new Map<string, number>()
  const says = new Map<string, (kind: KindId) => KindSays>()

  for (const day of order) {
    const reading = readings.get(day.iso)
    const why = whys.get(day.iso)
    const kindOf = kinds.get(day.iso)
    if (!reading || !why || !kindOf) continue
    const { facts, minor, part, e, x } = reading
    const { sentence, more, covers, from, told } = why
    const { facts: d, pick } = kindOf
    const { kind, side, level } = pick
    const other: Side = side === 'do' ? 'leave' : 'do'
    /** Christmas and the like, and a day to take it easy: nobody wants a chore. */
    const rest = day.k === 'easy' || off.shut.has(day.iso)
    const span = longestSpan(day.hours)
    const not = new Set<string>([
      ...(off.shut.has(day.iso) ? (['open'] as const) : []),
      minor ? 'grown' : 'young',
      ...(span && span.from >= 15 * 60 ? (['early'] as const) : []),
      ...(span && span.to > span.from && span.to <= 17 * 60 ? (['late'] as const) : []),
      // A day to take it easy never says "start now", and never gives a reason to.
      ...(day.k === 'easy' ? STARTS : []),
      ...(rest ? ['chore'] : []),
      // Nothing of one's own gets finished on a day whose animal is against the birth hour (own projects).
      ...(tieWith(facts, c, 'time', 'leave', minor) || against(reading, 'time') ? ['finish'] : []),
      // No idea is pitched and no plan is judged on a day whose animal is against work, or school.
      ...(part === 'week' && tieWith(facts, c, 'month', 'leave', minor) ? ['meet'] : []),
      // No hard talk on Christmas and the like, nor on a day on which it is easy to argue with family, at work
      // or with the one you love.
      ...(off.shut.has(day.iso) ||
      SIGNS.some(
        (s) =>
          s !== 'time' &&
          !(s === 'month' && part === 'free') &&
          (tieWith(facts, c, s, 'leave', minor) || against(reading, s))
      ) ||
      reading.left(false, NONE).some((r) => r.g.key === 'marker:양인')
        ? ['hard']
        : []),
    ])
    const fits = ([, , ...tags]: ActRow) => !tags.some((t) => not.has(t))

    const n = Number(day.iso.slice(8))
    const fresh = (ways: readonly string[]) => least(ways, (w) => w, n)
    const lead: Side = markSideOf(day.k) ?? 'do'

    // ── The two lines ──
    /** The lines of a kind in this birthday's order, the ones for good days first. */
    const rowsOf = (k: KindId | 'any', on: Side): readonly ActRow[] => {
      const inOrder = (set: LineSet, salt: number) => {
        const mine = shuffled(linesOf(k, set, part), seed * 31 + KEYS.indexOf(k) * 7 + salt)
        const start = monthNo * Math.ceil(mine.length / 2)
        return mine.map((_, i) => mine[(start + i) % mine.length])
      }
      const rows =
        on === 'leave'
          ? inOrder('leave', 1)
          : day.k === 'best'
            ? [...inOrder('best', 2), ...inOrder('good', 4)]
            : day.k === 'good'
              ? [...inOrder('good', 4), ...inOrder('do', 3)]
              : inOrder('do', 3)
      const ok = rows.filter(fits)
      return ok.length ? ok : rows
    }
    let beside: { row: ActRow; kind: KindId | 'any' } | null = null
    const calm = (row: ActRow, k: KindId | 'any') =>
      !beside ||
      !(
        argue(row[0], beside.row[0]) ||
        ARGUES[k]?.includes(beside.row[0]) ||
        ARGUES[beside.kind]?.includes(row[0])
      )
    /** New lines of a kind that has not come up too often yet. */
    const open = (k: KindId, on: Side, always: boolean): boolean =>
      (always || (times.get(`${on}|${k}`) ?? 0) < often(on, k)) &&
      rowsOf(k, on).some((row) => !used.has(row[0]) && calm(row, k))
    /** What the element of the day does for a kind: one answer all day, the one its line names. */
    const effects = new Map<string, string>()
    const effect = (k: KindId, on: Side, named?: string | null): string => {
      const at = `${k}|${on}`
      const key =
        effects.get(at) ?? least(named ? [named] : effectsOf(k, on), (w) => `${at}|${w}`, n)
      effects.set(at, key)
      return key
    }
    /** A line that has not been read this month, if possible with a reason that has not been read either. */
    const line = (k: KindId | 'any', on: Side): ActRow => {
      const rows = rowsOf(k, on)
      const why = (row: ActRow) => `${on}|${k}|${effectOf(k, on, row)}`
      const news = rows.filter((row) => !used.has(row[0]) && calm(row, k))
      const row =
        news.find((o) => !(effectOf(k, on, o) && used.has(why(o)))) ??
        news[0] ??
        rows.find((o) => calm(o, k)) ??
        rows[0]
      used.add(row[0])
      used.add(why(row))
      beside = { row, kind: k }
      if (k !== 'any' && effectsOf(k, on).length) effect(k, on, effectOf(k, on, row))
      return row
    }

    const row = line(kind, side)
    const sajuFact = sajuFactOf(d, reading, c, effect)
    says.set(day.iso, (k) => {
      const west = skyOf(d, k)
      const { side: on } = sajuOf(d, k)
      return {
        saju: on,
        sky: west.word,
        // The element of the day has a sentence of its own in every list.
        sajuWhy: sajuLine(x, sajuFactOf(d, reading, c, (o, s) => effectsOf(o, s)[0])(k), L),
        skyWhy: westWhy(d, k, west, false, L),
      }
    })
    const turn = turns.get(kind) ?? 0
    turns.set(kind, turn + 1)
    const hard = row.includes('hard')
    const words = kindWords(d, pick, { sajuFact, turn: seed + monthNo + turn, hard, L })

    /** The row of the evidence a saju reason comes from. */
    const rowKey = (k: KindId): string => {
      const by = sajuOf(d, k).why
      return by?.by === 'tie'
        ? `rel:${x}|${by.sign}|b`
        : by?.by === 'helper'
          ? 'marker:천을귀인'
          : by?.by === 'star' && by.star === 'learning'
            ? 'marker:문창'
            : ''
    }
    const angle = level === 3 ? skyOf(d, kind as KindId).angle : undefined
    const first: Row = {
      kind,
      side,
      row,
      ...(level === 5
        ? { fact: null, key: '' }
        : angle
          ? {
              fact: null,
              sky: lineOnly(words.skyWhy as string),
              key:
                [...covers].find(
                  (o) => o.startsWith(`astro:${angle.body} `) && o.endsWith(` ${angle.target}`)
                ) ?? '',
            }
          : { fact: sajuFact(kind as KindId), key: rowKey(kind as KindId) }),
    }
    /** What saju has to say on the other side, the reasons the mark has just named first. */
    const turned = first.fact?.by === 'tie' || first.fact?.by === 'helper'
    const animal = (k: KindId) => {
      const by = sajuOf(d, k).why?.by
      return by === 'tie' || by === 'helper'
    }
    /** A big tie the sentence of the mark leaves out: it is said here, however often its kind has come up. */
    const untold = (k: KindId) => {
      const key = rowKey(k)
      const g = covers.has(key) ? undefined : day.ev?.groups.find((o) => o.key === key)
      return !!g && key.startsWith('rel:') && Math.abs(g.lift - g.pull) >= BIG
    }
    const next = KIND_IDS.filter(
      (k) =>
        k !== kind &&
        k !== 'rest' &&
        canShow(d, k, other) &&
        !(other === 'do' && day.k === 'easy' && NOT_EASY.includes(k)) &&
        !(other === 'do' && rest && k === 'chores') &&
        sajuOf(d, k).side === other &&
        // Some animals match the birth day and rub at it as well (Snake and Monkey): no line says 'love needs
        // more patience' on such a day (dayPurpose, rule 5).
        !(other === 'leave' && k === 'date' && matchesBirthDay(facts)) &&
        // Not a thing Western astrology speaks about the other way on the same day.
        skyOf(d, k).word !== (other === 'do' ? 'against' : 'help') &&
        open(k, other, untold(k))
    ).sort(
      (a, b) =>
        Number(untold(b)) - Number(untold(a)) ||
        // What the animal of the day does on the other side comes first: never a helper without its but.
        (turned ? Number(animal(b)) - Number(animal(a)) : 0) ||
        Number(covers.has(rowKey(b))) - Number(covers.has(rowKey(a))) ||
        sajuOf(d, b).size - sajuOf(d, a).size
    )[0]
    const second: Row | null = next
      ? {
          kind: next,
          side: other,
          row: line(next, other),
          fact: sajuFact(next),
          key: rowKey(next),
        }
      : day.k === 'easy'
        ? { kind: 'rest', side: other, row: line('rest', other), fact: null, key: '' }
        : null

    if (next) times.set(`${other}|${next}`, (times.get(`${other}|${next}`) ?? 0) + 1)

    /** Every way to say the reason: with the name of the day, or under a "Why:" that has named it. */
    const ways = ({ kind: k, side: on, fact, sky }: Row, named: boolean): string[] => {
      if (sky) return [sky]
      if (!fact) return []
      switch (fact.by) {
        case 'tie':
          return tieRow(fact.fact, on, named, L)
        case 'helper':
          return helperRow(x, named, L)
        case 'element': {
          const { theme } = KIND_EFFECTS[k as KindId]!
          return themeRow(theme, on, effect(k as KindId, on), e, c.own as FiveElement, named, L)
        }
        case 'nothing':
        case 'none':
          return []
        default:
          return [sajuRow(x, fact, named, L)]
      }
    }
    const bare = (r: Row) => !ways(r, true).length
    // Neither the mark nor the line has a reason with a name: then the window says where the list is.
    const reason = sentence ?? (bare(first) ? seeList(L) : null)
    /**
     * A line without a reason of its own takes the one of the mark: the whole sentence where it fits on the
     * Today card, else its strongest part. On a day without a mark that is what holds the day back. The name
     * of the day alone is no reason.
     */
    const smallWhy = (): string => {
      if (!sentence) return ''
      const all = `${dayIntro(facts, L)} ${sentence}`
      if (fitsCard(all, L)) return all
      const on = markSideOf(day.k) ?? 'leave'
      const fit = told.filter((t) => fitsCard(t.text, L))
      const order = [...fit].sort(
        (a, b) => Number(b.side === on) - Number(a.side === on) || b.size - a.size
      )
      return order[0]?.text ?? ''
    }
    const act = (r: Row): DayAct => {
      const out = { text: r.row[L === 'ko' ? 1 : 0], kind: r.kind }
      if (bare(r)) return { ...out, why: smallWhy(), ...(reason ? { short: null } : {}) }
      if (day.ev?.groups.some((g) => g.key === r.key)) from.add(r.key)
      const why = fresh(fitting(ways(r, false)))
      const short = fresh(ways(r, true))
      return { ...out, why, ...(reason ? { short: covers.has(r.key) ? null : short } : {}) }
    }
    const lines: Record<Side, DayAct | null> = { do: null, leave: null }
    lines[side] = act(first)
    if (second) lines[other] = act(second)

    out.set(day.iso, {
      lead,
      ...lines,
      mark: reason ? `${dayIntro(facts, L)} ${reason}${more}` : null,
      keys: [...from],
      title: kindTitle(kind, day.k, side, minor, L),
      ...(kind === 'rest' && day.k === 'easy' ? { under: restNote(L) } : {}),
      ...words,
    })
  }

  // The best day has a day to take when it can't be this one: later, and good for the same kind of thing.
  const best = input.days.find((d) => d.k === 'best')
  const top = best && out.get(best.iso)
  if (best && top?.mark) {
    const next = input.days
      .filter((d) => d.k === 'good' && d.iso > best.iso)
      .filter((d) => top.kind === 'any' || out.get(d.iso)?.kind === top.kind)
      .reduce<ActsDay | null>((m, d) => (!m || d.score > m.score ? d : m), null)
    if (next)
      top.next = {
        iso: next.iso,
        text: bestSentence(dayInMonth(next.iso, L), best.score - next.score <= 3, L),
      }
  }
  return {
    acts: new Map(input.days.flatMap((d) => (out.has(d.iso) ? [[d.iso, out.get(d.iso)!]] : []))),
    kinds: says,
    extras: new Map(
      [...kinds].map(([iso, { facts, pick }]) => [iso, (no) => extraOf(facts, pick, L, no)])
    ),
  }
}

// ── The month: who the reader is ────────────────────────────────────

/**
 * One plain line about somebody born on this day, by the kind of its element (the ten day stems): a habit a
 * friend would notice, never a fate. The couple report describes the ten the same way. Short: with the words
 * before it the English takes two lines on a phone.
 */
const PERSON: Readonly<Record<string, readonly [en: string, ko: string]>> = {
  甲: ['you’d rather start than be told how', '시키는 대로 하기보다 먼저 시작하는 사람이에요'],
  乙: ['where others push, you go around', '남들이 밀어붙일 때 돌아갈 길을 찾는 사람이에요'],
  丙: ['your face gives your mood away', '기분이 얼굴에 다 보이는 사람이에요'],
  丁: ['you remember small things people say', '사람들이 한 작은 말까지 기억하는 사람이에요'],
  戊: ['you’re hard to rush', '재촉한다고 서두르지 않는 사람이에요'],
  己: ['you notice when someone needs a hand', '도와줄 일을 먼저 알아보는 사람이에요'],
  庚: ['you say it straight and get it done', '바로 말하고 시작한 건 끝내는 사람이에요'],
  辛: ['you have a good eye for small things', '눈썰미가 좋은 사람이에요'],
  壬: ['you think big and get bored fast', '크게 생각하고 금방 싫증도 내는 사람이에요'],
  癸: ['you notice what others miss', '남들이 지나친 걸 알아차리는 사람이에요'],
}

/** The line under the birthday and the four signs. Only counted facts. */
export function monthKey(input: MonthActsInput, minor: boolean): MonthKey {
  const { locale: L, natal } = input
  const c = chartFacts(natal, input.balanceStable)
  const ko = L === 'ko'
  const own = c.own ? ELEMENT_WORD[c.own][L] : null
  const helps = c.helps.map((e) => ELEMENT_WORD[e][L])
  const timed = !!natal.pillars.time

  const best = c.stable ? helps[0] : undefined
  const turns = natal.pillarAlts.some((a) => a.pillar === 'day' && altMinutes(a) >= 120)
  const person = turns ? undefined : PERSON[natal.pillars.day[0]]
  const lines = [
    own &&
      (ko
        ? `사주로 보면 나는 ${own}의 날에 태어났어요.${person ? ` ${person[1]}.` : ''}`
        : `In Korean astrology you were born on ${an(own)} day${person ? `: ${person[0]}` : ''}.`),
    // Without a birth time the honest sentence takes this place: a few marks, even the best day, can be others.
    own &&
      timed &&
      (ko
        ? helps[1]
          ? `${helps[0]}의 날이 가장 좋고, ${helps[1]}의 날도 좋아요.`
          : `${helps[0]}의 날이 가장 좋아요.`
        : `Best for you: ${helps[0]} days.${helps[1] ? ` Good for you: ${helps[1]} days.` : ''}`),
    // Born on an Earth day, and Earth days are hard: that needs its reason.
    own &&
      timed &&
      c.stable &&
      c.avoid.includes(c.own as FiveElement) &&
      (ko
        ? `${josa(own, '은', '는')} 이미 ${c.ownParts >= 3 ? '많아서' : '넉넉해서'} ${own}의 날은 힘들어요.`
        : `Hard for you: ${own} days, because you have ${c.ownParts >= 3 ? 'a lot of' : 'enough'} ${own} already.`),
    !timed &&
      (ko
        ? '태어난 시각이 없으면 가장 좋은 날도 바뀔 수 있어요.'
        : 'No birth time: even the best day may change.'),
  ].filter((l): l is string => !!l)
  const who: MonthKey['who'] = lines.length ? { text: lines.join(' ') } : null

  const signs: SignRow[] = []
  for (const s of SIGNS) {
    const b = c.signs[s]
    if (b) signs.push(signRow(signKey(s, minor), b, L))
  }
  const helpers = [...c.helpers].map((b) => ANIMAL[b][L])
  // A few minutes around midnight are no question worth asking.
  const turn = natal.pillarAlts.find((a) => a.pillar === 'day' && altMinutes(a) >= 15)
  const other = c.signs.year ? otherYearAnimal(natal, c.signs.year) : null
  return {
    who,
    signs,
    ...(best ? { best } : {}),
    ...(turn ? { turn: pageWords.dayTurn(clock(turn.switchHm, L), turn.altBefore, L) } : {}),
    ...(other && c.signs.year
      ? { year: pageWords.yearAnimal(ANIMAL[c.signs.year][L], ANIMAL[other][L], L) }
      : {}),
    helpers: helpers.length === 2 ? helpers : [],
  }
}

/**
 * The saju year turns in early February, the calendar year on January 1 and the zodiac year at the Lunar New
 * Year. A birthday between them: the animal the reader may know as their own, when it is another one.
 */
function otherYearAnimal(natal: ActsNatal, own: string): string | null {
  const branches = Object.keys(ANIMAL)
  const calendar = branches[(Number(natal.birthDate.slice(0, 4)) + 8) % 12]
  const zodiac = branches.find((b) => ANIMAL[b].en === natal.zodiacAnimal)
  return [calendar, zodiac].find((b) => b && b !== own) ?? null
}

/** Is the reader under 19 on the first day of this month? */
export const minorInMonth = (birthDate: string, ym: string): boolean =>
  isMinorAge(ageOn(birthDate, `${ym}-01`))
