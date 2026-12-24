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
 *     means for this birthday.
 *  3. The two rows never share a part of life. No second true reason: one row.
 *  4. Weekends, public holidays, Dec 24, Dec 31 and the day after Thanksgiving read the "free" lines.
 *  5. The one best day has its own lines.
 *  6. The birth pillars choose where a list starts, so one birthday always reads the same.
 *  7. `mark` (the "Why:" of the day window) stands on every day with a mark: the biggest reason on the
 *     mark's side. The page says which elements suit the reader best, so a day that goes against that rule
 *     says so ("Metal suits you, but …"), also when it has no mark. The best day names two reasons.
 *  8. Nothing is said twice in one window: a row whose reason stands in `mark` has no because of its own
 *     (`short: null`). Inside a month a sentence comes back only when every other way to say it is used up.
 *  9. Birth time unknown: only what holds for every hour of that date. A pillar that can change gives no
 *     sign, a birth element or helper animals that can change give no sentence, an unsure balance gives
 *     no sentence about helping elements. A day left without a sure reason has no rows at all, and the
 *     page shows the older text.
 * 10. Under 19: school instead of work, and no line meant for grown-ups.
 * 11. A line with a time of day ("before lunch", "at dinner") never fights the best hours of that day.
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
import { ANIMAL, ELEMENT_WORD, STEM_ELEMENT, josa, pillarWords } from './dayCrossWords'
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
  nameSentence,
  signKey,
  signRow,
  smallSentence,
  themeSentences,
  themeWithDay,
  tieAfter,
  tieSentences,
  tieWithDay,
  type Balance,
  type Side,
  type Sign,
  type ThemeTopic,
  type TieFact,
} from './dayActBecause'
import {
  BEST_LINES,
  DO_LINES,
  LEAVE_LINES,
  type ActNeed,
  type ActPart,
  type ActRow,
  type ActTopic,
} from './dayActWords'
import { longestSpan } from './hourSpan'
import { monthName } from './plainWords'
import { holidaysInMonth, nthWeekday } from './publicHolidays'
import type { DayAct, DayActs, DayKind, MonthKey, PlainEvidence, SignRow } from './plainTypes'

/** What the picker needs of a birth (a part of PlainNatal). */
export interface ActsNatal {
  pillars: { year: string; month: string; day: string; time?: string }
  /** 'YYYY-MM-DD'. */
  birthDate: string
  yongsin: { primary: FiveElement; secondary?: FiveElement; avoid: readonly FiveElement[] }
  /** Birth time unknown: pillars that change inside the birth date. */
  pillarAlts: ReadonlyArray<{ pillar: 'year' | 'month' | 'day'; alt: string }>
  /** The animal of the zodiac year ('Rooster', counted from the Lunar New Year), null when unknown. */
  zodiacAnimal: string | null
}

export interface ActsDay {
  iso: string
  k: DayKind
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
  helpers: ReadonlySet<string>
  /** Animals (branches) of the pillars that hold for every hour of the birth date. */
  signs: Partial<Record<Sign, string>>
  zodiacYear: boolean
  /** Every pillar holds for every hour of the birth date. */
  sure: boolean
}

