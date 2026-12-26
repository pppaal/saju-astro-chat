/**
 * "What do you need a day for?" — the days of a month that suit one everyday thing, each with its reason.
 *
 * It reads the finished month and nothing else: the marks, the two lines of each day (dayActs) and what the
 * day window counts (monthReader). It decides nothing about marks, and it calls nobody.
 *
 * On the list stand only things the chart can tell apart:
 *   a first date            the animal of the day and the birth day (love); Venus
 *   a hard talk             with somebody close: a day on which words come easier; Mercury
 *   asking for a favor      the two helper animals; Jupiter
 *   a job interview         the animal of the day and the birth month (work), a day of duties; the house of work
 *   time with family        the animal of the day and the birth year (family); the Moon
 *   a new project           the animal of the day and the birth hour (own projects); the house of making
 *                           things, and Mars where that house has nothing to say
 *   exercise, travel        what the table of the thirteen kinds says (dayKindRules.ts), nothing else
 * "A quiet day to rest" is not one of them: the days to take it easy carry a mark of their own on the
 * calendar, and nothing in the chart picks another day for resting. Nothing about money, health or the law.
 * Under 19 a close friend takes the place of the date, and school the place of the job.
 *
 * Rules:
 *  1. The list and the month never give two answers. A day the calendar itself calls by the thing ("Best day
 *     for a date", "Good day for family") is on the list of that thing, on Christmas Eve as on any other day,
 *     and before all others when it has a mark. dayActs.ts does its part: no line to leave argues with the
 *     name of its day (ARGUES), and no day on which a hard talk is a bad idea has a line that asks for one.
 *  2. Any other date never falls on a day to take it easy, never on a day with anything against the same
 *     thing, never on a day whose own line to leave argues with it (`clash`), and never on a day whose window
 *     has nothing but bad news.
 *  3. A date needs a reason of its own. A good day without one is no answer to "a day for what?". Among days
 *     with a reason a sun or the star comes first; of those, the ones the calendar does not call by another
 *     thing on the list.
 *  4. Saju carries the reason when it has one. A planet carries it alone only when saju is silent, and stands
 *     behind it as a second reason (`more`) when it has one for the same thing. That is no proof: on one thing
 *     the two point the same way about half the time. What the day counts against the reader is never the
 *     reason (DayReading.themeSide).
 *  5. A day is named to stay away from only for a saju reason, never a good or the best day, and never a day
 *     whose own line to do is about the same thing. Letters that speak for a thing as well are no reason to
 *     stay away from it: `spare` keeps such a day out. It looks at the letters of the day alone.
 *  6. No birth time, no birth-hour animal and no birth Moon: what is not sure is no reason (monthReader).
 *  7. Every list is as short as any "today" can need: DATES to come, and one to stay away from.
 *  8. No date for a big day at school in the summer: in July the list is empty.
 *  9. The list never argues with the table of the kinds. A day on which one of the two systems makes the kind of
 *     the thing good is never the one to stay away from; a day on which Western astrology speaks against it is
 *     never on the list, unless the calendar calls the day by it. Nothing speaks against a trip, so nobody is
 *     told to stay at home.
 * 10. A thing the birth time would help with says so when its list is empty (`empty`).
 * 11. Western astrology speaks on a list with the sentence of the day window, or not at all: the angles, the
 *     hours and the missing birth time are judged once, in the table of the kinds. And no window names a thing
 *     its list turns down that day: the second line of Western astrology ("also a good day for …") then names
 *     another thing or nothing (`monthWithLists`).
 *
 * Pure: no clock, no locale switch. The page drops the days that are over (calendarView.purposeAnswer).
 */
