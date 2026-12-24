/**
 * One thing to do and one to leave, each with its own true "because" (calendar words).
 *
 * The element of a day says how good it is, its animal says which part of life it touches: birth year =
 * family, birth month = work, birth day = close people, birth hour = own projects. This module only reads
 * the finished day (mark, evidence, dayFacts) and the birth pillars. It decides nothing about marks. The
 * sentences live in dayActBecause.ts, the lines in dayActWords.ts.
 *
 * Rules:
 *  1. good and best days lead with "do", take-it-easy days with "leave". A day without a mark leads with
 *     "do" when it has one: nobody wants to open the page and read only a don't.
 *  2. The reason of a row is the biggest animal or helper reason on that side, else what the day's element
 *     means for this birthday. An element line names its own reason (THEME_WHY), so the two belong together.
 *     When the lead row is about the day's animal and the same animal argues with another sign (or the other
 *     way round), the second row says so: a helper is never shown without its but.
 *  3. The two rows never share a part of life. No second true reason: one row.
 *  4. Weekends, public holidays, Dec 24, Dec 31 and the day after Thanksgiving read the "free" lines.
 *  5. The best day has its own lines, days with the sun have theirs, and the best day says how close the next
 *     one comes.
 *  6. The birth pillars choose the order of a list and the month where it starts, so one birthday always
 *     reads the same, two birthdays do not read alike, and a month does not repeat the one before.
 *  7. `mark` (the "Why:" of the day window) stands on every day with a mark. The page names the elements that
 *     suit the reader, so a day that goes against that rule says why ("Earth suits you well, but …"), and a
 *     day without a mark says what evens out. It never gives an element two meanings on one day.
 *  8. Nothing is said twice in one window: a row whose reason stands in `mark` has no because of its own
 *     (`short: null`). Inside a month a sentence comes back only when every other way to say it is used up.
 *  9. Birth time unknown: only what holds for the birth date. A saju day turns shortly before or after
 *     midnight, so almost every date has a last (or first) hour that belongs to the next (or last) day: the
 *     marks read the day that covers the rest of it, so do the reasons, and the page says at what time the
 *     day turns (`turn`). A pillar that is another one for two hours or more gives no sign, a birth element
 *     or helper animals that can change then give no sentence, an unsure balance gives no sentence about
 *     helping elements. A day left without a sure reason says that the rest depends on the birth time.
 * 10. Under 19: school instead of work, and no line meant for grown-ups.
 * 11. A day without a mark is called by the part of life of its "do" row ("A day for friends").
 * 12. A line with a time of day ("before lunch", "at dinner") never fights the best hours of that day.
 * 13. Two lines that argue never stand on one day (NOT_TOGETHER), and one pair of animals has one word in a
 *     whole chart: never "old partner" on one day and "awkward match" on another.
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
  an,
  bestSentence,
  both,
  butWhole,
  evensOut,
  fitting,
  goodClauses,
  hardClauses,
  helperClause,
  helperRow,
  listEn,
  listKo,
  makesClause,
  notEnough,
  pairSentence,
  signKey,
  signRow,
  smallSentence,
  suits,
  themeRow,
  tieClause,
  tieRow,
  unsureWays,
  weighs,
  whole,
  type Balance,
  type BestBy,
  type Clause,
  type Side,
  type Sign,
  type TieFact,
} from './dayActBecause'
import {
  BEST_LINES,
  DO_LINES,
  GOOD_LINES,
  LEAVE_LINES,
  NOT_TOGETHER,
  TITLES,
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
    total: parts.length,
    burdens: new Set(avoid),
    much: [...new Set(avoid)].filter((e) => !helps.includes(e) && parts.includes(e)),
    count: (e) => parts.filter((x) => x === e).length,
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

/** `key`: the row of the evidence it comes from (PlainEvidence.groups). */
type Reason =
  | { kind: 'element'; key: string; side: Side; size: number; topic: ActTopic }
  | { kind: 'helper'; key: string; side: Side; size: number; topic: ActTopic }
  | { kind: 'animal'; key: string; side: Side; size: number; topic: ActTopic; fact: TieFact }
  | { kind: 'theme'; key: 'stem'; side: Side; size: number; topic: ThemeTopic }