function chartFacts(natal: ActsNatal, balanceStable: boolean): ChartFacts {
  const p = natal.pillars
  const parts = SIGNS.flatMap((s) => {
    const x = p[s]
    return x ? [STEM_ELEMENT[x[0]], BRANCH_ELEMENT_KO[x[1]]] : []
  })
  const { primary, secondary, avoid } = natal.yongsin
  const helps = [primary, ...(secondary && secondary !== primary ? [secondary] : [])]
  const dayStems = [
    p.day[0],
    ...natal.pillarAlts.filter((a) => a.pillar === 'day').map((a) => a.alt[0]),
  ]
  const own = STEM_ELEMENT[p.day[0]]
  const signs: Partial<Record<Sign, string>> = {}
  for (const s of SIGNS) {
    const x = p[s]
    if (x && !natal.pillarAlts.some((a) => a.pillar === s)) signs[s] = x[1]
  }
  return {
    own: dayStems.every((x) => STEM_ELEMENT[x] === own) ? own : null,
    helps,
    avoid: [...new Set(avoid)].filter((e) => !helps.includes(e)),
    total: parts.length,
    heavy: parts.filter((e) => avoid.includes(e) && !helps.includes(e)).length,
    count: (e) => parts.filter((x) => x === e).length,
    helpers: new Set(
      (CHEONEUL_GWIIN_MAP[p.day[0]] ?? []).filter((b) =>
        dayStems.every((x) => CHEONEUL_GWIIN_MAP[x]?.includes(b))
      )
    ),
    signs,
    stable: balanceStable,
    zodiacYear: natal.zodiacAnimal === ANIMAL[p.year[1]]?.en,
    sure: natal.pillarAlts.length === 0,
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
  size: number
  said: string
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
  const pairs: Extra[] = []
  const names: Extra[] = []
  for (const g of ev.groups) {
    if (g.tag.dir === 'mix') continue
    const side: Side = g.lift > g.pull ? 'do' : 'leave'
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
    const named = c.sure ? nameSentence(g.key, g.text, side, L) : null
    if (named) {
      names.push({ key, side, size, said: named })
      continue
    }
    if (g.key === 'marker:천을귀인') {
      if (side === 'do' && c.helpers.has(facts.pillar.branch))
        rows.push({ kind: 'helper', key, side, size, topic: 'help' })
      continue
    }
    const m = /^rel:(.)\|(year|month|day|time)\|b$/.exec(g.key)
    if (!m) continue
    const sign = m[2] as Sign
    const y = c.signs[sign]
    if (!y) continue
    const rels = facts.relations.filter((r) => r.natalPillar === sign)
    const fact = (tie: LuckRelationKind): TieFact => ({
      x: facts.pillar.branch,
      y,
      sign: signKey(sign, minor),
      tie,
      zodiacYear: c.zodiacYear,
    })
    const tie = (side === 'do' ? LIFT_TIES : PULL_TIES).find((k) => rels.some((r) => r.kind === k))
    if (tie) {
      const topic = minor && sign === 'month' ? 'duty' : AREA_OF[sign]
      rows.push({ kind: 'animal', key, side, size, topic, fact: fact(tie) })
      continue
    }
    // Two animals that get along can still add up to an element the chart has no room for.
    const pair = side === 'leave' ? rels.find((r) => LIFT_TIES.includes(r.kind)) : undefined
    const made = pair && formedElementOf(pair)
    if (pair && made && c.stable && c.avoid.includes(made))
      pairs.push({ key, side, size, said: makesSentences(fact(pair.kind), made, L)[0] })
  }
  const bySize = (a: { size: number }, b: { size: number }) => b.size - a.size
  return { rows: rows.sort(bySize), extras: [...pairs.sort(bySize), ...names.sort(bySize)] }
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
  /** Good days that are a helping element and a helper animal at once, whether the engine counted both or not. */
  const both = input.days.filter((d) => {
    const p = input.factsOf(d.iso)?.pillar
    return (
      !!p &&
      (d.k === 'good' || d.k === 'best') &&
      c.helps.includes(STEM_ELEMENT[p.stem]) &&
      c.helpers.has(p.branch)
    )
  }).length
  const goods = input.days.filter((d) => d.k === 'good' || d.k === 'best').length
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
    /** The evidence rows the window names. The fold shows them first. */
    const from = new Set<string>()
    // The element is a row of its own only when the birth element is unsure.
    const cover = (r: Reason) =>
      reasons
        .filter((o) => o === r || (r.kind === 'element' && o.kind === 'element'))
        .forEach((o) => {
          covers.add(o)
          from.add(o.key)
        })
    const whyMark = (): string | null => {
      const side = markSide ?? (suits ? 'leave' : null)
      if (!side) return null
      const on = reasons.filter(
        (r) => r.side === side && (r.kind !== 'element' || elementWays[side].length > 0)
      )
      const lifted = on.some((r) => r.kind === 'element' && r.side === 'do')
      if (day.k === 'best' && suits && lifted) {
        const more = on.find((r) => r.kind === 'helper') ?? on.find((r) => r.kind === 'animal')
        const name = extras.find((x) => x.side === 'do')
        if (more || name) {
          if (more) cover(more)
          else if (name) from.add(name.key)
          cover(element as Reason)
          const only = more?.kind === 'helper' && both === 1 && goods > 1
          return bestSentence(
            e,
            c,
            more ? after(more) : lower((name as Extra).said),
            only ? monthName(Number(ym.slice(5)), L) : null,
            L
          )
        }
      }
      const against = side === 'leave' ? suits : c.stable && !c.helps.includes(e) && !lifted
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
          const both = more && turns.has(family) ? elementAnd(e, side, c, after(more), L) : []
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
      return c.sure ? say('why|small', [smallSentence(side, !!but, L)]) : null
    }
    const why = whyMark()

    // On a marked day the row about the reason just named comes first, so why and what belong together.
    const named = lists[lead].find((r) => covers.has(r) && r.kind !== 'element')
    const first =
      named && markSide && (day.k === 'best' || left(lead, named.topic) > 0)
        ? named
        : (choose(lead) as Reason)
    const next = choose(second, first.topic)
    const other = next && left(second, next.topic) > 0 ? next : null
    const act = (r: Reason, isLead: boolean): DayAct => {
      if (r.kind !== 'theme') from.add(r.key)
      const text = line(r.side, r.topic)
      const covered = why !== null && covers.has(r)
      const alone = covered || (isLead && !why) ? null : fresh(familyOf(r), ways(r))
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
    // The rule has exceptions, and the reader sees them in the grid: say what gets in the way.
    const rest = suits.filter((d) => !isGood(d))
    const clash = rest.filter((d) => {
      const f = input.factsOf(d.iso)
      if (!f || !d.ev) return false
      const { rows } = reasonsOf(d.ev, f, c, minor, L)
      return rows.some((r) => r.kind === 'animal' && r.side === 'leave')
    }).length
    if (under && clash > 0 && clash * 2 > rest.length)
      under += ko
        ? clash === rest.length
          ? ` 나머지 ${list}의 날에는 동물끼리 안 맞아요.`
          : ` 나머지 ${list}의 날에는 거의 동물끼리 안 맞아요.`
        : clash === rest.length
          ? ` The other ${list} days have animals that clash.`
          : ` Most other ${list} days have animals that clash.`
  }

  const signs: SignRow[] = []
  for (const s of SIGNS) {
    const b = c.signs[s]
    if (b) signs.push(signRow(signKey(s, minor), b, L))
  }
  const helpers = [...c.helpers].map((b) => ANIMAL[b][L])
  return { who, under, signs, helpers: helpers.length === 2 ? helpers : [] }
}

/** Is the reader under 19 on the first day of this month? */
export const minorInMonth = (birthDate: string, ym: string): boolean =>
  isMinorAge(ageOn(birthDate, `${ym}-01`))