import type { AppLocale } from '@/i18n/localeSwitch'
import type { FiveElement } from '@/lib/saju/types'
import { BRANCH_MAIN_QI } from '@/lib/saju/core/sibsin'
import { sibsinOf } from '@/lib/destiny/relationTokens'
import {
  dateAgain,
  dateTie,
  dateWest,
  helperRow,
  namedDay,
  planetClause,
  skyAgain,
  themeRow,
  whole,
  type Clause,
  type Side,
  type Sign,
} from './dayActBecause'
import { ARGUES, SPEAKS_UP, type ThemeTopic } from './dayActWords'
import {
  matchesBirthDay,
  minorInMonth,
  monthDays,
  monthReader,
  tieWith,
  type ActsDay,
  type DayReading,
  type KindSays,
  type MonthActsInput,
  type MonthKinds,
} from './dayActs'
import { ANIMAL, ELEMENT_WORD } from './dayCrossWords'
import { lineOnly } from './dayKinds'
import type { DayActs, DayKind, DayPurpose, KindId, PurposeDay, PurposeId } from './plainTypes'

/** How many dates the page shows for one thing. */
export const DATES = 3

interface Rule {
  label: readonly [en: string, ko: string]
  hint?: readonly [en: string, ko: string]
  /** What the page says when the list is empty and the birth time is not known. */
  noTime?: readonly [en: string, ko: string]
  /** The kind of a day that is the same thing. */
  kind: KindId
  /** Only some lines of that kind are the thing itself. */
  lines?: ReadonlySet<string>
  /** The birth animal that stands for it. */
  sign?: Sign
  /** One of the two helper animals. */
  helper?: true
  /** What the element of the day makes easier or harder: [topic, key of THEME_WHY, how much it counts]. */
  easier?: ReadonlyArray<readonly [topic: ThemeTopic, why: string, weight: number]>
  harder?: ReadonlyArray<readonly [topic: ThemeTopic, why: string, weight: number]>
  /** Saju speaks through the table of the kinds as well, and nothing else here. */
  table?: true
  /** The birth Mars (drive) fills in where Western astrology has nothing else. */
  drive?: true
  /** Old named days that speak against it (rows of the evidence). */
  named?: readonly string[]
  /** Another birth animal the day must not cross, and the ones it had better not. */
  never?: Sign
  rather?: readonly Sign[]
  /** Kinds whose line to leave argues with it. */
  clash: readonly KindId[]
  /** Kinds whose line to do is the same thing, or close enough to argue with "not on this day". */
  same: readonly KindId[]
  near?: readonly KindId[]
  /** An office or a school has to be open. */
  week?: true
  /** Not on Christmas, New Year's Day or Thanksgiving, unless the calendar itself calls the day by the thing. */
  open?: true
  /** Easier on a day off. */
  free?: true
  /** Days that are never named to stay away from (rule 5). None: every day may be. */
  spare?: (r: DayReading, birthDay: string) => boolean
}

/** Often somebody else sets the date of an interview, and a small favor can be asked any day: no day says no. */
const everyDay = () => true
/**
 * The animals of the two days are a close match or a good one. Some of these pairs rub as well (the Tiger and
 * the Pig), and with an element the chart has no room for the pair is no help. Not a good day is still no bad
 * one.
 */
const partners = (r: DayReading) => matchesBirthDay(r.facts)
/** One of the two letters of the day stands for saying what you think. */
const speaks = (r: DayReading, birthDay: string) =>
  [r.facts.pillar.stem, BRANCH_MAIN_QI[r.x]].some((letter) =>
    ['식신', '상관'].includes(sibsinOf(birthDay, letter))
  )

// How much a reason counts. It orders the list and is never shown.
const TIE: Readonly<Record<string, number>> = {
  지지육합: 3,
  반합: 2.6,
  지지삼합: 2.6,
  지지충: 3,
  원진: 2.6,
}
const TIE_ELSE = 2.2
/** The day counts the tie as well, so its window names it too. */
const COUNTED = 0.6
const HELPER = 3
const THEME = 2.6
/** What the table of the kinds has for exercise and for a trip. */
const STAGE = 2.6
const NAMED = 2
const PLANET = 1.4
/** A sun or the star comes before every day without one, whatever the reasons are. */
const MARK: Readonly<Record<DayKind, number>> = {
  best: 24,
  good: 20,
  mixed: 0,
  ordinary: 0,
  easy: 0,
}
/** A marked day the calendar calls by another thing of the list makes way: one Sunday is not the answer to all. */
const TAKEN = 6
/** What a day called by the thing itself counts more: the best day before every other, a good one next. */
const NAMED_FOR: Readonly<Record<DayKind, number>> = {
  best: 200,
  good: 100,
  mixed: 3,
  ordinary: 3,
  easy: 0,
}

