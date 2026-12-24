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
 *     means for this birthday. When the window has praised the day's animal and the same animal argues with
 *     another sign (or the other way round), the second row says so: a helper is never shown without its but.
 *  3. The two rows never share a part of life. No second true reason: one row.
 *  4. Weekends, public holidays, Dec 24, Dec 31 and the day after Thanksgiving read the "free" lines.
 *  5. The one best day has its own lines, and says what puts it before the other good days.
 *  6. The birth pillars choose where a list starts, so one birthday always reads the same.
 *  7. `mark` (the "Why:" of the day window) stands on every day with a mark: the biggest reason on the
 *     mark's side. The page says which elements suit the reader best, so a day that goes against that rule
 *     says so ("Metal suits you, but …"), also when it has no mark. The best day names two reasons. An
 *     element that is not one of the helping ones is a reason only by what it stands for ("a day for keeping
 *     promises") or by a pair it makes with the birth chart, never by "it suits you".
 *  8. Nothing is said twice in one window: a row whose reason stands in `mark` has no because of its own
 *     (`short: null`). Inside a month a sentence comes back only when every other way to say it is used up.
 *  9. Birth time unknown: only what holds for the birth date. A saju day turns shortly before or after
 *     midnight, so almost every date has a last (or first) hour that belongs to the next (or last) day: the
 *     marks read the day that covers the rest of it, so do the reasons, and the page says at what time the
 *     day turns (`turn`). A pillar that is another one for two hours or more gives no sign, a birth element
 *     or helper animals that can change then give no sentence, an unsure balance gives no sentence about
 *     helping elements. A day left without a sure reason has no rows, and the page shows the older text.
 * 10. Under 19: school instead of work, and no line meant for grown-ups.
 * 11. A day without a mark is called by the part of life of its "do" row ("A day for friends").
 * 12. A line with a time of day ("before lunch", "at dinner") never fights the best hours of that day.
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
import { ANIMAL, ELEMENT_WORD, STEM_ELEMENT, clock, pillarWords } from './dayCrossWords'
import {
  LIFT_TIES,
  PULL_TIES,
  an,
  bestSentence,
  elementAnd,
  elementBut,
  elementLifts,
  elementPulls,
  fitting,
  helperSentences,
  listEn,
  listKo,
  lower,
  makesSentences,
  ownTie,
  sameTie,
  signKey,
  signRow,
  smallSentence,
  stemPairSentence,
  stillHelps,
  themeSentences,
  themeWithDay,
  tieAfter,
  tieSentences,
  tieWithDay,
  winsSentence,
  type Balance,
  type BestBy,
  type Side,
  type Sign,
  type ThemeTopic,
  type TieFact,
} from './dayActBecause'
import {
  BEST_LINES,
  DO_LINES,
  LEAVE_LINES,
  TITLES,
  type ActNeed,
  type ActPart,
  type ActRow,
  type ActTopic,
} from './dayActWords'
import { longestSpan } from './hourSpan'
import { monthName, say as pageWords } from './plainWords'
import { holidaysInMonth, nthWeekday } from './publicHolidays'
import type {
  DayAct,
  DayActs,
  DayKind,
  MonthKey,
  PlainEvidence,
  SignRow,
  SignTie,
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
    heavy: parts.filter((e) => avoid.includes(e) && !helps.includes(e)).length,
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
/** Only for `mark`, when no everyday reason is on its side. Touches no part of life. */
interface Extra {
  key: string
  side: Side
  said: string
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
  const kinds = side === 'do' ? LIFT_TIES : PULL_TIES
  return kinds.find((k) =>
    on.some((r) => {
      const made = side === 'do' ? formedElementOf(r) : undefined
      return r.kind === k && !(made && c.burdens.has(made))
    })
  )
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

const TIE_MARK: Partial<Record<LuckRelationKind, SignTie>> = {
  지지육합: 'pair',
  반합: 'team',
  지지삼합: 'team',
  지지충: 'opposite',
  원진: 'bad',
}

/** The day's animal beside each of the reader's: the table of the fold, in the order of monthKey's signs. */
function tiesOf(facts: DayFacts, c: ChartFacts): SignTie[] {
  return SIGNS.flatMap((sign): SignTie[] => {
    const y = c.signs[sign]
    if (!y) return []
    const lift = tieKind(facts, c, sign, 'do')
    const pull = tieKind(facts, c, sign, 'leave')
    // The window may name either side of such a pair (Monkey and Snake), so the table names both.
    if (lift && pull) return ['both']
    const kind = lift ?? pull
    if (!kind) {
      const costly = facts.relations.some(
        (r) => r.natalPillar === sign && LIFT_TIES.includes(r.kind)
      )
      return [costly ? 'costly' : facts.pillar.branch === y ? 'same' : 'none']
    }
    if (kind === pull && facts.pillar.branch === y) return ['bad']
    return [TIE_MARK[kind] ?? 'awkward']
  })
}

/** The everyday reasons among the counted ones, and the ones only a `mark` falls back on. Biggest first. */
function reasonsOf(
  ev: PlainEvidence,
  facts: DayFacts,
  c: ChartFacts,
  minor: boolean,
  L: AppLocale
): { rows: Reason[]; extras: Extra[] } {
  const rows: Reason[] = []
  const extras: Array<Extra & { size: number }> = []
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
    const rels = facts.relations.filter((r) => r.natalPillar === sign)
    if (m[3] === 's') {
      const pair = side === 'do' && rels.find((r) => r.kind === '천간합')
      if (pair)
        extras.push({
          key,
          side,
          size,
          said: stemPairSentence(
            STEM_ELEMENT[facts.pillar.stem],
            { sign: signKey(sign, minor) },
            STEM_ELEMENT[pair.natalChar],
            L
          ),
        })
      continue
    }
    const fact = tieWith(facts, c, sign, side, minor)
    if (fact) {
      rows.push({ kind: 'animal', key, side, size, topic: topicOf(sign, minor), fact })
      continue
    }
    // Two animals that get along can still add up to an element the chart has no room for.
    const pair = side === 'leave' ? rels.find((r) => LIFT_TIES.includes(r.kind)) : undefined
    const made = pair && formedElementOf(pair)
    if (pair && made && c.stable && c.much.includes(made))
      extras.push({
        key,
        side,
        size,
        said: makesSentences(
          {
            x: facts.pillar.branch,
            y,
            sign: signKey(sign, minor),
            tie: pair.kind,
          },
          made,
          L
        )[0],
      })
  }
  const bySize = (a: { size: number }, b: { size: number }) => b.size - a.size
  return { rows: rows.sort(bySize), extras: extras.sort(bySize) }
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
/** 'It’s a Rooster day.' · 'It’s an Earth day.' */
const animalIntro = (branch: string, L: AppLocale) =>
  L === 'ko' ? `${ANIMAL[branch].ko}의 날이에요.` : `It’s ${an(ANIMAL[branch].en)} day.`
const elementIntro = (e: FiveElement, L: AppLocale) =>
  L === 'ko' ? `${ELEMENT_WORD[e].ko}의 날이에요.` : `It’s ${an(ELEMENT_WORD[e].en)} day.`
/** '`It’s an Earth Rooster day.`' / '`흙 닭의 날이에요.`' */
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

/** iso → what to do and what to leave. A day without evidence or without any sure reason is left out. */
export function monthActs(input: MonthActsInput): Map<string, DayActs> {
  const { locale: L, ym, natal } = input
  const c = chartFacts(natal, input.balanceStable)
  const seed = seedOf(natal.pillars)
  const monthNo = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5))
  const off = daysOff(ym, L)
  /** 'do|work|week' → rows already taken this month. */
  const used = new Map<string, Set<number>>()
  const said = new Set<string>()
  const turns = new Map<string, number>()
  /** The next way to say a thing that has not been read this month. */
  const fresh = (key: string, ways: readonly string[]): string => {
    const n = turns.get(key) ?? monthNo
    turns.set(key, n + 1)
    const order = ways.map((_, i) => ways[(n + i) % ways.length])
    const s = order.find((w) => !said.has(w)) ?? order[0]
    said.add(s)
    return s
  }
  const month = monthName(Number(ym.slice(5)), L)
  const goods = input.days.filter((d) => d.k === 'good' || d.k === 'best')
  /** Good days whose element suits the reader and whose animal is good for them too, counted or not. */
  const bothOn = (animal: (f: DayFacts) => boolean): number =>
    goods.filter((d) => {
      const f = input.factsOf(d.iso)
      return !!f && c.helps.includes(STEM_ELEMENT[f.pillar.stem]) && animal(f)
    }).length
  /** What puts the best day before the others. null: nothing that can be counted. */
  const bestBy = (best: ActsDay): BestBy | null => {
    const others = input.days.filter((d) => d !== best)
    const second = others.reduce<ActsDay | null>((m, d) => (!m || d.score > m.score ? d : m), null)
    if (second && best.score - second.score <= 3)
      return { by: 'little', next: dayInMonth(second.iso, L) }
    const lifts = (d: ActsDay) => d.ev?.groups.filter((g) => g.lift > g.pull).length ?? 0
    const pulls = (d: ActsDay) => d.ev?.groups.reduce((n, g) => n + g.pull, 0) ?? 0
    const count = lifts(best)
    if (count > 2 && others.every((d) => lifts(d) < count)) return { by: 'most', count }
    return goods.length > 2 && goods.every((d) => d === best || pulls(d) > pulls(best) + 0.5)
      ? { by: 'least' }
      : null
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
    const fits = ([, , ...needs]: ActRow) => !needs.some((n) => not.has(n))

    const e = STEM_ELEMENT[facts.pillar.stem]
    const theme = THEME_OF[facts.tenGod]
    /** One of the elements the line under the birthday names. */
    const suits = c.stable && c.helps.includes(e)
    const markSide: Side | null =
      day.k === 'good' || day.k === 'best' ? 'do' : day.k === 'easy' ? 'leave' : null
    const { rows: reasons, extras } = reasonsOf(day.ev, facts, c, minor, L)
    const element = reasons.find((r) => r.kind === 'element')
    const elementWays: Record<Side, string[]> = {
      do: elementLifts(e, c, L),
      // "Earth suits you" stands on the page, so the same element is never the reason of a slow day.
      leave: suits ? [] : elementPulls(e, theme, c, L),
    }

    const candidates = (side: Side): Reason[] => [
      ...reasons.filter(
        (r) => r.side === side && (r.kind !== 'element' || (!c.own && elementWays[side].length > 0))
      ),
      ...(c.own && theme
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
    const lead: Side = markSide ?? (lists.do.length ? 'do' : 'leave')
    // Nothing sure on the mark's side (birth time unknown): no row may contradict the mark.
    if (!lists[lead].length) continue
    const second: Side = lead === 'do' ? 'leave' : 'do'

    const keyOf = (side: Side, t: ActTopic) => `${side}|${t}|${part}`
    const left = (side: Side, t: ActTopic) => {
      const rows = TABLE[side][t]?.[part] ?? []
      const seen = used.get(keyOf(side, t))
      return rows.filter((r, i) => fits(r) && !seen?.has(i)).length
    }
    // The biggest reason whose list still has a new line; else the biggest one.
    const choose = (side: Side, not?: ActTopic): Reason | null => {
      const ok = lists[side].filter((r) => r.topic !== not)
      return ok.find((r) => left(side, r.topic) > 0) ?? ok[0] ?? null
    }
    const line = (side: Side, t: ActTopic): string => {
      const L2 = L === 'ko' ? 1 : 0
      if (day.k === 'best' && side === 'do') {
        const rows = BEST_LINES[t][part].filter(fits)
        return rows[(seed + monthNo) % rows.length][L2]
      }
      const rows = TABLE[side][t]?.[part] ?? []
      const key = keyOf(side, t)
      const seen = used.get(key) ?? new Set<number>()
      used.set(key, seen)
      const start = (seed + monthNo * 3) % rows.length
      const order = rows.map((_, i) => (start + i) % rows.length).filter((i) => fits(rows[i]))
      if (order.every((i) => seen.has(i))) seen.clear()
      const i = order.find((x) => !seen.has(x)) ?? order[0]
      seen.add(i)
      return rows[i][L2]
    }

    const x = facts.pillar.branch
    const slow = day.k === 'easy'
    /** Every way to say a reason on its own. */
    const ways = (r: Reason): string[] =>
      r.kind === 'animal'
        ? tieSentences(r.fact, L)
        : r.kind === 'helper'
          ? helperSentences(x, [...c.helpers], L)
          : r.kind === 'theme'
            ? themeSentences(r.topic, r.side, e, c.own as FiveElement, slow, L)
            : elementWays[r.side]
    /** The same with the name of the day in it. */
    const waysWithDay = (r: Reason): string[] => {
      if (r.kind === 'animal') return tieWithDay(r.fact, L)
      const intro = r.kind === 'helper' ? animalIntro(x, L) : elementIntro(e, L)
      return fitting([
        ...(r.kind === 'theme' ? themeWithDay(r.topic, r.side, e, c.own as FiveElement, L) : []),
        ...ways(r).map((s) => `${intro} ${s}`),
      ])
    }
    /** Behind 'Earth suits you, but '. */
    const after = (r: Reason): string =>
      r.kind === 'animal' ? tieAfter(r.fact, L) : lower(ways(r)[0])
    const familyOf = (r: Reason) => `${r.kind}|${r.side}|${r.topic}`

    // Why the day has its mark, or why a day that should suit the reader has none.
    const covers = new Set<Reason>()
    let themeSaid = false
    /** The evidence rows the window names. The fold shows them first. */
    const from = new Set<string>()
    /** The side on which the window has already named the day's animal. */
    let animalSaid: Side | null = null
    // The element is a row of its own only when the birth element is unsure.
    const cover = (r: Reason) => {
      if (r.kind === 'animal' || r.kind === 'helper') animalSaid = r.side
      reasons
        .filter((o) => o === r || (r.kind === 'element' && o.kind === 'element'))
        .forEach((o) => {
          covers.add(o)
          from.add(o.key)
        })
    }
    const whyMark = (): string | null => {
      const side = markSide ?? (suits ? 'leave' : null)
      if (!side) return null
      const on = reasons.filter(
        (r) => r.side === side && (r.kind !== 'element' || elementWays[side].length > 0)
      )
      const lifted = on.some((r) => r.kind === 'element' && r.side === 'do')
      if (day.k === 'best' && suits && lifted) {
        const more = on.find((r) => r.kind === 'helper') ?? on.find((r) => r.kind === 'animal')
        if (more) {
          cover(more)
          cover(element as Reason)
          const both =
            more.kind === 'helper'
              ? bothOn((f) => c.helpers.has(f.pillar.branch))
              : bothOn((f) => SIGNS.some((s) => !!tieWith(f, c, s, 'do', minor)))
          return bestSentence(e, c, after(more), both === 1 && goods.length > 1 ? month : null, L)
        }
      }
      // On a slow or unmarked day of a good element, and on a good day of an element there is enough of.
      const against = side === 'leave' ? suits : !lifted && c.stable && c.much.includes(e)
      const but = against ? elementBut(e, suits, L) : null
      const say = (family: string, all: readonly string[]) =>
        but
          ? fresh(
              'but',
              but.map((b) => `${b}${lower(all[0])}`)
            )
          : fresh(family, all)
      const top = on[0]
      if (top) {
        cover(top)
        if (top.kind === 'element' && !but) {
          const family = `why|${side}|${e}`
          const more = on.find((r) => r.kind !== 'element')
          const both =
            more && turns.has(family) ? elementAnd(e, side, theme, c, after(more), L) : []
          if (more && both.length) {
            cover(more)
            return fresh(`${family}|and`, both)
          }
          return fresh(family, ways(top))
        }
        return say(`why|${familyOf(top)}`, but ? [after(top)] : ways(top))
      }
      const extra = extras.find((x) => x.side === side)
      if (extra) {
        from.add(extra.key)
        return say('why|extra', [extra.said])
      }
      // The element is no helping one, but it is what moved the day: say what it stands for.
      if (!but && c.own && theme && element?.side === side) {
        themeSaid = true
        from.add(element.key)
        return fresh(`theme|${side}|${theme}`, themeSentences(theme, side, e, c.own, false, L))
      }
      return c.sure ? say('why|small', [smallSentence(side, !!but, L)]) : null
    }
    const reason = whyMark()
    const by =
      day.k === 'best' && !/ both\.$|이날뿐이에요\.$/.test(reason ?? '') ? bestBy(day) : null
    const why = [reason, by && winsSentence(by, month, L)].filter(Boolean).join(' ') || null

    // On a marked day the row about the reason just named comes first, so why and what belong together.
    const named = lists[lead].find((r) => covers.has(r) && r.kind !== 'element')
    const first =
      named && markSide && (day.k === 'best' || left(lead, named.topic) > 0)
        ? named
        : (choose(lead) as Reason)
    // The day's animal has been praised or blamed: the other thing it does comes next, counted or not.
    const animal =
      first.kind === 'animal' || first.kind === 'helper' ? first.side : (animalSaid as Side | null)
    const turned: Reason[] =
      animal === null || animal === second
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
            ...SIGNS.flatMap((s): Reason[] => {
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
          ].filter((r) => r.topic !== first.topic && left(second, r.topic) > 0)
    const next = turned[0] ?? choose(second, first.topic)
    const other = next && left(second, next.topic) > 0 ? next : null
    const act = (r: Reason, isLead: boolean): DayAct => {
      if (r.kind !== 'theme' && r.key) from.add(r.key)
      const text = line(r.side, r.topic)
      const covered = why !== null && (covers.has(r) || (themeSaid && r.kind === 'theme'))
      const again = (isLead ? animalSaid : animal) === (r.side === 'do' ? 'leave' : 'do')
      const all =
        again && r.kind === 'animal'
          ? sameTie(r.fact, L)
          : again && r.kind === 'helper'
            ? stillHelps(x, L)
            : ways(r)
      const alone =
        covered || (isLead && !why) ? null : fresh(`${familyOf(r)}${again ? '|again' : ''}`, all)
      return {
        text,
        why: isLead ? fresh(`day|${familyOf(r)}`, waysWithDay(r)) : (alone ?? ways(r)[0]),
        ...(why && (isLead || covered) ? { short: alone } : {}),
        topic: r.topic,
      }
    }
    const a = act(first, true)
    const b = other ? act(other, false) : null

    out.set(day.iso, {
      lead,
      do: lead === 'do' ? a : b,
      leave: lead === 'do' ? b : a,
      mark: why && `${dayIntro(facts, L)} ${why}`,
      keys: [...from],
      ties: tiesOf(facts, c),
      ...(c.own && theme
        ? {
            own: ownTie(
              theme,
              e,
              {
                side: element?.side ?? null,
                much: element?.side === 'leave' && c.stable && c.much.includes(e),
              },
              L
            ),
          }
        : {}),
      ...(!markSide && lead === 'do'
        ? { title: TITLES[first.topic][part][L === 'ko' ? 1 : 0] }
        : {}),
      name:
        L === 'ko'
          ? `${dayIntro(facts, L).replace(/이에요\.$/, '')}(${facts.pillar.stem}${facts.pillar.branch})`
          : `${pillarWords(`${facts.pillar.stem}${facts.pillar.branch}`, L).replace(/^(Yin|Yang) /, '')} day`,
    })
  }
  return out
}

// ── The month: who the reader is, what the good days have in common ──

/** The line under the birthday, the line under the month, and the four signs. Only counted facts. */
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

  let under: string | null = null
  if (c.stable) {
    const suits = input.days.filter((d) => {
      const f = input.factsOf(d.iso)
      return !!f && c.helps.includes(STEM_ELEMENT[f.pillar.stem])
    })
    const isGood = (d: ActsDay) => d.k === 'good' || d.k === 'best'
    const n = input.days.filter(isGood).length
    const on = suits.filter(isGood).length
    const list = ko ? listKo(helps, 'or') : listEn(helps, 'or')
    if (n >= 2 && on === n)
      under = ko
        ? `좋은 날 ${n}일이 모두 ${list}의 날이에요.`
        : `${n === 2 ? 'Both' : `All ${n}`} good days are ${list} days.`
    else if (n >= 3 && on * 3 >= n * 2)
      under = ko
        ? `좋은 날 ${n}일 가운데 ${on}일이 ${list}의 날이에요.`
        : `${on} of your ${n} good days are ${list} days.`
  }

  const signs: SignRow[] = []
  for (const s of SIGNS) {
    const b = c.signs[s]
    if (b) signs.push({ at: s, ...signRow(signKey(s, minor), b, L) })
  }
  const helpers = [...c.helpers].map((b) => ANIMAL[b][L])
  const turn = natal.pillarAlts.find((a) => a.pillar === 'day')
  const other = c.signs.year ? otherYearAnimal(natal, c.signs.year) : null
  return {
    who,
    under,
    signs,
    ...(own ? { own } : {}),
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
