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
 *  5. good and best days lead with "do", take-it-easy days with "leave", the others with "do". An element
 *     that is hard on the reader gives a line to leave, every other one a line to do. No line of a
 *     take-it-easy day asks for a start (`start`).
 *  6. The two lines never share a part of life. When the first one is about the animal of the day and that
 *     animal argues with another sign (or the other way round), the second line says so.
 *  7. A part of life comes up a few times a month at most (`often`). A day that has nothing new to say gets a
 *     small thing without a reason. Weekends and holidays have no line about the office.
 *  8. A line whose reason stands in `mark` has none of its own (`short: null`). Inside a month a sentence
 *     comes back only when every other way to say it is used up.
 *  9. Under 19: school instead of work, close friends instead of love, and no line meant for grown-ups.
 * 10. A line with a time of day ("before lunch", "at dinner") never fights the best hours of that day, and
 *     two lines that argue never stand on one day (NOT_TOGETHER).
 * 11. The best day names another one only when that one is still to come and good for the same part of life.
 * 12. `title` names the day by its line to do ("A day for friends", "Good day for family", "Best day for
 *     love"). The month line and the shared text use the same name.
 * 13. The birth pillars choose the order of a list and the month where it starts: one birthday always reads
 *     the same, two birthdays do not read alike, and a month does not repeat the one before.
 *
 * Pure: no clock, no locale switch, same input, same text.
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { FiveElement } from '@/lib/saju/types'
import type { LuckRelationKind } from '@/lib/saju/currentUnse'
import { BRANCHES, BRANCH_ELEMENT_KO, CHEONEUL_GWIIN_MAP, STEMS } from '@/lib/saju/constants'
import type { DayFacts } from '../dayFacts'
import { isMinorAge } from '../minorSafe'
import { formedElementOf } from './dayCross'
import { ANIMAL, ELEMENT_WORD, STEM_ELEMENT, clock } from './dayCrossWords'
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
  elementClause as sayElement,
  evensOut,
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
  type SignName,
  type TieFact,
} from './dayActBecause'
import {
  BEST_LINES,
  DO_LINES,
  GOOD_LINES,
  LEAVE_LINES,
  NOT_TOGETHER,
  titleOf,
  whyOfRow,
  type ActNeed,
  type ActPart,
  type ActRow,
  type ActTopic,
  type ThemeTopic,
} from './dayActWords'
import { longestSpan } from './hourSpan'
import { monthName, say as pageWords } from './plainWords'
import { holidaysInMonth, nthWeekday } from './publicHolidays'
import type { DayAct, DayActs, DayKind, MonthKey, PlainEvidence, SignRow } from './plainTypes'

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
}

// ── The birth, in words ─────────────────────────────────────────────

const AREA_OF: Readonly<Record<Sign, ActTopic>> = {
  year: 'home',
  month: 'work',
  day: 'people',
  time: 'making',
}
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
  helpers: ReadonlySet<string>
  /** Animals (branches) of the pillars that hold for the birth date (rule 9). */
  signs: Partial<Record<Sign, string>>
  /** Every pillar holds for the birth date (rule 9). */
  sure: boolean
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
    much: [...new Set(avoid)].filter((e) => !helps.includes(e) && parts.includes(e)),
    helpers: new Set(
      (CHEONEUL_GWIIN_MAP[p.day[0]] ?? []).filter((b) =>
        dayStems.every((x) => CHEONEUL_GWIIN_MAP[x]?.includes(b))
      )
    ),
    signs,
    stable: balanceStable,
    sure: alts.length === 0,
  }
}

// ── The reasons of a day ────────────────────────────────────────────

/**
 * What moved the day besides its element, as the reader can check it. `key`: the row of the evidence it comes
 * from (PlainEvidence.groups). `makes`: a pair that adds up to an element the chart has no room for; it
 * touches no part of life. `theme`: what the element means. `small`: no reason of its own.
 */