const LOVE: Omit<Rule, 'label'> = {
  kind: 'date',
  sign: 'day',
  clash: ['date'],
  same: ['date'],
  open: true,
  spare: partners,
}
const WORK: Omit<Rule, 'label'> = {
  kind: 'work',
  sign: 'month',
  easier: [
    ['duty', 'firm', THEME],
    ['talk', 'group', THEME - 1],
  ],
  harder: [['duty', 'judged', THEME]],
  clash: ['work', 'talk', 'paper'],
  same: ['work', 'paper'],
  week: true,
  open: true,
  spare: everyDay,
}
const RULES: Readonly<Record<PurposeId, Rule>> = {
  date: { ...LOVE, label: ['A first date', '첫 데이트'] },
  friend: {
    ...LOVE,
    label: ['Time with a close friend', '친한 친구와 보내기'],
    near: ['friends', 'favor'],
  },
  talk: {
    // Not a talk with the boss about money: what speaks against such a day is how easily two people quarrel.
    // Not every "Good day for a talk" is on this list by its name: only the ones whose line asks for a hard one
    // (SPEAKS_UP).
    label: ['A hard talk with someone close', '가까운 사람과 어려운 얘기'],
    kind: 'talk',
    lines: SPEAKS_UP,
    easier: [['talk', 'mean', THEME]],
    harder: [
      ['talk', 'more', THEME],
      ['friends', 'right', THEME],
    ],
    named: ['marker:양인'], // 'tempers run hot'
    // Whoever the talk is with: a day on which it is easy to argue with somebody is no day for it.
    never: 'day',
    rather: ['year', 'month'],
    clash: ['talk', 'friends', 'date', 'family', 'work'],
    same: ['talk', 'date', 'friends'],
    near: ['work', 'favor'],
    open: true,
    spare: speaks,
  },
  ask: {
    // Not a raise or a yes at work: those are not for a single day.
    label: ['Asking a friend for a favor', '친구에게 부탁하기'],
    kind: 'favor',
    helper: true,
    named: ['marker:겁살'],
    clash: ['talk', 'work'],
    same: ['favor', 'work'],
    near: ['talk'],
    spare: everyDay,
  },
  interview: { ...WORK, label: ['A job interview', '면접'] },
  school: { ...WORK, label: ['A big day at school', '학교에서 중요한 일'] },
  family: {
    label: ['Time with family', '가족과 보내기'],
    kind: 'family',
    sign: 'year',
    clash: ['family'],
    same: ['family'],
    free: true,
  },
  start: {
    label: ['A new project', '새 프로젝트 시작하기'],
    kind: 'project',
    sign: 'time',
    easier: [['things', 'going', THEME]],
    harder: [['things', 'many', THEME]],
    drive: true,
    named: ['marker:재살', 'marker:천라지망'],
    clash: ['project', 'chores'],
    same: ['project', 'chores'],
    near: ['study'],
  },
  sport: {
    label: ['Exercise', '운동'],
    hint: ['golf · gym · hiking', '골프 · 헬스 · 등산'],
    kind: 'sport',
    table: true,
    clash: ['sport'],
    same: ['sport'],
  },
  travel: {
    label: ['Travel', '여행'],
    hint: ['a day trip · a train ride · the beach', '당일치기 · 기차 · 바다'],
    noTime: [
      'Add your birth time and we can find more.',
      '태어난 시간을 넣으면 더 찾을 수 있어요.',
    ],
    kind: 'travel',
    table: true,
    clash: ['travel'],
    same: ['travel'],
    free: true,
  },
}
const ALL = ['family', 'start', 'sport', 'travel'] as const
const LIST: readonly PurposeId[] = ['date', 'talk', 'ask', 'interview', ...ALL]
const LIST_MINOR: readonly PurposeId[] = ['friend', 'talk', 'ask', 'school', ...ALL]