/** Only for `mark`, when no plainer reason speaks against the day: it touches no part of life. */
interface Makes {
  key: string
  size: number
  clause: Clause
}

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

/** The everyday reasons among the counted ones, and the ones only a `mark` falls back on. Biggest first. */
function reasonsOf(
  ev: PlainEvidence,
  facts: DayFacts,
  c: ChartFacts,
  minor: boolean
): { rows: Reason[]; makes: Makes | undefined } {
  const rows: Reason[] = []
  const makes: Makes[] = []
  for (const g of ev.groups) {
    const side: Side = g.lift > g.pull ? 'do' : 'leave'
    // A pair inside the day's element takes the edge off, but "too much Earth already" stays the reason.
    if (g.tag.dir === 'mix' && !(g.key === 'stem' && Math.abs(g.lift - g.pull) >= 2)) continue
    const size = Math.max(g.lift, g.pull)
    const key = g.key
    if (g.key === 'stem') {
      // Has lines of its own only when the birth element is unsure: a good day is one for getting things
      // done or for friends, "too much of it already" is one for not adding more.
      const topics =
        side === 'do' ? (['things', 'friends'] as const) : (['duty', 'things'] as const)
      for (const topic of topics) rows.push({ kind: 'element', key, side, size, topic })
      continue
    }
    if (g.key === 'marker:천을귀인') {
      if (side === 'do' && c.helpers.has(facts.pillar.branch))
        rows.push({ kind: 'helper', key, side, size, topic: 'help' })
      continue
    }
    const m = /^rel:(.)\|(year|month|day|time)\|([bs])$/.exec(g.key)
    if (!m) continue
    const sign = m[2] as Sign
    const y = c.signs[sign]
    if (!y) continue
    // Stem pairs with the other pillars touch no part of life anybody could check.
    if (m[3] === 's') continue
    const fact = tieWith(facts, c, sign, side, minor)
    if (fact) {
      rows.push({ kind: 'animal', key, side, size, topic: topicOf(sign, minor), fact })
      continue
    }
    // Two animals that get along can still add up to an element the chart has no room for.
    const pair = facts.relations.find((r) => r.natalPillar === sign && LIFT_TIES.includes(r.kind))
    const made = pair && formedElementOf(pair)
    if (side === 'leave' && pair && made && c.stable && c.much.includes(made))
      makes.push({
        key,
        size,
        clause: makesClause(
          { x: facts.pillar.branch, y, sign: signKey(sign, minor), tie: pair.kind },
          made
        ),
      })
  }
  const bySize = (a: { size: number }, b: { size: number }) => b.size - a.size
  return { rows: rows.sort(bySize), makes: makes.sort(bySize)[0] }
}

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
const TABLE: Readonly<Record<Side, Table>> = { do: DO_LINES, leave: LEAVE_LINES }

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
]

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
  /** Lines and sentences already read this month. */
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
  const month = monthName(Number(ym.slice(5)), L)

  /** How the best day compares with the next one. `alike`: is another day good for the same two reasons? */
  const bestBy = (best: ActsDay, alike: ((f: DayFacts) => boolean) | null): BestBy | null => {
    const others = input.days.filter((d) => d !== best)
    const second = others.reduce<ActsDay | null>((m, d) => (!m || d.score > m.score ? d : m), null)
    if (!second) return null
    const next = dayInMonth(second.iso, L)
    const ahead = best.score - second.score
    if (ahead <= 3) return { by: 'little', next }
    if (
      alike &&
      !others.some((d) => {
        const f = input.factsOf(d.iso)
        return !!f && alike(f)
      })
    )
      return { by: 'only' }
    if (ahead > 10) return { by: 'far' }
    const sum = (d: ActsDay, side: 'lift' | 'pull') =>
      d.ev?.groups.reduce((n, g) => n + g[side], 0) ?? 0
    if (sum(second, 'pull') > sum(best, 'pull') + 0.5) return { by: 'less', next }
    if (sum(best, 'lift') > sum(second, 'lift') + 0.5) return { by: 'more', next }
    return { by: 'next', next }
  }
  const out = new Map<string, DayActs>()

  for (const day of input.days) {
    const facts = input.factsOf(day.iso)
    if (!facts || !day.ev) continue
    const minor = isMinorAge(ageOn(natal.birthDate, day.iso))
    const dow = dowOf(day.iso)
    const part: ActPart = dow === 0 || dow === 6 || off.free.has(day.iso) ? 'free' : 'week'
    const span = longestSpan(day.hours)
    const not = new Set<ActNeed>([
      ...(off.shut.has(day.iso) ? (['open'] as const) : []),
      ...(minor ? (['grown'] as const) : []),
      ...(span && span.from >= 15 * 60 ? (['early'] as const) : []),
      ...(span && span.to > span.from && span.to <= 17 * 60 ? (['late'] as const) : []),
    ])
    const fits = ([, , ...tags]: ActRow) => !tags.some((t) => not.has(t as ActNeed))

    const e = STEM_ELEMENT[facts.pillar.stem]
    const x = facts.pillar.branch
    const theme = c.own ? THEME_OF[facts.tenGod] : undefined
    const n = Number(day.iso.slice(8))
    const fresh = (ways: readonly string[]) => least(ways, (w) => w, n)
    const freshClause = (ways: readonly Clause[]) => least(ways, (w) => w.en, n)
    const good = suits(e, c)
    const markSide: Side | null =
      day.k === 'good' || day.k === 'best' ? 'do' : day.k === 'easy' ? 'leave' : null
    const { rows: reasons, makes } = reasonsOf(day.ev, facts, c, minor)
    const element = reasons.find((r) => r.kind === 'element')
    /** Is the day's element hard on the reader: counted against the day, or one the chart does without. */
    const hardWays =
      !good && (element?.side === 'leave' || (c.stable && c.avoid.includes(e)))
        ? hardClauses(e, theme, c)
        : []

    const candidates = (side: Side): Reason[] => [
      ...reasons.filter(
        (r) =>
          r.side === side &&
          (r.kind !== 'element' || (!c.own && (side === 'do' ? good : hardWays.length > 0)))
      ),
      ...(theme
        ? [
            {
              kind: 'theme' as const,
              key: 'stem' as const,
              side,
              size: element?.side === side ? element.size : 0,
              topic: theme,
            },
          ]
        : []),
    ]
    const lists = { do: candidates('do'), leave: candidates('leave') }
    const lead: Side = markSide ?? (lists.do.length || !lists.leave.length ? 'do' : 'leave')
    // Birth time unknown and nothing sure on the mark's side: a line all the same, and the page says that
    // the reason depends on the birth time.
    const unsure = lists[lead].length === 0
    if (unsure)
      lists[lead].push({
        kind: 'element',
        key: '',
        side: lead,
        size: 0,
        topic: lead === 'do' ? 'things' : 'duty',
      })
    const second: Side = lead === 'do' ? 'leave' : 'do'

    /** The lines of a list in this birthday's order, the ones for good days first. */
    const linesOf = (side: Side, t: ActTopic): readonly ActRow[] => {
      const order = (rows: readonly ActRow[], salt: number) => {
        const mine = shuffled(rows, seed * 31 + TOPICS.indexOf(t) * 7 + salt)
        const start = monthNo * Math.ceil(mine.length / 2)
        return mine.map((_, i) => mine[(start + i) % mine.length]).filter(fits)
      }
      if (side === 'leave') return order(TABLE.leave[t]?.[part] ?? [], 1)
      if (day.k === 'best') return order(BEST_LINES[t][part], 2)
      const always = order(DO_LINES[t][part], 3)
      return day.k === 'good' ? [...order(GOOD_LINES[t][part], 4), ...always] : always
    }
    const left = (side: Side, t: ActTopic) =>
      linesOf(side, t).filter((row) => !used.has(row[0])).length
    // The biggest reason whose list still has a new line; else the biggest one.
    const choose = (side: Side, not?: ActTopic): Reason | null => {
      const ok = lists[side].filter((r) => r.topic !== not)
      return ok.find((r) => left(side, r.topic) > 0) ?? ok[0] ?? null
    }
    /** A line that has not been read this month, if possible with a reason that has not been read either. */
    let beside: ActRow | null = null
    const line = (side: Side, t: ActTopic): ActRow => {
      const all = linesOf(side, t)
      const calm = all.filter((r) => !beside || !argue(r[0], beside[0]))
      const rows = calm.length ? calm : all
      const why = (row: ActRow) => `${side}|${t}|${whyOfRow(t, side, row)}`
      const row =
        rows.find((r) => !used.has(r[0]) && !(whyOfRow(t, side, r) && used.has(why(r)))) ??
        rows.find((r) => !used.has(r[0])) ??
        rows[0]
      used.add(row[0])
      used.add(why(row))
      beside = row
      return row
    }

    // Why the day has its mark, or what evens out on a day without one.
    const covers = new Set<Reason>()
    /** The evidence rows the window names. The fold shows them first. */
    const from = new Set<string>()
    let themeSaid = false
    const cover = (r: Reason | undefined) => {
      if (!r) return
      reasons
        .filter((o) => o === r || (r.kind === 'element' && o.kind === 'element'))
        .forEach((o) => {
          covers.add(o)
          from.add(o.key)
        })
    }
    /** Reasons that count at least "somewhat" (the bands of the evidence card). */
    const BIG = 2.5
    const animals = (side: Side) =>
      reasons.filter((r) => r.side === side && (r.kind === 'animal' || r.kind === 'helper'))
    const up = animals('do')[0]
    const down = animals('leave')[0]
    /** The other signs the same animal touches on that side: named in the same breath. */
    const mates = (r: Reason) =>
      r.kind === 'animal'
        ? animals(r.side).flatMap((o) =>
            o !== r && o.kind === 'animal' && o.size >= BIG ? [o] : []
          )
        : []
    const clauseOf = (r: Reason): Clause => {
      if (r.kind !== 'animal') return helperClause(x)
      const more = mates(r)
      const text = tieClause(
        r.fact,
        more.map((m) => m.fact)
      )
      more.filter((m) => m.fact.y === r.fact.y).forEach(cover)
      return text
    }
    const sizeOf = (r: Reason) =>
      r.size +
      (r.kind === 'animal'
        ? mates(r).reduce((n, m) => n + (m.fact.y === r.fact.y ? m.size : 0), 0)
        : 0)
    const elementSize = (side: Side) => (element?.side === side ? element.size : 0)
    /** This kind of the element makes a pair with the reader's own one, and the pair was counted for the day. */
    const pairs =
      facts.relations.some((o) => o.kind === '천간합' && o.natalPillar === 'day') &&
      (day.ev?.groups.some((g) => g.key === 'stem' && g.lift > 0) ?? false)

    const whyMark = (): string | null => {
      if (unsure) return markSide ? fresh(unsureWays(L)) : null
      const plus = () => freshClause(goodClauses(e, c))
      const minus = () => freshClause(hardWays)
      if (markSide === 'do') {
        if (good) {
          cover(element?.side === 'do' ? element : undefined)
          if (up) {
            cover(up)
            return both(plus(), clauseOf(up), L)
          }
          if (down && down.size >= BIG && elementSize('do') >= sizeOf(down)) {
            cover(down)
            return weighs(plus(), clauseOf(down), true, L)
          }
          return whole(plus(), L)
        }
        if (pairs && c.own) {
          from.add('stem')
          cover(up)
          const said = pairSentence(e, c.own, c.stable && c.avoid.includes(e), L)
          return up ? `${said} ${whole(clauseOf(up), L)}` : said
        }
        if (up) {
          cover(up)
          if (hardWays.length) {
            cover(element?.side === 'leave' ? element : undefined)
            return butWhole(minus(), clauseOf(up), L)
          }
          return whole(clauseOf(up), L)
        }
      } else if (markSide === 'leave') {
        if (down) {
          cover(down)
          if (good || (up && up.size >= BIG)) {
            const kind = good ? plus() : clauseOf(up)
            const size = good ? elementSize('do') : sizeOf(up)
            if (!good) cover(up)
            return sizeOf(down) > size
              ? weighs(clauseOf(down), kind, false, L)
              : butWhole(kind, clauseOf(down), L)
          }
          if (hardWays.length) {
            cover(element?.side === 'leave' ? element : undefined)
            return both(minus(), clauseOf(down), L)
          }
          return whole(clauseOf(down), L)
        }
        if (hardWays.length) {
          cover(element?.side === 'leave' ? element : undefined)
          if (up && up.size >= BIG) {
            cover(up)
            return butWhole(clauseOf(up), minus(), L)
          }
          return whole(minus(), L)
        }
        if (makes) {
          from.add(makes.key)
          return good ? butWhole(plus(), makes.clause, L) : whole(makes.clause, L)
        }
      } else {
        const helper = animals('do').find((r) => r.kind === 'helper')
        const kind = good ? null : helper
        const hard =
          !good && element?.side === 'leave' && element.size >= BIG && hardWays.length > 0
        if (good || kind) {
          const minusOne = down ?? (hard ? element : undefined)
          cover(good && element?.side === 'do' ? element : undefined)
          cover(kind ?? undefined)
          cover(minusOne)
          const a = good ? plus() : clauseOf(kind as Reason)
          if (down) return evensOut(a, clauseOf(down), L)
          if (hard) return evensOut(a, minus(), L)
          return fresh(notEnough(a, 'do', L))
        }
        if (down && down.kind === 'animal' && down.fact.tie === '지지충' && !up) {
          cover(down)
          return fresh(notEnough(clauseOf(down), 'leave', L))
        }
        return null
      }
      // The element is no helping one, but it is what moved the day: say what it means.
      if (theme && element?.side === markSide) {
        themeSaid = true
        from.add(element.key)
        return null
      }
      return c.sure
        ? smallSentence(markSide, good && markSide === 'leave' ? plus() : null, L)
        : null
    }
    const reason = whyMark()
    const named = lists[lead].find((r) => covers.has(r) && r.kind !== 'element')
    // On a marked day the row about the reason just named comes first, so why and what belong together.
    const first =
      named && markSide && (day.k === 'best' || left(lead, named.topic) > 0)
        ? named
        : (choose(lead) as Reason)
    // What the day's animal does on the other side comes next, counted or not.
    const animal = first.kind === 'animal' || first.kind === 'helper'
    const turned: Reason[] = !animal
      ? []
      : [
          ...lists[second].filter((r) => r.kind === 'animal' || r.kind === 'helper'),
          ...(second === 'do' && c.helpers.has(x)
            ? [{ kind: 'helper' as const, key: '', side: second, size: 0, topic: 'help' as const }]
            : []),
          ...SIGNS.flatMap((s): Reason[] => {
            const fact = tieWith(facts, c, s, second, minor)
            return fact
              ? [{ kind: 'animal', key: '', side: second, size: 0, topic: topicOf(s, minor), fact }]
              : []
          }),
        ].filter((r) => r.topic !== first.topic && left(second, r.topic) > 0)
    const next = turned[0] ?? choose(second, first.topic)
    const other = next && left(second, next.topic) > 0 ? next : null

    const act = (r: Reason, isLead: boolean): DayAct & { reason: string } => {
      if (r.kind !== 'theme' && r.key) from.add(r.key)
      const row = line(r.side, r.topic)
      const key = whyOfRow(r.topic, r.side, row)
      /** Every way to say the reason: with the name of the day, or under a "Why:" that has named it. */
      const ways = (named: boolean): string[] => {
        if (r.kind === 'animal') return tieRow(r.fact, r.side, named, L)
        if (r.kind === 'helper') return helperRow(x, named, L)
        if (r.kind === 'theme' && key)
          return themeRow(r.topic, r.side, key, e, c.own as FiveElement, named, L)
        if (unsure) return [dayIntro(facts, L)]
        const what = whole(r.side === 'do' ? goodClauses(e, c)[0] : hardWays[0], L)
        return [named ? what : `${dayIntro(facts, L)} ${what}`]
      }
      return {
        text: row[L === 'ko' ? 1 : 0],
        why: fresh(fitting(ways(false))),
        topic: r.topic,
        reason: fresh(ways(true)),
      }
    }
    const { reason: aSaid, ...a } = act(first, true)
    const bAct = other ? act(other, false) : null
    // The "Why:" of a day whose element alone moved it: what the element means, in the words of its line.
    const mainWhy = themeSaid && first.kind === 'theme' ? aSaid : reason
    const alike =
      day.k === 'best' && good && up
        ? (f: DayFacts) =>
            suits(STEM_ELEMENT[f.pillar.stem], c) &&
            (up.kind === 'helper'
              ? c.helpers.has(f.pillar.branch)
              : SIGNS.some((s) => !!tieWith(f, c, s, 'do', minor)))
        : null
    const by = day.k === 'best' && mainWhy ? bestBy(day, alike) : null
    const why = mainWhy && [mainWhy, by && bestSentence(by, month, L)].filter(Boolean).join(' ')
    const under = (r: Reason, words: string) =>
      covers.has(r) || (themeSaid && r.kind === 'theme' && r === first) || unsure ? null : words
    const lines: Record<Side, DayAct | null> = { do: null, leave: null }
    lines[lead] = { ...a, ...(why ? { short: under(first, aSaid) } : {}) }
    if (bAct && other) {
      const { reason: bSaid, ...b } = bAct
      lines[second] = { ...b, ...(why ? { short: under(other, bSaid) } : {}) }
    }

    out.set(day.iso, {
      lead,
      ...lines,
      mark: why ? `${dayIntro(facts, L)} ${why}` : null,
      keys: [...from],
      ...(!markSide && lead === 'do'
        ? { title: TITLES[first.topic][part][L === 'ko' ? 1 : 0] }
        : {}),
    })
  }
  return out
}