type Reason =
  | { kind: 'helper'; key: string; side: Side; size: number; topic: ActTopic }
  | { kind: 'animal'; key: string; side: Side; size: number; topic: ActTopic; fact: TieFact }
  | { kind: 'makes'; key: string; side: 'leave'; size: number; topic: null; clause: Clause }
  | { kind: 'theme'; key: 'stem'; side: Side; size: number; topic: ThemeTopic }
  | { kind: 'small'; key: ''; side: Side; size: 0; topic: 'small' }
type Row = Exclude<Reason, { kind: 'makes' }>
/** Something else the window can name: another animal of the day, or a finished sentence about one row. */
type Extra = { size: number; key: string } & (
  | { animal: Reason; said?: undefined }
  | { animal?: undefined; said: Clause }
)

/** The part of life a sign stands for (under 19 the birth month is school: duties). */
const topicOf = (sign: Sign, minor: boolean): ActTopic =>
  minor && sign === 'month' ? 'duty' : AREA_OF[sign]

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
  // One birth chart hears one word about them all month, never "old partner" beside "awkward match".
  return lift ? undefined : PULL_TIES.find((k) => on.some((r) => r.kind === k))
}

function tieWith(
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
function animalsOf(
  ev: PlainEvidence,
  facts: DayFacts,
  c: ChartFacts,
  minor: boolean,
  quiet: (s: SignName) => boolean
): Array<Extract<Reason, { kind: 'helper' | 'animal' | 'makes' }>> {
  const out: Array<Extract<Reason, { kind: 'helper' | 'animal' | 'makes' }>> = []
  for (const g of ev.groups) {
    // Some pairs lift and pull at once (the Tiger and the Pig): what is left over is what counts.
    const net = g.lift - g.pull
    const side: Side = net > 0 ? 'do' : 'leave'
    const size = Math.abs(net)
    const key = g.key
    if (size < 1) continue
    if (key === 'marker:천을귀인') {
      if (side === 'do' && c.helpers.has(facts.pillar.branch))
        out.push({ kind: 'helper', key, side, size, topic: 'help' })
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
      out.push({ kind: 'animal', key, side, size, topic: topicOf(sign, minor), fact })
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
        topic: null,
        clause: makesClause(
          { x: facts.pillar.branch, y, sign: signKey(sign, minor), tie: pair.kind },
          made,
          quiet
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
/** Family days on which shops and museums are mostly shut. */
const SHUT = new Set(['01-01', '12-24', '12-25', '12-31'])

/** Days off of a month: public holidays of the reader's calendar, Dec 24, Dec 31, the day after Thanksgiving. */
function daysOff(ym: string, L: AppLocale): { free: Set<string>; shut: Set<string> } {
  const [y, m] = ym.split('-').map(Number)
  const free = new Set(holidaysInMonth(y, m, L).map((h) => h.iso))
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

type Table = Readonly<Partial<Record<ActTopic, Readonly<Record<ActPart, readonly ActRow[]>>>>>
const LEAVE: Table = LEAVE_LINES
/**
 * How often one part of life comes up in a month. Work and the family to leave alone twice only: nobody
 * wants to be warned about the office every third day. Small things may come as often as they are needed.
 */
const often = (side: Side, t: ActTopic): number =>
  t === 'small' ? 99 : side === 'do' ? 4 : t === 'work' || t === 'home' ? 2 : 3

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
const TOPICS: readonly ActTopic[] = [
  'work',
  'people',
  'home',
  'making',
  'help',
  'things',
  'duty',
  'learn',
  'friends',
  'talk',
  'small',
]

/** 0: a cloud, 1: no mark, 2: a sun or the star. */
const LEVEL: Readonly<Record<DayKind, number>> = {
  easy: 0,
  mixed: 1,
  ordinary: 1,
  good: 2,
  best: 2,
}

/** Tags of lines, and keys of their reasons, that mean "start now" or "take charge". */
const STARTS = ['start', 'begin', 'wait', 'lead'] as const

/** Would the two lines of a window argue with each other? */
const argue = (a: string, b: string): boolean =>
  !!NOT_TOGETHER[a]?.includes(b) || !!NOT_TOGETHER[b]?.includes(a)

/** iso → what to do and what to leave. A day without evidence is left out. */
export function monthActs(input: MonthActsInput): Map<string, DayActs> {
  const { locale: L, ym, natal } = input
  const c = chartFacts(natal, input.balanceStable)
  const seed = seedOf(natal.pillars)
  const monthNo = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5))
  const off = daysOff(ym, L)
  const pulls = elementPulls(input)
  /** Lines and sentences already read this month, and how often a part of life came up. */
  const used = new Set<string>()
  const times = new Map<string, number>()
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

  /** What counts on a day: the element, the animals, and the rest. */
  const read = (day: ActsDay) => {
    const facts = input.factsOf(day.iso)
    if (!facts || !day.ev) return null
    const minor = isMinorAge(ageOn(natal.birthDate, day.iso))
    const dow = dowOf(day.iso)
    const part: ActPart = dow === 0 || dow === 6 || off.free.has(day.iso) ? 'free' : 'week'
    /** No office on a day off: the birth month stands without its part of life, and gives no line. */
    const quiet = (s: SignName) => part === 'free' && (s === 'month' || s === 'school')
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
    const animals = animalsOf(day.ev, facts, c, minor, quiet)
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
      quiet,
      e,
      x,
      theme,
      stem,
      elementWay,
      element,
      animals,
      left,
      extra,
      blind,
    }
  }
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

  for (const day of order) {
    const reading = readings.get(day.iso)
    if (!reading || !day.ev) continue
    const { facts, minor, part, quiet, e, x, theme, stem, elementWay, element, animals } = reading
    const span = longestSpan(day.hours)
    const not = new Set<string>([
      ...(off.shut.has(day.iso) ? (['open'] as const) : []),
      ...(minor ? (['grown'] as const) : []),
      ...(span && span.from >= 15 * 60 ? (['early'] as const) : []),
      ...(span && span.to > span.from && span.to <= 17 * 60 ? (['late'] as const) : []),
      // A day to take it easy never says "start now", and never gives a reason to.
      ...(day.k === 'easy' ? STARTS : []),
    ])
    const fits = ([, , ...tags]: ActRow) => !tags.some((t) => not.has(t))

    const n = Number(day.iso.slice(8))
    const fresh = (ways: readonly string[]) => least(ways, (w) => w, n)
    const markSide: Side | null =
      day.k === 'good' || day.k === 'best' ? 'do' : day.k === 'easy' ? 'leave' : null

    // ── What counts: the element, the animals, and the rest ──
    const up = animals.find((r) => r.side === 'do')
    const down =
      animals.find((r) => r.side === 'leave' && r.kind !== 'makes') ??
      animals.find((r) => r.side === 'leave')

    // ── Which part of life ──
    const lists: Record<Side, Row[]> = { do: [], leave: [] }
    const silent = (r: Reason) => r.kind === 'animal' && quiet(r.fact.sign)
    for (const r of animals) if (r.kind !== 'makes' && !silent(r)) lists[r.side].push(r)
    // An element means one thing for one person: a help, or trouble. One that is neither is no trouble.
    if (theme) {
      const side = element?.side ?? 'do'
      lists[side].push({ kind: 'theme', key: 'stem', side, size: element?.size ?? 0, topic: theme })
    }
    const lead: Side = markSide ?? 'do'
    const second: Side = lead === 'do' ? 'leave' : 'do'

    /** The lines of a list in this birthday's order, the ones for good days first. */
    const linesOf = (side: Side, t: ActTopic): readonly ActRow[] => {
      const inOrder = (rows: readonly ActRow[], salt: number) => {
        const mine = shuffled(rows, seed * 31 + TOPICS.indexOf(t) * 7 + salt)
        const start = monthNo * Math.ceil(mine.length / 2)
        return mine.map((_, i) => mine[(start + i) % mine.length]).filter(fits)
      }
      if (side === 'leave') return inOrder(LEAVE[t]?.[part] ?? [], 1)
      if (day.k === 'best') return inOrder(BEST_LINES[t][part], 2)
      if (day.k !== 'good') return inOrder(DO_LINES[t][part], 3)
      const sunny = inOrder(GOOD_LINES[t][part], 4)
      return t === 'small' ? sunny : [...sunny, ...inOrder(DO_LINES[t][part], 3)]
    }
    let beside: ActRow | null = null
    const calm = (row: ActRow) => !beside || !argue(row[0], beside[0])
    /** New lines of a part of life that has not come up too often yet. */
    const open = (r: Row): boolean =>
      ((times.get(`${r.side}|${r.topic}`) ?? 0) < often(r.side, r.topic) || day.k === 'best') &&
      linesOf(r.side, r.topic).some((row) => !used.has(row[0]) && calm(row))
    const smallOf = (side: Side): Row => ({ kind: 'small', key: '', side, size: 0, topic: 'small' })
    /** A line that has not been read this month, if possible with a reason that has not been read either. */
    const line = (r: Row): ActRow => {
      const rows = linesOf(r.side, r.topic)
      const why = (row: ActRow) => `${r.side}|${r.topic}|${whyOfRow(r.topic, r.side, row)}`
      const news = rows.filter((row) => !used.has(row[0]) && calm(row))
      const row =
        news.find((o) => !(whyOfRow(r.topic, r.side, o) && used.has(why(o)))) ?? news[0] ?? rows[0]
      used.add(row[0])
      used.add(why(row))
      times.set(`${r.side}|${r.topic}`, (times.get(`${r.side}|${r.topic}`) ?? 0) + 1)
      beside = row
      return row
    }

    // ── Why the day has its mark, or what evens out on a day without one ──
    const covers = new Set<string>()
    /** The evidence rows the window names. The fold shows them first. */
    const from = new Set<string>()
    const cover = (key: string) => {
      covers.add(key)
      from.add(key)
    }
    /** Reasons that count at least "somewhat" (the bands of the evidence card). */
    const BIG = 2.5
    const elementClause = (): Clause => {
      if (stem) cover('stem')
      return elementWay as Clause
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
      if (r.kind === 'makes') return r.clause
      if (r.kind !== 'animal') return helperClause(x)
      const more = named(r).filter((m) => !brief || m.fact.y === r.fact.y)
      more.forEach((m) => cover(m.key))
      return tieClause(
        r.fact,
        more.map((m) => m.fact),
        quiet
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
      return x.said
    }

    /** The element and the animal of one side, as far as they are on it, and the bigger one of the two. */
    const sideOf = (side: Side) => {
      const animal = side === 'do' ? up : down
      const el = element?.side === side ? element : null
      return { animal, el, size: (el?.size ?? 0) + sizeOf(animal) }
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
          if (!brief) return weighs(pro, against[0], forIt, L)
          const third = !first && mine.el ? elementClause() : extra(forIt, true)
          return third
            ? butAnd(against[0], pro, third, L)
            : enough
              ? weighs(pro, against[0], forIt, L)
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
    const reason = whyMark()

    // ── The two lines ──
    /** On a marked day the row about the reason just named comes first, so why and what belong together. */
    const choose = (side: Side, not?: ActTopic): Row | null => {
      const ok = lists[side].filter((r) => r.topic !== not && open(r))
      return ok.find((r) => covers.has(r.key)) ?? ok[0] ?? null
    }
    const first = choose(lead) ?? smallOf(lead)
    const { reason: aSaid, ...a } = act(first)
    // What the day's animal does on the other side comes next, counted or not: a helper is never shown
    // without its but.
    const turned: Row[] =
      first.kind !== 'animal' && first.kind !== 'helper'
        ? []
        : [
            ...lists[second].filter((r) => r.kind === 'animal' || r.kind === 'helper'),
            ...(second === 'do' && c.helpers.has(x)
              ? [
                  {
                    kind: 'helper' as const,
                    key: '',
                    side: second,
                    size: 0,
                    topic: 'help' as const,
                  },
                ]
              : []),
            ...SIGNS.flatMap((s): Row[] => {
              const fact = tieWith(facts, c, s, second, minor)
              return fact
                ? [
                    {
                      kind: 'animal',
                      key: '',
                      side: second,
                      size: 0,
                      topic: topicOf(s, minor),
                      fact,
                    },
                  ]
                : []
            }),
          ].filter((r) => r.topic !== first.topic && !silent(r) && open(r))
    const other =
      turned[0] ?? choose(second, first.topic) ?? (second === 'do' ? smallOf('do') : null)
    const bAct = other ? act(other) : null

    function act(r: Row): DayAct & { reason: string } {
      if (r.kind !== 'theme' && r.key) from.add(r.key)
      const row = line(r)
      const key = whyOfRow(r.topic, r.side, row)
      /** Every way to say the reason: with the name of the day, or under a "Why:" that has named it. */
      const ways = (named: boolean): string[] => {
        if (r.kind === 'animal') return tieRow(r.fact, r.side, named, L)
        if (r.kind === 'helper') return helperRow(x, named, L)
        if (r.kind === 'theme' && key)
          return themeRow(r.topic, r.side, key, e, c.own as FiveElement, named, L)
        // Without a "Why:" above it, an element that speaks against the day is no reason for the line.
        const what = elementWay && element?.side === r.side ? whole(elementWay, L) : ''
        return [[dayIntro(facts!, L), what].filter(Boolean).join(' ')]
      }
      return {
        text: row[L === 'ko' ? 1 : 0],
        why: fresh(fitting(ways(false))),
        topic: r.topic,
        reason: fresh(ways(true)),
      }
    }

    const under = (r: Row, words: string) =>
      r.kind === 'small' || (r.kind !== 'theme' && covers.has(r.key)) ? null : words
    const lines: Record<Side, DayAct | null> = { do: null, leave: null }
    lines[lead] = { ...a, ...(reason ? { short: under(first, aSaid) } : {}) }
    if (bAct && other) {
      const { reason: bSaid, ...b } = bAct
      lines[second] = { ...b, ...(reason ? { short: under(other, bSaid) } : {}) }
    }

    out.set(day.iso, {
      lead,
      ...lines,
      mark: reason ? `${dayIntro(facts, L)} ${reason}` : null,
      keys: [...from],
      ...(lead === 'do'
        ? {
            title: titleOf(
              first.topic,
              day.k === 'best' ? 'best' : day.k === 'good' ? 'good' : 'none',
              minor,
              L === 'ko'
            ),
          }
        : {}),
    })
  }

  // The best day ends with the day to take when it can't be this one: still to come, good for the same part
  // of life, and with nothing against that part.
  const best = input.days.find((d) => d.k === 'best')
  const top = best && out.get(best.iso)
  if (best && top?.mark && top.do) {
    const { topic } = top.do
    const next = input.days
      .filter(
        (d) =>
          d.k === 'good' &&
          d.iso > best.iso &&
          out.get(d.iso)?.do?.topic === topic &&
          !readings.get(d.iso)?.animals.some((r) => r.side === 'leave' && r.topic === topic)
      )
      .reduce<ActsDay | null>((m, d) => (!m || d.score > m.score ? d : m), null)
    if (next)
      top.mark += ` ${bestSentence(dayInMonth(next.iso, L), best.score - next.score <= 3, L)}`
  }
  return new Map(input.days.flatMap((d) => (out.has(d.iso) ? [[d.iso, out.get(d.iso)!]] : [])))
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