interface Ctx {
  L: AppLocale
  /** Of the whole month: somebody who turns 19 in it still gets the list for under 19. */
  minor: boolean
  c: ReturnType<typeof monthReader>['c']
}
interface Reason {
  weight: number
  why: string
  again?: string
}
/** What Western astrology says for or against a thing: alone on its row, and behind a reason from saju. */
interface Spot {
  alone: string
  behind: string
  again?: string
}
const NOTHING: ReadonlySet<string> = new Set()
const SIGNS: readonly Sign[] = ['year', 'month', 'day', 'time']

/** What the day counts for (+) or against (-) one birth animal. 0: nothing. */
function netOf(sign: Sign, r: DayReading): number {
  const row = new RegExp(`^rel:.\\|${sign}\\|b$`)
  const sum = (forIt: boolean) =>
    r.left(forIt, NOTHING).reduce((n, { g, size }) => (row.test(g.key) ? n + size : n), 0)
  return sum(true) - sum(false)
}

/** Is the animal of the day no more against the birth animals than it helps? Else its window tells only that. */
const helpsMore = (r: DayReading): boolean =>
  r
    .left(true, NOTHING)
    .reduce((n, { g, size }) => (g.key === 'marker:천을귀인' ? n + size : n), 0) +
    SIGNS.reduce((n, s) => n + netOf(s, r), 0) >=
  0

/** Does the window of the day have nothing but bad news: a hard element, an animal against, none that helps? */
const onlyAgainst = (r: DayReading): boolean =>
  r.element?.side === 'leave' &&
  r.animals.some((a) => a.side === 'leave') &&
  !r.animals.some((a) => a.side === 'do')

/** What saju says about a thing on this day, on one side. null: nothing. */
function sajuOf(
  rule: Rule,
  r: DayReading,
  side: Side,
  says: KindSays | undefined,
  { L, minor, c }: Ctx
): Reason | null {
  const { facts, theme, themeSide, e, x } = r
  const out: Reason[] = []
  const animalAgain = dateAgain(ANIMAL[x][L], L)
  if (rule.table && says?.saju === side)
    out.push({ weight: STAGE, why: lineOnly(says.sajuWhy), again: animalAgain })
  if (rule.sign) {
    const f = tieWith(facts, c, rule.sign, side, minor)
    const net = netOf(rule.sign, r) * (side === 'do' ? 1 : -1)
    // Some pairs get along and rub at once: a tie the day itself counts the other way is no reason.
    if (f && net >= 0)
      out.push({
        weight: (TIE[f.tie] ?? TIE_ELSE) + (net >= 1 ? COUNTED : 0),
        why: dateTie(f, L),
        again: animalAgain,
      })
  }
  if (rule.helper && side === 'do' && c.helpers.has(x))
    out.push({ weight: HELPER, why: helperRow(x, false, L)[1], again: animalAgain })
  // An element that is hard on the reader, or that slows this day, makes nothing easier, and the other way round.
  if (theme && c.own && themeSide === side)
    for (const [topic, key, weight] of (side === 'do' ? rule.easier : rule.harder) ?? [])
      if (topic === theme)
        out.push({
          weight,
          why: themeRow(topic, side, key, e, c.own as FiveElement, false, L)[0],
          again: dateAgain(ELEMENT_WORD[e][L], L),
        })
  if (side === 'leave')
    for (const { g } of r.left(false, NOTHING)) {
      const said = rule.named?.includes(g.key) && namedDay(g.key, false)
      if (said) out.push({ weight: NAMED, why: whole(said, L) })
    }
  return out.reduce<Reason | null>((m, o) => (!m || o.weight > m.weight ? o : m), null)
}

/** 'Western astrology: the Moon …' → 'In Western astrology: the Moon …'. */
const behindSaju = (line: string, L: AppLocale): string =>
  L === 'ko' ? line.replace(/^서양 점성술: /, '서양 점성술로 보면 ') : `In ${line}`