// ── The month: who the reader is ────────────────────────────────────

/** The line under the birthday and the four signs. Only counted facts. */
export function monthKey(input: MonthActsInput, minor: boolean): MonthKey {
  const { locale: L, natal } = input
  const c = chartFacts(natal, input.balanceStable)
  const ko = L === 'ko'
  const own = c.own ? ELEMENT_WORD[c.own][L] : null
  const helps = c.helps.map((e) => ELEMENT_WORD[e][L])

  let who: MonthKey['who'] = null
  if (own) {
    const born = ko
      ? `사주에서 나는 ${own}의 날에 태어났어요.`
      : `In Korean astrology you were born on ${an(own)} day.`
    if (c.stable)
      who = {
        text: ko
          ? `${born} ${listKo(helps, 'and')}의 날이 가장 잘 맞아요.`
          : `${born} ${listEn(helps, 'and')} days suit you best.`,
      }
    else
      who = {
        text: born,
        // The part that asks for the birth time is a link on the page.
        ask: ko ? '태어난 시각을 넣으면' : 'Add your birth time',
        rest: ko ? '어떤 날이 잘 맞는지 보여요.' : 'to see which days suit you best.',
      }
  }

  const signs: SignRow[] = []
  for (const s of SIGNS) {
    const b = c.signs[s]
    if (b) signs.push(signRow(signKey(s, minor), b, L))
  }
  const helpers = [...c.helpers].map((b) => ANIMAL[b][L])
  const turn = natal.pillarAlts.find((a) => a.pillar === 'day')
  const other = c.signs.year ? otherYearAnimal(natal, c.signs.year) : null
  return {
    who,
    signs,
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