/**
 * Western astrology for and against the thing, as the table of the kinds has it (rule 11). `drive`: the birth
 * Mars is asked last. Its angle has to count for the table too, and a day that is about the thing itself has
 * said already that Western astrology has nothing for it.
 */
function skyOf(
  rule: Rule,
  r: DayReading,
  of: ((kind: KindId) => KindSays) | undefined,
  named: boolean,
  { L, minor }: Ctx
): Record<Side, Spot | null> {
  const out: Record<Side, Spot | null> = { do: null, leave: null }
  const says = of?.(rule.kind)
  if (says && (says.sky === 'help' || says.sky === 'against'))
    out[says.sky === 'help' ? 'do' : 'leave'] = {
      alone: lineOnly(says.skyWhy),
      behind: behindSaju(says.skyWhy, L),
    }
  if (rule.drive && !named)
    for (const { body, target, polarity } of r.facts.contacts) {
      if (target !== 'Mars' || !polarity) continue
      const good = polarity > 0
      const said = planetClause(body, target, good, minor)
      if (!said || (good && of?.('sport').sky !== 'help')) continue
      out[good ? 'do' : 'leave'] ??= {
        alone: whole(said, L),
        behind: dateWest(said, L),
        again: skyAgain(body, L),
      }
    }
  return out
}

type Ranked = PurposeDay & { rank: number }
const byRank = (p: Ranked, q: Ranked) => q.rank - p.rank || p.d - q.d
/** The first `n` of the list, whatever day it is: a day with `n` better ones after it is never shown. */
const needed = (list: Ranked[], n: number): PurposeDay[] =>
  list
    .sort(byRank)
    .filter((o, i, all) => all.slice(0, i).filter((b) => b.d > o.d).length < n)
    .map(({ d, why, again, more, own }) => ({
      d,
      why,
      ...(again ? { again } : {}),
      ...(more ? { more } : {}),
      ...(own ? { own } : {}),
    }))

/** Does the calendar itself call the day by this thing ("Good day for family")? */
const calls = (rule: Rule, a: DayActs | undefined): boolean =>
  a?.side === 'do' && a.kind === rule.kind && (!rule.lines || rule.lines.has(a.do?.text ?? ''))

/**
 * The lists alone, for the tests: the page takes them from monthWithLists, settled with the days.
 *
 * Everything the page can say about the days of this month. `acts`: the two lines of each day. `kinds`: what the
 * table of the kinds says about each day (dayActs.monthDays).
 */
export const monthPurposes = (
  input: MonthActsInput,
  acts: ReadonlyMap<string, DayActs>,
  kinds: MonthKinds
): DayPurpose[] => listsOf(input, acts, kinds).map(({ list }) => list)

/** The days of a month and the lists under it, settled with each other (rule 11). */
export function monthWithLists(input: MonthActsInput): {
  acts: Map<string, DayActs>
  purposes: DayPurpose[]
} {
  const { acts, kinds, extras } = monthDays(input)
  const lists = listsOf(input, acts, kinds)
  for (const [iso, a] of acts) {
    if (!a.skyExtra) continue
    const extra = extras.get(iso)?.((kind) =>
      lists.some(({ list, fits }) => list.kind === kind && !fits.has(iso))
    )
    if (extra) a.skyExtra = extra
    else delete a.skyExtra
  }
  return { acts, purposes: lists.map(({ list }) => list) }
}

/** `fits`: every day the list would say yes to, the ones it has no room for as well. */
function listsOf(
  input: MonthActsInput,
  acts: ReadonlyMap<string, DayActs>,
  kinds: MonthKinds
): { list: DayPurpose; fits: ReadonlySet<string> }[] {
  const { locale: L } = input
  const { c, off, read } = monthReader(input)
  const minor = minorInMonth(input.natal.birthDate, input.ym)
  const ctx: Ctx = { L, minor, c }
  const days = input.days.flatMap((day) => {
    const r = read(day)
    return r ? [{ day, r, a: acts.get(day.iso), of: kinds.get(day.iso) }] : []
  })
  const ids = minor ? LIST_MINOR : LIST
  const say = (both: readonly [string, string]) => both[L === 'ko' ? 1 : 0]

  return ids.map((id) => {
    const rule = RULES[id]
    const fit: Ranked[] = []
    const fits = new Set<string>()
    const not: Ranked[] = []
    for (const { day, r, a, of } of days) {
      const own = calls(rule, a)
      const says = of?.(rule.kind)
      if (rule.week && r.part === 'free') continue
      if (rule.open && !own && off.shut.has(day.iso)) continue
      const d = Number(day.iso.slice(8))
      // A helper animal that is mostly against the reader is an answer only where the window names it.
      const doubt = rule.helper && !own && !a?.keys?.includes('marker:천을귀인') && !helpsMore(r)
      const pro = doubt ? null : sajuOf(rule, r, 'do', says, ctx)
      const con = sajuOf(rule, r, 'leave', says, ctx)
      const sky = skyOf(rule, r, of, a?.kind === rule.kind, ctx)
      const bad = !!sky.leave
      const does = !!a?.do && rule.same.some((k) => k === a.do?.kind)
      const close = !!a?.do && !!rule.near?.some((k) => k === a.do?.kind)
      const line = a?.leave
      const argues =
        !!line &&
        (rule.clash.some((k) => k === line.kind) || !!ARGUES[rule.kind]?.includes(line.text))
      // The day counts something against the birth animal of the thing, or against one it must not cross.
      const nets = [rule.sign, rule.never].map((s) => (s ? netOf(s, r) : 0))
      const crossed = nets.some((n) => n <= -1)
      const liked = nets.some((n) => n >= 1)
      const reason: Reason | null =
        pro ??
        (sky.do ? { why: sky.do.alone, again: sky.do.again, weight: 0 } : null) ??
        // The day has its name for a reason this list does not look for: then that one stands here.
        (own && a?.basis !== 'none'
          ? { why: lineOnly((a?.basis === 'sky' ? a.skyWhy : a?.sajuWhy) ?? ''), weight: 0 }
          : null)
      // The name of the day has weighed all of this already (its mark, its lines).
      const clear = own || (!con && !argues && !crossed && !bad && !onlyAgainst(r))

      if (reason && day.k !== 'easy' && clear) {
        const taken = !own && ids.some((o) => o !== id && calls(RULES[o], a))
        fits.add(day.iso)
        fit.push({
          d,
          why: reason.why,
          ...(reason.again ? { again: reason.again } : {}),
          ...(pro && sky.do ? { more: sky.do.behind } : {}),
          ...(own ? { own } : {}),
          rank:
            reason.weight +
            (own ? NAMED_FOR[day.k] : MARK[day.k] - (taken && MARK[day.k] ? TAKEN : 0)) +
            (sky.do ? PLANET : 0) +
            day.score / 100 +
            (does ? 0.6 : 0) +
            (rule.free && r.part === 'free' ? 0.5 : 0) -
            (off.shut.has(day.iso) && !own ? 2 : 0) -
            0.8 * (rule.rather ?? []).filter((s) => netOf(s, r) <= -1).length,
        })
      } else if (
        con &&
        !pro &&
        says?.saju !== 'do' &&
        says?.sky !== 'help' &&
        !does &&
        !close &&
        !liked &&
        !MARK[day.k] &&
        !rule.spare?.(r, input.natal.pillars.day[0])
      ) {
        not.push({
          d,
          why: con.why,
          rank: con.weight + (bad ? 1 : 0) + (argues ? 0.6 : 0),
        })
      }
    }
    const list = {
      id,
      kind: rule.kind,
      label: say(rule.label),
      ...(rule.hint ? { hint: say(rule.hint) } : {}),
      ...(rule.noTime && !input.natal.pillars.time ? { empty: say(rule.noTime) } : {}),
      days: needed(fit, DATES),
      not: needed(not, 1),
    }
    return { list, fits }
  })
}
