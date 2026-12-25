/**
 * '## 계산이 고른 때' — 한 사람의 좋은 때와 힘든 때를 코드가 고른 줄(순수, 시계 없음 — today 주입).
 *
 * 왜: 표의 사실만 주면 같은 사람이 같은 것을 물어도 답마다 다른 해와 달을 들었다. 고르는 일만 코드가 하고, 그때가
 * 생활에서 무슨 뜻인지는 모델이 말한다. 그래서 한 줄은 날짜 · 쉬운 말 한마디 · [근거]다. 표의 숫자와 줄은 그대로다.
 *
 * 셈 — 표에 이미 있는 사실만 세고, 10년 칸과 한 해를 똑같이 센다(all).
 *   favor: 그 시기 두 오행의 역할. 돕는 쪽(용신·희신) +1, 짐이 되는 쪽(기신·구신) −1씩.
 *   touch: 집(연주) · 하는 일(월주) · 가까운 사이(일지) · 나(일간)마다 이어지면(반합도) +1, 충 하나에 −1,
 *          충 없이 약한 부딪힘만 있으면 −0.5.
 *   all = favor + touch 넷. 2 이상이 좋은 때, −2 이하가 힘든 때, 그 사이는 보통.
 *   money = favor + 재성 수 + 식상 수 − 비겁 수 + 하는 일의 touch. 문턱은 같다.
 *   사랑의 달 = 연애 신호의 무게(LOVE_YEAR_WEIGHT). 배우자 자리의 충이 있는 달은 고르지 않는다.
 *   사랑의 해 = rankLoveYears 그대로 — 첫째와, 그보다 먼저 오는 해 가운데 점수가 높은 둘.
 *   돈의 때 = 점수가 높은 둘과, 그보다 먼저 오는 좋은 때 하나. 다가오는 한 해 전체도 같은 셈으로 한 줄 적는다.
 *   달의 날 = 사이트 달력 페이지의 표시 그대로.
 *
 * 말 — 낱말표는 pickedWords.ts.
 *   - 돕지도 짐이 되지도 않는 오행(한신)은 좋다 · 힘들다 어느 쪽 말도 쓰지 않는다. 다만 그 오행이 돈(재성)이면 돈의
 *     셈(money)이 정한다 — 그 줄의 쪽으로 읽으면 돈이 드는 때를 돈 걱정으로 뒤집는다.
 *   - 고른 때에도 걸리는 자리가 있으면 '다만' 뒤에 적는다.
 *   - 센 것이 같으면 동점이라고 적고, 가까운 때를 앞에 적는다. 문턱을 넘은 때가 없으면 '그중 나은'처럼 견주어만 적는다.
 *   - 공망인 때는 세되 늘 '시작보다 준비와 마무리'라고 적는다.
 *   - 일어날 일로 장담하지 않는다. 점수는 적지 않는다.
 *
 * 빼는 것: 만 18세 미만은 사랑과 돈. 점성만이면 하우스로 매긴 사랑의 해만. 오행의 역할이 없으면 10년 · 해 · 돈.
 * 성별을 모르면 10년 칸(도는 방향이 성별로 정해진다)을 빼고 배우자 십성을 세지 않는다. 남는 줄이 없으면 제목도
 * 없다.
 */
import { isUnder18 } from '@/lib/compatibility/minors'
import { weekdayOf } from '@/lib/destiny/fullDate'
import type { LifeCycle, LifeMap, LifeYear } from '@/lib/destiny/lifeMap'
import {
  LOVE_YEAR_MIN_DAYS_LEFT,
  LOVE_YEAR_SIGN_WORD,
  LOVE_YEAR_WEIGHT,
  loveYearScore,
  rankLoveYears,
  type LoveYearSign,
  type RankedLoveYear,
} from '@/lib/destiny/loveYears'
import { monthTimelineWindows } from '@/lib/destiny/monthTimeline'
import {
  formatElements,
  loveSignsOf,
  periodRelations,
  type ElementRole,
  type LoveSign,
  type PeriodNatal,
} from '@/lib/destiny/periodFacts'
import { sibsinOf } from '@/lib/destiny/relationTokens'
import {
  COOPERATIVE_KINDS,
  FRICTION_KINDS,
  TEN_GOD_KEY,
  palaceOf,
  type Palace,
  type TenGodKey,
} from '@/lib/destiny/yearReport/areas'
import { BRANCH_ELEMENT_KO, STEM_ELEMENT_KO } from '@/lib/saju/constants'
import {
  CHILDHOOD_WORDS,
  HOME,
  LIFE_WORDS,
  LOVE_CARE,
  LOVE_WORDS,
  MONEY_WORDS,
  OUTSIDE,
  PAST_CHANGE,
  PEOPLE,
  SCHOOL,
  SENIOR_WORDS,
  VOID_IN_LOVE,
  VOID_WORD,
  WORK,
  YOUNG_WORDS,
  explainOnce,
  resolveExamples,
  w,
  type GodGroup,
  type GodWords,
  type Pair,
  type Tone,
} from '@/lib/destiny/pickedWords'
import { BRANCH_MAIN_QI } from '@/lib/saju/core/sibsin'
import type { LuckRelation } from '@/lib/saju/currentUnse'

type Locale = 'ko' | 'en'

// ─── 셈 ───────────────────────────────────────────────────────────────────────────────

/** 관계가 닿는 자리 넷 — 시주는 태어난 시간을 아는 사람에게만 있어 세지 않는다. */
export type Place = 'home' | 'work' | 'people' | 'you'
const PLACES: readonly Place[] = ['work', 'people', 'home', 'you']

const GOD_GROUP: Readonly<Record<TenGodKey, GodGroup>> = {
  companion: 'self',
  robWealth: 'self',
  eatingGod: 'output',
  hurtingOfficer: 'output',
  indirectWealth: 'wealth',
  directWealth: 'wealth',
  sevenKillings: 'duty',
  directOfficer: 'duty',
  indirectResource: 'learn',
  directResource: 'learn',
}
const PLACE_OF: Readonly<Record<Palace, Place | null>> = {
  year: 'home',
  month: 'work',
  dayBranch: 'people',
  dayStem: 'you',
  hour: null,
}
const ROLE_POINT: Readonly<Record<ElementRole, 1 | 0 | -1>> = {
  balancing: 1,
  helper: 1,
  neither: 0,
  burdening: -1,
  rival: -1,
}
const isClash = (r: LuckRelation) => r.kind === '천간충' || r.kind === '지지충'

export interface PeriodCount {
  stem: string
  branch: string
  /** 천간과 지지 — 십성과 그 묶음, 그 오행이 이 사람에게 하는 일(+1 도움 · −1 짐 · 0). */
  gods: ReadonlyArray<{ key: TenGodKey; group: GodGroup; point: 1 | 0 | -1 }>
  favor: number
  joined: readonly Place[]
  /** 자리마다 충의 수(없는 자리는 빠진다). */
  clashes: Readonly<Partial<Record<Place, number>>>
  /** 충 없이 약한 부딪힘만 있는 자리. */
  light: readonly Place[]
  love: readonly LoveSign[]
  isVoid: boolean
  all: number
  money: number
}

export const GOOD_FROM = 2
export const HARD_FROM = -2

/** 한 시기를 센다 — 10년 칸 · 해 · 달이 모두 이 셈 하나를 쓴다. */
export function countPeriod(n: PeriodNatal, stem: string, branch: string): PeriodCount {
  const rels = periodRelations(n, stem, branch)
  const god = (char: string, el: string) => {
    const key = TEN_GOD_KEY[sibsinOf(n.dayStem, char)]
    return { key, group: GOD_GROUP[key], point: ROLE_POINT[n.roles?.[el] ?? 'neither'] }
  }
  const gods = [
    god(stem, STEM_ELEMENT_KO[stem]),
    god(BRANCH_MAIN_QI[branch] ?? '', BRANCH_ELEMENT_KO[branch]),
  ]
  const favor = gods[0].point + gods[1].point
  const at = (p: Place, test: (r: LuckRelation) => boolean) =>
    rels.filter((r) => test(r) && PLACE_OF[palaceOf(r)] === p).length
  const clashes: Partial<Record<Place, number>> = {}
  const joined: Place[] = []
  const light: Place[] = []
  const touch = { home: 0, work: 0, people: 0, you: 0 }
  for (const p of PLACES) {
    const clash = at(p, isClash)
    if (clash) clashes[p] = clash
    if (at(p, (r) => COOPERATIVE_KINDS.has(r.kind))) joined.push(p)
    if (!clash && at(p, (r) => FRICTION_KINDS.has(r.kind))) light.push(p)
    touch[p] = (joined.includes(p) ? 1 : 0) - clash - (light.includes(p) ? 0.5 : 0)
  }
  const count = (g: GodGroup) => gods.filter((x) => x.group === g).length
  return {
    stem,
    branch,
    gods,
    favor,
    joined,
    clashes,
    light,
    love: loveSignsOf(n, stem, branch, rels),
    isVoid: rels.some((r) => r.kind === '공망'),
    all: favor + touch.home + touch.work + touch.people + touch.you,
    money: favor + count('wealth') + count('output') - count('self') + touch.work,
  }
}

// ─── 고르기 ─────────────────────────────────────────────────────────────────────────────

const ADULT = 18
/** 가장 좋은 · 가장 힘든 10년으로 꼽는 칸 — 이 나이까지 시작하는 칸. 뒤의 칸도 줄은 싣는다. */
const LAST_NAMED_AGE = 80
const YEARS_AHEAD = 10
/** 이만큼은 남아야 이번 달을 고를 수 있다. */
export const MONTH_MIN_DAYS_LEFT = 14
export const LOVE_MONTH_MIN_SCORE = 3

export type CountedCycle = LifeCycle & { c: PeriodCount }
export type CountedYear = LifeYear & { c: PeriodCount }
export interface CountedMonth {
  from: string
  through: string
  /** 오늘이 든 달. */
  now: boolean
  c: PeriodCount
}

export interface Picks<T> {
  picks: T[]
  /** 마지막으로 고른 것과 점수가 같은데 싣지 못한 때(가까운 때부터). */
  alsoTied: T[]
  /** 문턱을 넘었나 — 아니면 '그중 나은 때'처럼 견주어서만 말한다. */
  clear: boolean
}

export interface PickedTimes {
  cycles: CountedCycle[]
  best: CountedCycle[]
  hardest: CountedCycle[]
  /** 위의 칸이 지난 때일 때만 — 앞으로 올 칸 가운데서. */
  bestAhead: CountedCycle[]
  hardestAhead: CountedCycle[]
  running: CountedYear | null
  coming: CountedYear | null
  yearSpan: { from: number; to: number } | null
  goodYears: Picks<CountedYear>
  hardYears: Picks<CountedYear>
  past: CountedYear | null
  love: {
    months: Picks<CountedMonth>
    goEasy: CountedMonth | null
    span: { from: number; to: number } | null
    strongest: RankedLoveYear[]
    /** 가장 뚜렷한 해보다 먼저 오는, 순위에 든 해 가운데 점수가 높은 둘(같으면 가까운 해부터). */
    sooner: Picks<RankedLoveYear>
  } | null
  money: {
    good: Picks<CountedMonth>
    /** 고른 좋은 때보다 먼저 오는 좋은 때 가운데 점수가 가장 높은 것. */
    sooner: CountedMonth | null
    hard: Picks<CountedMonth>
  } | null
}

const daysBetween = (from: string, to: string) =>
  (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000

const NONE = { picks: [], alsoTied: [], clear: false }

/** 점수 순(같으면 가까운 때부터) 앞의 n 개. n 이 1 이고 꼭 둘이 동점이면 둘 다. */
function pick<T extends { from: string }>(
  items: readonly T[],
  scoreOf: (t: T) => number,
  dir: 1 | -1,
  n: number,
  clear = true
): Picks<T> {
  const sorted = [...items].sort(
    (a, b) => dir * (scoreOf(b) - scoreOf(a)) || a.from.localeCompare(b.from)
  )
  if (!sorted.length) return NONE
  const tiedWith = (t: T) => sorted.filter((x) => scoreOf(x) === scoreOf(t))
  const take = n === 1 && tiedWith(sorted[0]).length === 2 ? 2 : n
  const picks = sorted.slice(0, take)
  const alsoTied = tiedWith(picks[picks.length - 1]).filter((x) => !picks.includes(x))
  return { picks, alsoTied, clear }
}

/** 문턱을 넘은 때에서 고르고, 하나도 없으면 가운데 것들 중 첫째를 견주어서만 말한다. */
function pickSide<T extends { from: string }>(
  items: readonly T[],
  scoreOf: (t: T) => number,
  dir: 1 | -1,
  n: number
): Picks<T> {
  const over = items.filter((x) => dir * scoreOf(x) >= GOOD_FROM)
  if (over.length) return pick(over, scoreOf, dir, n)
  const even = items.filter((x) => dir * scoreOf(x) > HARD_FROM)
  return pick(even, scoreOf, dir, 1, false)
}

const top = <T>(items: readonly T[], scoreOf: (t: T) => number, dir: 1 | -1): T[] => {
  if (!items.length) return []
  const best = Math.max(...items.map((x) => dir * scoreOf(x)))
  return items.filter((x) => dir * scoreOf(x) === best)
}

/** 앞으로 열두 달 — ## 앞으로 몇 달과 같은 창. 이번 달은 두 주 넘게 남았을 때만. */
function countMonths(n: PeriodNatal, today: string, timeZone: string): CountedMonth[] {
  return monthTimelineWindows(today, timeZone, 365)
    .filter((w) => !w.isCurrent || daysBetween(today, w.endDate) >= MONTH_MIN_DAYS_LEFT)
    .map((w) => ({
      from: w.startDate,
      through: w.endDate,
      now: w.isCurrent,
      c: countPeriod(n, w.stem, w.branch),
    }))
}

function pickLoveMonths(months: readonly CountedMonth[]): Picks<CountedMonth> {
  const score = (m: CountedMonth) => loveYearScore(m.c.love)
  const ok = months.filter((m) => !m.c.love.includes('shake') && score(m) >= LOVE_MONTH_MIN_SCORE)
  const { picks: ranked } = pick(ok, score, 1, ok.length)
  if (!ranked.length) return NONE
  // 둘째는 남은 달 가운데 가장 높은 것. 여럿이 동점이면 첫째 바로 옆 달이 아닌 것부터 — 두 달이 붙으면 한 때를
  // 두 번 말하는 셈이다. 옆 달의 점수가 더 높으면 그 달이 둘째다(더 낮은 달을 둘째라고 적지 않는다).
  const [first, ...rest] = ranked
  const next = rest.filter((m) => score(m) === score(rest[0]))
  const apart = (m: CountedMonth) => Math.abs(months.indexOf(m) - months.indexOf(first)) > 1
  const second = next.find(apart) ?? next[0]
  const picks = second ? [first, second] : [first]
  const last = score(picks[picks.length - 1])
  return {
    picks,
    alsoTied: ranked.filter((m) => score(m) === last && !picks.includes(m)),
    clear: true,
  }
}

/** 성별을 모르는 사람의 표 — 성별로 정해지는 둘, 10년 칸과 배우자 십성을 뺀다. 나머지는 그대로. */
export const withoutSexFacts = (map: LifeMap): LifeMap => ({
  ...map,
  cycles: [],
  period: map.period && { ...map.period, gender: '' },
  years: map.years.map((y) => (y.love ? { ...y, love: y.love.filter((s) => s !== 'partner') } : y)),
})

/** 표 → 고른 때. 고르기만 하고 말은 붙이지 않는다. */
export function pickTimes(map: LifeMap, today: string, timeZone: string): PickedTimes {
  const n = map.period
  const young = isUnder18(map.birthDate, { now: new Date(`${today}T12:00:00Z`) })
  // 오행의 역할이 없으면 좋고 힘든 때를 세지 않는다.
  const counted = n?.roles ? n : null

  const cycles = counted
    ? map.cycles.map((c) => ({ ...c, c: countPeriod(counted, c.stem, c.branch) }))
    : []
  const named = cycles.filter((c) => c.startAge >= ADULT && c.startAge <= LAST_NAMED_AGE)
  const ahead = named.filter((c) => c.from > today)
  const all = (x: { c: PeriodCount }) => x.c.all
  const best = top(named, all, 1)
  const hardest = top(named, all, -1)
  const isPast = (xs: readonly CountedCycle[]) =>
    xs.length > 0 && xs.every((c) => c.through < today)

  const years = n
    ? map.years.flatMap((y) =>
        y.stem && y.branch ? [{ ...y, c: countPeriod(n, y.stem, y.branch) }] : []
      )
    : []
  const next = counted ? years.filter((y) => y.from > today).slice(0, YEARS_AHEAD) : []
  const current = counted ? years.find((y) => y.from <= today && today <= y.through) : undefined
  const mostClashes = (y: CountedYear) => Math.max(0, ...Object.values(y.c.clashes))
  const past = years
    .filter((y) => y.through < today && y.age >= ADULT && mostClashes(y) >= 2)
    .sort((a, b) => mostClashes(b) - mostClashes(a) || a.c.all - b.c.all || b.year - a.year)[0]

  const months = n && !young ? countMonths(n, today, timeZone) : []
  const paid = (m: CountedMonth) => m.c.money
  const goodMoney = pickSide(months, paid, 1, 2)
  const firstGood = goodMoney.picks.map((m) => m.from).sort()[0]
  const soonerMoney = goodMoney.clear
    ? pick(
        months.filter((m) => m.from < firstGood && paid(m) >= GOOD_FROM),
        paid,
        1,
        1
      ).picks[0]
    : undefined
  // 매길 재료가 없으면(점성만 + 하우스 없음) 해도 말하지 않는다 — formatLoveYears 와 같은 조건.
  const rankable = map.sources.saju || (map.sources.astro && map.houses === 'ok')
  const ranking = young || !rankable ? null : rankLoveYears(map.years, today)
  const strongest = ranking?.ranks[0] ?? []
  const early = (ranking?.ranks ?? [])
    .flat()
    .filter((r) => r.year.year < strongest[0].year.year)
    .sort((a, b) => b.score - a.score || a.year.year - b.year.year)
  const sooner: Picks<RankedLoveYear> = {
    picks: early.slice(0, 2),
    alsoTied: early.slice(2).filter((r) => r.score === early[1].score),
    clear: true,
  }

  return {
    cycles,
    best,
    hardest,
    bestAhead: isPast(best) ? top(ahead, all, 1) : [],
    hardestAhead: isPast(hardest) ? top(ahead, all, -1) : [],
    running:
      current && daysBetween(today, current.through) > LOVE_YEAR_MIN_DAYS_LEFT ? current : null,
    coming: next[0] ?? null,
    yearSpan: next.length ? { from: next[0].year, to: next[next.length - 1].year } : null,
    goodYears: pickSide(next, all, 1, 2),
    hardYears: pickSide(next, all, -1, 1),
    past: past ?? null,
    love: young
      ? null
      : {
          months: pickLoveMonths(months),
          goEasy: months.find((m) => m.c.love.includes('shake')) ?? null,
          span: ranking?.window ?? null,
          strongest,
          sooner,
        },
    money:
      young || !counted
        ? null
        : { good: goodMoney, sooner: soonerMoney ?? null, hard: pickSide(months, paid, -1, 1) },
  }
}

// ─── 말 ───────────────────────────────────────────────────────────────────────────────

const COUNT_WORD: Readonly<Record<Locale, readonly string[]>> = {
  ko: ['', '하나', '둘', '셋', '넷', '다섯', '여섯'],
  en: ['', 'one', 'two', 'three', 'four', 'five', 'six'],
}

export type Level = 'good' | 'hard' | 'even'
export const levelOf = (score: number): Level =>
  score >= GOOD_FROM ? 'good' : score <= HARD_FROM ? 'hard' : 'even'
const LEVEL_WORD: Readonly<Record<Level, Pair>> = {
  good: w('좋은 편', 'on the good side'),
  hard: w('힘이 드는 편, 챙길 일이 많음', 'on the harder side, more to look after'),
  even: w('한쪽으로 치우치지 않음', 'leaning neither way'),
}

/** 어느 말로 읽나 — 어른 · 만 70세부터 · 아직 18세 전 · 지나간 어린 시절. */
type Voice = 'adult' | 'senior' | 'young' | 'childhood'
const SENIOR = 70
const GOD_WORDS: Readonly<Record<Voice, GodWords>> = {
  adult: LIFE_WORDS,
  senior: SENIOR_WORDS,
  young: YOUNG_WORDS,
  childhood: CHILDHOOD_WORDS,
}
/** 일하는 자리의 이름 — 나이에 맞게. */
const WORK_AT: Readonly<Record<Voice, Pair>> = {
  adult: WORK,
  senior: OUTSIDE,
  young: SCHOOL,
  childhood: SCHOOL,
}
const MAIN_PHRASES = 3

interface Phrases {
  plus: string[]
  minus: string[]
  /** 좋다고도 힘들다고도 하지 않는 말. */
  even: string[]
}

/** 돕지도 짐이 되지도 않는 오행의 말 — 그 줄이 세는 것에 따라. */
type Neutral = (group: GodGroup) => Tone
/** 10년 칸과 해: 돈은 돈의 셈이 정하고, 나머지는 어느 쪽도 아니다. */
const lifeNeutral =
  (c: PeriodCount): Neutral =>
  (group) =>
    group === 'wealth' ? levelOf(c.money) : 'even'
/** 돈 줄: 그 묶음이 돈의 셈에 더한 쪽. */
const moneyNeutral: Neutral = (group) =>
  group === 'wealth' || group === 'output' ? 'good' : group === 'self' ? 'hard' : 'even'

/** 십성 → 말. 그 오행이 돕는 쪽이면 좋은 말, 짐이면 힘든 말, 어느 쪽도 아니면 neutral 이 정한다. */
function godPhrases(c: PeriodCount, words: GodWords, neutral: Neutral, locale: Locale): Phrases {
  const said: Phrases = { plus: [], minus: [], even: [] }
  const listOf = { good: said.plus, hard: said.minus, even: said.even }
  for (const g of c.gods) {
    const tone: Tone = g.point > 0 ? 'good' : g.point < 0 ? 'hard' : neutral(g.group)
    const text = words[g.key][tone][locale]
    if (!listOf[tone].includes(text)) listOf[tone].push(text)
  }
  return said
}

/** 닿는 자리 → 말. 충이 있는 자리는 부딪침만 적는다. 같은 말이 되는 자리는 한데 묶는다. */
function placePhrases(
  c: PeriodCount,
  places: readonly Place[],
  voice: Voice,
  locale: Locale
): Omit<Phrases, 'even'> {
  const ko = locale === 'ko'
  const named = (test: (p: Place) => boolean, examples: boolean) =>
    places
      .filter((p): p is Exclude<Place, 'you'> => p !== 'you' && test(p))
      .slice(0, 2)
      .map((p) => {
        const name = { work: WORK_AT[voice], home: HOME, people: PEOPLE }[p][locale]
        const slot = p === 'home' || (p === 'work' && voice === 'adult') ? `{${p}}` : ''
        return examples ? `${name}${slot}` : name
      })
  const list = (xs: readonly string[]) =>
    ko ? xs.join('과 ').replace(/(사이|학교)과/g, '$1와') : xs.join(' and ')
  const clash = (xs: readonly string[], big: boolean) =>
    !xs.length
      ? []
      : ko
        ? [`${list(xs)}에서 ${big ? '크게 ' : ''}부딪치거나 바뀌기 쉬움`]
        : [`${big ? 'big ' : ''}clashes or changes around ${list(xs)} are more likely`]
  const smooth = named((p) => c.joined.includes(p) && !c.clashes[p], false)
  // 영어는 자리마다 전치사가 다르다.
  const at = smooth.map((x) =>
    x === HOME.en || x === WORK.en || x === SCHOOL.en ? `at ${x}` : `in ${x}`
  )
  return {
    minus: [
      ...clash(
        named((p) => (c.clashes[p] ?? 0) > 1, true),
        true
      ),
      ...clash(
        named((p) => c.clashes[p] === 1, true),
        false
      ),
      ...(places.includes('you') && c.clashes.you ? [LOVE_CARE.unsure[locale]] : []),
    ],
    plus: !smooth.length
      ? []
      : ko
        ? [`${list(smooth)}에서 손발이 맞음`]
        : [`things run smoothly ${list(at)}`],
  }
}

/** 문장 끝에 한 문장 더 — 영어는 첫 글자를 대문자로. */
const andThen = (text: string, more: string) =>
  text && more ? `${text}. ${more[0].toUpperCase()}${more.slice(1)}` : text || more

/** 그 줄의 쪽을 먼저, 다른 쪽은 '다만' 뒤에. 공망이면 늘 그 말로 맺는다. */
function sentence(
  main: readonly string[],
  other: readonly string[],
  isVoid: boolean,
  locale: Locale,
  voidWord: Pair = VOID_WORD
): string {
  // 영어의 말에는 쉼표가 들어 있어 쌍반점으로 나눈다.
  const list = (xs: readonly string[]) => xs.join(locale === 'ko' ? ', ' : '; ')
  const but = main.length && other.length ? (locale === 'ko' ? '다만 ' : 'but ') : ''
  const text = andThen(list(main), `${but}${list(other)}`)
  return isVoid ? andThen(text, voidWord[locale]) : text
}

function countWords(
  c: PeriodCount,
  words: GodWords,
  neutral: Neutral,
  places: readonly Place[],
  side: 1 | -1,
  voice: Voice,
  locale: Locale
): string {
  const gods = godPhrases(c, words, neutral, locale)
  const spots = placePhrases(c, places, voice, locale)
  const [mine, others]: ('plus' | 'minus')[] = side > 0 ? ['plus', 'minus'] : ['minus', 'plus']
  const main = [...gods[mine], ...spots[mine], ...gods.even].slice(0, MAIN_PHRASES)
  // 다른 쪽은 하나만. 그 줄의 말이 하나뿐이면 둘까지 — 한쪽만 말한 줄이 되지 않게.
  const other = [...spots[others], ...gods[others]].slice(0, main.length > 1 ? 1 : 2)
  return sentence(main, other, c.isVoid, locale)
}

const sideOf = (score: number): 1 | -1 => (score < 0 ? -1 : 1)

/** 어린 시절은 배경이라 그 무렵의 말 하나만. 나머지 나이는 그 시기의 쪽과 다른 쪽까지. */
function periodWords(c: PeriodCount, voice: Voice, locale: Locale): string {
  const side = sideOf(c.all || c.favor)
  if (voice !== 'childhood')
    return countWords(c, GOD_WORDS[voice], lifeNeutral(c), PLACES, side, voice, locale)
  const said = godPhrases(c, GOD_WORDS.childhood, lifeNeutral(c), locale)
  const all = side > 0 ? [said.plus, said.even, said.minus] : [said.minus, said.even, said.plus]
  return sentence(all.flat().slice(0, 1), [], c.isVoid, locale)
}

/** 한 해 한눈에의 한 달 — 그 달의 말 하나와 다른 쪽 하나. */
export function monthWords(c: PeriodCount, voice: 'adult' | 'young', locale: Locale): string {
  const gods = godPhrases(c, GOD_WORDS[voice], lifeNeutral(c), locale)
  const spots = placePhrases(c, PLACES, voice, locale)
  const good = sideOf(c.all || c.favor) > 0
  const plus = [...gods.plus, ...spots.plus]
  const minus = [...spots.minus, ...gods.minus]
  const [mine, others] = good ? [plus, minus] : [minus, plus]
  const main = [...mine, ...gods.even].slice(0, 1)
  return sentence(main, others.slice(0, main.length ? 1 : 2), c.isVoid, locale)
}

/** 고른 사랑의 때에도 걸리는 것 — 배우자 자리 · 집 · 나. 둘까지. */
const loveCare = (c: PeriodCount | null, locale: Locale): string[] =>
  !c
    ? []
    : [
        ...(c.light.includes('people') ? [LOVE_CARE.touchy] : []),
        ...(c.clashes.home ? [LOVE_CARE.home] : []),
        ...(c.clashes.you ? [LOVE_CARE.unsure] : []),
      ]
        .slice(0, 2)
        .map((x) => x[locale])

const loveWords = (
  signs: readonly LoveYearSign[],
  care: readonly string[],
  isVoid: boolean,
  locale: Locale
) => {
  const say = (shake: boolean) =>
    signs.filter((s) => (s === 'shake') === shake).map((s) => LOVE_WORDS[s][locale])
  return sentence(say(false), [...say(true), ...care], isVoid, locale, VOID_IN_LOVE)
}

// ─── 줄 ───────────────────────────────────────────────────────────────────────────────

type Side = 'good' | 'hard'
/** 고른 때의 이름 — over 문턱을 넘음, even 넘은 때가 없어 서로 견준 것. */
type SideWords = Readonly<Record<Side, { over: Pair; even: Pair }>>
const TEN_YEARS: SideWords = {
  good: {
    over: w('잘 풀리기 쉬운 10년', 'ten years when more goes their way'),
    even: w('조금 더 수월한 10년', 'a little easier than the others'),
  },
  hard: {
    over: w('조심해서 갈 10년', 'ten years to take with care'),
    even: w('조금 더 챙길 10년', 'a little more care needed than in the others'),
  },
}
/** 가장 좋은 칸이 이미 지났을 때 — '좋은 때는 다 지났다'로 들리지 않게 지나온 것끼리만 견준다. */
const TEN_YEARS_PAST_BEST: SideWords['good'] = {
  over: w('지나온 10년 가운데 잘 풀리기 쉬웠던 때', 'easier than the others already past'),
  even: w('지나온 10년 가운데 조금 더 수월했던 때', 'a little easier than the others already past'),
}
const TEN_YEARS_AHEAD: SideWords = {
  good: {
    over: w(
      '앞으로 남은 것 가운데 잘 풀리기 쉬운 10년',
      'of those still ahead, the one when more goes their way'
    ),
    even: w(
      '앞으로 남은 것 가운데 조금 더 수월한 10년',
      'of those still ahead, a little easier than the others'
    ),
  },
  hard: {
    over: w(
      '앞으로 남은 것 가운데 조심해서 갈 10년',
      'of those still ahead, the one to take with care'
    ),
    even: w(
      '앞으로 남은 것 가운데 조금 더 챙길 10년',
      'of those still ahead, a little more care needed than in the others'
    ),
  },
}
/** 해와 달에는 홀로 으뜸인 때의 이름(top)도 있다. */
type RankWords = SideWords[Side] & { top: Pair }
const YEARS: Readonly<Record<Side, RankWords>> = {
  good: {
    top: w('가장 좋은 해', 'the best year'),
    over: w('좋은 해', 'a good year'),
    even: w('조금 더 수월한 해', 'a little easier than the others'),
  },
  hard: {
    top: w('조심해서 갈 해', 'a year to take with care'),
    over: w('조심해서 갈 해', 'a year to take with care'),
    even: w('조금 더 챙길 해', 'a little more care needed than in the others'),
  },
}
const TIMES: Readonly<Record<Side, RankWords>> = {
  good: {
    top: w('가장 좋은 때', 'best time'),
    over: w('좋은 때', 'good time'),
    even: w(
      '한쪽으로 치우치지 않지만 조금 더 수월한 때',
      'leaning neither way, a little easier than the others:'
    ),
  },
  hard: {
    top: w('조심할 때', 'time to take with care'),
    over: w('조심할 때', 'time to take with care'),
    even: w(
      '한쪽으로 치우치지 않지만 조금 더 챙길 때',
      'leaning neither way, a little more care needed than in the others:'
    ),
  },
}

interface Row {
  locale: Locale
  today: string
  period: PeriodNatal | undefined
}

const bracket = (parts: readonly string[], [open, close]: '()' | '[]' | string) => {
  const kept = parts.filter(Boolean)
  return kept.length ? ` ${open}${kept.join(', ')}${close}` : ''
}
const paren = (...parts: string[]) => bracket(parts, '()')
const evidence = (...parts: string[]) => bracket(parts, '[]')
const voidMark = (isVoid: boolean, locale: Locale) =>
  isVoid ? (locale === 'ko' ? '공망' : 'void') : ''

const turns = (age: number, locale: Locale) =>
  locale === 'ko' ? `그해 생일에 만 ${age}세가 됨` : `turns ${age}`

/**
 * 동점을 밝히는 말 — 함께 실은 것끼리면 '동점', 싣지 못한 것은 저마다 날짜로. 셋 넘게 빠졌으면 모두 몇 번인지부터
 * 적는다: 열두 달의 절반이 같은 점수면 '가장 좋은 두 때'만으로는 드문 때처럼 들린다.
 */
function tieNote<T>(
  r: Picks<T>,
  x: T,
  scoreOf: (t: T) => number,
  nameOf: (t: T, short: boolean) => string,
  locale: Locale
): string {
  const ko = locale === 'ko'
  const same = (t: T) => scoreOf(t) === scoreOf(x)
  const ofYears = /^\d{4}$/.test(nameOf(x, true))
  const out = r.alsoTied.filter(same)
  const shown = r.picks.filter(same)
  if (out.length > 2) {
    if (shown[0] !== x) return ko ? '위와 동점' : 'tied with the one above'
    const names = out.map((t) => nameOf(t, true)).join(', ')
    return ko
      ? `${ofYears ? '똑같은 해가' : '똑같은 때가'} 모두 ${shown.length + out.length}번, 나머지는 ${names}`
      : `one of ${shown.length + out.length} equal ${ofYears ? 'years' : 'times'}, the others: ${names}`
  }
  const names = out.map((t) => nameOf(t, false))
  return [
    shown.length > 1 ? (ko ? '동점' : 'tied') : '',
    !out.length
      ? ''
      : ko
        ? `${names.join(', ')}도 같은 점수`
        : `${names.join(' and ')} ${out.length > 1 ? 'score' : 'scores'} the same`,
  ]
    .filter(Boolean)
    .join(', ')
}

/** 고른 것의 이름 — 다른 것보다 점수가 높을 때만 '가장'. */
function rankName<T>(r: Picks<T>, x: T, scoreOf: (t: T) => number, words: RankWords): Pair {
  if (!r.clear) return words.even
  const alone = [...r.picks, ...r.alsoTied].filter((t) => scoreOf(t) === scoreOf(x)).length === 1
  return x === r.picks[0] && alone ? words.top : words.over
}

/** 바뀌는 날이 이만큼 가까우면 '막 시작함' · '곧 끝남'이라 적는다. 시기 줄의 정수 나이 창과 정밀 날짜는 한 해까지
 * 어긋날 수 있어, '지금'만으로는 두 줄이 다른 10년을 말하는 것처럼 읽힌다. */
const TURN_DAYS = 366

function cycleRows(p: PickedTimes, { locale, today }: Row): string[] {
  const ko = locale === 'ko'
  const tag = (
    c: CountedCycle,
    xs: readonly CountedCycle[],
    words: SideWords[Side],
    over: boolean
  ) =>
    xs.includes(c)
      ? [
          `${words[over ? 'over' : 'even'][locale]}${xs.length > 1 ? (ko ? '(동점)' : ' (tied)') : ''}`,
        ]
      : []
  const nowName = (c: CountedCycle) => {
    if (c.through < today) return ko ? '지난 때' : 'past'
    if (c.from > today)
      return daysBetween(today, c.from) > TURN_DAYS ? '' : ko ? '곧 시작함' : 'about to start'
    if (daysBetween(c.from, today) <= TURN_DAYS)
      return ko ? '지금 막 시작함' : 'now, just beginning'
    if (daysBetween(today, c.through) <= TURN_DAYS)
      return ko ? '지금, 곧 끝남' : 'now, about to end'
    return ko ? '지금' : 'now'
  }
  return p.cycles.map((c) => {
    const level = levelOf(c.c.all)
    const over = c.through < today
    const voice: Voice =
      c.startAge >= SENIOR ? 'senior' : c.startAge >= ADULT ? 'adult' : over ? 'childhood' : 'young'
    const named = [
      ...tag(
        c,
        p.best,
        p.bestAhead.length ? TEN_YEARS_PAST_BEST : TEN_YEARS.good,
        level === 'good'
      ),
      ...(level === 'good' ? [] : tag(c, p.hardest, TEN_YEARS.hard, level === 'hard')),
    ]
    const labels =
      voice === 'childhood'
        ? [ko ? '어린 시절' : 'childhood']
        : [
            nowName(c),
            level !== 'even' && named.length ? '' : LEVEL_WORD[level][locale],
            ...named,
            ...tag(c, p.bestAhead, TEN_YEARS_AHEAD.good, level === 'good'),
            // 남은 칸이 좋은 것뿐이면 그 가운데 가장 낮은 칸도 좋은 편이다 — '조금 더 챙길'이라 하지 않는다.
            ...(level === 'good'
              ? []
              : tag(c, p.hardestAhead, TEN_YEARS_AHEAD.hard, level === 'hard')),
          ]
    const when = ko
      ? `만 ${c.startAge}세부터 (${c.from}쯤)`
      : `from age ${c.startAge} (about ${c.from})`
    return `- ${when}, ${labels.filter(Boolean).join(', ')}: ${periodWords(c.c, voice, locale)}${evidence(`${c.stem}${c.branch}`, voidMark(c.c.isVoid, locale))}`
  })
}

/** ' [丙午 화(기신) x2, 공망]' — 해와 달의 근거. 10년 칸은 간지만 적는다(그 줄이 평생 지도에 있다). */
const countEvidence = (c: PeriodCount, { period, locale }: Row) =>
  evidence(
    `${c.stem}${c.branch} ${formatElements(c.stem, c.branch, period?.roles ?? null, locale)}`,
    voidMark(c.isVoid, locale)
  )

/** 지금 해 · 다가오는 해 · 좋은 해 · 힘든 해를 가까운 해부터 한 줄씩, 끝에 견주어 볼 지난 해. */
function yearRows(p: PickedTimes, row: Row): string[] {
  const { locale, today } = row
  const ko = locale === 'ko'
  const score = (y: CountedYear) => y.c.all
  const nearName = (y: CountedYear) => {
    if (y === p.running) return [ko ? '지금 해' : 'the year now running']
    if (y !== p.coming) return []
    // 새해 첫날부터 입춘까지는 아직 시작하지 않은 그해가 곧 '올해'다.
    if (y.year === Number(today.slice(0, 4)))
      return [ko ? '곧 시작하는 올해' : 'this year, about to start']
    return [ko ? '다가오는 해' : 'the coming year']
  }
  const sides = [
    { r: p.goodYears, words: YEARS.good },
    { r: p.hardYears, words: YEARS.hard },
  ]
  const shown = [p.running, p.coming, ...p.goodYears.picks, ...p.hardYears.picks]
  const rows = [...new Set(shown)]
    .filter((y): y is CountedYear => y !== null)
    .sort((a, b) => a.year - b.year)
    .map((y) => {
      const mine = sides.filter(({ r }) => r.picks.includes(y))
      const label = [
        ...nearName(y),
        ...(mine.some(({ r }) => r.clear) ? [] : [LEVEL_WORD[levelOf(y.c.all)][locale]]),
        ...mine.map(({ r, words }) => {
          const note = tieNote(r, y, score, (t) => `${t.year}`, locale)
          return `${rankName(r, y, score, words)[locale]}${paren(note)}`
        }),
      ].join(', ')
      const dates = y === p.running || y === p.coming ? `${y.from}~${y.through}` : ''
      const words = periodWords(y.c, y.age >= ADULT ? 'adult' : 'young', locale)
      return `- ${y.year}${paren(dates, turns(y.age, locale))}, ${label}: ${words}${countEvidence(y.c, row)}`
    })
  if (p.past) {
    const { c, year, age } = p.past
    const was = PLACES.filter((x): x is Exclude<Place, 'you'> => (c.clashes[x] ?? 0) > 1)
      .map((x) => PAST_CHANGE[x][locale])
      .join(ko ? ', ' : '; ')
    const ask = ko ? '정말 그랬는지 물어보면 좋음' : 'worth asking whether it was so'
    rows.push(
      `- ${year}${paren(ko ? turns(age, locale) : `turned ${age}`)}, ${ko ? '지난 해 가운데 견주어 볼 해' : 'a past year to compare'}: ${andThen(sentence([was], [], c.isVoid, locale), ask)}${countEvidence(c, row)}`
    )
  }
  return rows
}

const monthSpan = (m: CountedMonth, locale: Locale) =>
  m.now
    ? locale === 'ko'
      ? `지금부터 ${m.through}까지`
      : `now until ${m.through}`
    : `${m.from}~${m.through}`

const monthStart = (m: CountedMonth, locale: Locale) =>
  locale === 'ko' ? `${m.from}부터` : `from ${m.from}`

/** 가장 뚜렷한 해가 이만큼 멀면 그때까지 기다리라는 말이 아니라고 적는다. */
const FAR_YEARS = 3

function loveRows(p: PickedTimes, { locale, today, period }: Row): string[] {
  if (!p.love) return []
  const ko = locale === 'ko'
  const { months, goEasy, strongest, sooner } = p.love
  const score = (m: CountedMonth) => loveYearScore(m.c.love)
  const names = (signs: readonly LoveYearSign[]) =>
    signs.map((s) => LOVE_YEAR_SIGN_WORD[s][locale]).join(', ')
  const monthRow = (
    m: CountedMonth,
    name: string,
    note: string,
    signs: readonly LoveSign[],
    care: readonly string[]
  ) =>
    `- ${name} ${monthSpan(m, locale)}${paren(note)}: ${loveWords(signs, care, m.c.isVoid, locale)}${evidence(`${m.c.stem}${m.c.branch} ${names(signs)}`, voidMark(m.c.isVoid, locale))}`
  const near = months.picks.map((m) =>
    monthRow(
      m,
      score(m) === score(months.picks[0])
        ? ko
          ? '가장 좋은 때'
          : 'best time'
        : ko
          ? '둘째로 좋은 때'
          : 'second best time',
      tieNote(
        months,
        m,
        score,
        (t, short) => (short ? monthStart(t, locale) : monthSpan(t, locale)),
        locale
      ),
      m.c.love,
      loveCare(m.c, locale)
    )
  )
  if (period && !near.length)
    near.push(
      ko
        ? '- 앞으로 열두 달에는 따로 꼽을 때가 없음'
        : '- nothing stands out in the next twelve months'
    )
  // 이름에 '사랑'을 적는다 — 그냥 '조심할 때'라고 했더니, 돈으로는 좋은 달인데도 돈 답이 이 달을 피하라고 했다.
  if (goEasy)
    near.push(
      monthRow(goEasy, ko ? '사랑에서 조심할 때' : 'time to go easy in love', '', ['shake'], [])
    )

  const yearRow = (r: RankedLoveYear, name: string, note: string, reason: string) => {
    const { stem, branch, age, year } = r.year
    const c = period && stem && branch ? countPeriod(period, stem, branch) : null
    const isVoid = !!c?.isVoid
    const care = [
      ...(period?.roles && c && c.all <= HARD_FROM ? [LOVE_CARE.hardYear[locale]] : []),
      ...loveCare(c, locale),
    ].slice(0, 2)
    return `- ${name} ${year}${paren(turns(age, locale), note)}: ${andThen(reason, loveWords(r.signs, care, isVoid, locale))}${evidence(names(r.signs), voidMark(isVoid, locale))}`
  }
  const yearTie = (r: Picks<RankedLoveYear>, x: RankedLoveYear) =>
    tieNote(
      r,
      x,
      (y) => y.score,
      (y) => `${y.year.year}`,
      locale
    )
  const years = [...sooner.picks]
    .sort((a, b) => a.year.year - b.year.year)
    .map((r) =>
      yearRow(r, ko ? '먼저 오는 해' : 'a year that comes sooner', yearTie(sooner, r), '')
    )
  if (strongest.length) {
    const [first, ...others] = strongest
    const n = first.signs.filter((s) => LOVE_YEAR_WEIGHT[s] > 0).length
    const why =
      n > 1
        ? ko
          ? `사랑을 가리키는 표시 ${COUNT_WORD.ko[n]}이 한 해에 모임`
          : `${COUNT_WORD.en[n]} signs of love fall in one year`
        : ''
    const far = first.year.year - Number(today.slice(0, 4)) > FAR_YEARS
    const noWait = ko
      ? '먼 해라 그때까지 기다리라는 뜻은 아님'
      : 'it is far off, and that does not mean waiting for it'
    years.push(
      yearRow(
        first,
        // 여섯 해가 똑같으면 '가장 뚜렷한 해'가 아니라 그 가운데 가장 가까운 해다.
        others.length > 2
          ? ko
            ? '가장 가까운 좋은 해'
            : 'the nearest good year'
          : ko
            ? '가장 뚜렷한 해'
            : 'the clearest year',
        yearTie({ picks: [first], alsoTied: others, clear: true }, first),
        [why, far ? noWait : ''].filter(Boolean).join(ko ? ', ' : '; ')
      )
    )
  } else if (p.love.span) {
    years.push(ko ? '- 해로는 따로 꼽을 때가 없음' : '- no single year stands out')
  }
  return [...near, ...years]
}

const MONEY_YEAR: Readonly<Record<Level, Pair>> = {
  good: w('모으기 좋은 편', 'on the good side for putting money aside'),
  hard: w('나갈 돈이 많기 쉬운 편', 'more tends to go out than usual'),
  even: w('크게 늘지도 줄지도 않기 쉬움', 'not likely to rise or fall much'),
}

function moneyRows(p: PickedTimes, row: Row): string[] {
  if (!p.money) return []
  const { locale } = row
  const ko = locale === 'ko'
  const { good, sooner, hard } = p.money
  const score = (m: CountedMonth) => m.c.money
  // 괄호 속 보기는 처음 나올 때 한 번만.
  const seen = new Set<string>()
  const once = (text: string) =>
    text.replace(/ ?\([^)]*\)/g, (eg) => {
      if (seen.has(eg)) return ''
      seen.add(eg)
      return eg
    })
  const words = (c: PeriodCount, side: 1 | -1) =>
    once(countWords(c, MONEY_WORDS, moneyNeutral, ['work'], side, 'adult', locale))
  const monthRow = (m: CountedMonth, name: string, note: string, side: 1 | -1) =>
    `- ${name} ${monthSpan(m, locale)}${paren(note)}: ${words(m.c, side)}${countEvidence(m.c, row)}`
  const picked = (r: Picks<CountedMonth>, side: Side) =>
    r.picks.map((m) => ({
      m,
      name: rankName(r, m, score, TIMES[side])[locale],
      note: tieNote(
        r,
        m,
        score,
        (t, short) => (short ? monthStart(t, locale) : monthSpan(t, locale)),
        locale
      ),
    }))
  const goods = [
    ...(sooner
      ? [{ m: sooner, name: ko ? '먼저 오는 좋은 때' : 'a good time that comes sooner', note: '' }]
      : []),
    ...picked(good, 'good'),
  ].sort((a, b) => a.m.from.localeCompare(b.m.from))
  // '올해 돈은?'에 달만 답하지 않게 — 해 하나의 셈도 한 줄. 지금 해가 거의 끝났으면 다가오는 해다.
  const year = p.running ?? p.coming
  return [
    ...(year
      ? [
          `- ${ko ? `${year.year}년 한 해 전체` : `${year.year} as a whole`}${paren(`${year.from}~${year.through}`)}, ${MONEY_YEAR[levelOf(year.c.money)][locale]}: ${words(year.c, sideOf(year.c.money))}${countEvidence(year.c, row)}`,
        ]
      : []),
    ...goods.map((x) => monthRow(x.m, x.name, x.note, 1)),
    ...picked(hard, 'hard')
      .sort((a, b) => a.m.from.localeCompare(b.m.from))
      .map((x) => monthRow(x.m, x.name, x.note, -1)),
  ]
}

/** 표 → '## 계산이 고른 때'. 남는 줄이 없으면 ''. */
export function formatPickedTimes(
  map: LifeMap,
  today: string,
  timeZone: string,
  locale: Locale
): string {
  const p = pickTimes(map, today, timeZone)
  const row: Row = { locale, today, period: map.period }
  const L = (ko: string, en: string) => (locale === 'ko' ? ko : en)
  const block = (title: string, rows: readonly string[]) =>
    rows.length ? [`${title}\n${rows.join('\n')}`] : []

  const seen = p.yearSpan ? `${p.yearSpan.from}~${p.yearSpan.to}` : ''
  // 두 체계를 함께 볼 때 — 무엇이 어느 쪽에서 왔는지. 점성술은 목성 · 토성의 하우스로 사랑의 해에만 든다.
  const from = !map.sources.astro
    ? ''
    : map.houses === 'ok' && p.love
      ? L(
          ' 사랑의 해만 사주와 점성술을 함께 세고, 나머지는 사주로만 셈.',
          ' Only the love years count saju and astrology together; the rest is saju alone.'
        )
      : L(' 모두 사주로만 셈.', ' All of it is counted from saju alone.')
  const hour = map.period?.includeHour
    ? L(' 태어난 시간(계획)은 세지 않음.', ' The birth hour (plans) is not counted.')
    : ''
  const counted = map.period ? `${from}${hour}` : ''
  const loveSpan = p.love?.span?.to
  const loveSeen = [
    ...(map.period ? [L('앞으로 열두 달', 'the next twelve months')] : []),
    ...(loveSpan ? [L(`${loveSpan}년까지의 해`, `the years up to ${loveSpan}`)] : []),
  ].join(L('과 ', ' and '))
  const blocks = [
    ...block(
      L(
        '10년씩 (시작하는 나이와 날짜. 어린 시절은 배경일 뿐이고 본인 기억이 먼저임. 잘 풀리기 쉬운 10년과 조심해서 갈 10년은 만 18~80세에 시작하는 칸에서 고름. 목록의 끝은 표의 끝일 뿐임):',
        'Ten years at a time (starting age and date; childhood is background only and their own memory comes first; the good ones and the ones to take with care are picked among those starting at age 18 to 80; the list ends where the table ends):'
      ),
      cycleRows(p, row)
    ),
    ...block(
      seen
        ? L(
            `한 해씩 (2월 초에 시작하는 해로 셈. ${seen}년을 봄):`,
            `Year by year (a year here starts in early February; looked at: ${seen}):`
          )
        : L(
            '한 해씩 (2월 초에 시작하는 해로 셈):',
            'Year by year (a year here starts in early February):'
          ),
      yearRows(p, row)
    ),
    ...block(
      L(
        `사랑 (혼자면 사람을 만나는 때, 짝이 있으면 둘의 앞날을 이야기할 때로 읽음. 상대가 남자인지 여자인지는 모름. ${loveSeen}를 봄):`,
        `Love (single: a time to meet someone; with a partner: a time to talk about their future. Whether the other person is a man or a woman is not known, so say "they". Looked at: ${loveSeen}):`
      ),
      loveRows(p, row)
    ),
    ...block(
      L(
        '일과 돈 (직장에 다니면 맡은 일과 월급, 내 일을 하면 계약과 받을 돈으로 읽음. 앞으로 열두 달을 봄):',
        'Work and money (with a job: tasks and salary; with their own business: contracts and bills. Looked at: the next twelve months):'
      ),
      moneyRows(p, row)
    ),
  ]
  if (!blocks.length) return ''
  const head = L(
    `## 계산이 고른 때 (코드가 위 표의 사실을 늘 같은 방법으로 세어 고름. 그러기 쉬운 때이지 정해진 일이 아님. 여기 없는 때도 막힌 때가 아니고, 고르는 건 본인.${counted} [ ]는 근거)`,
    `## PICKED BY THE CALCULATION (code counts the facts above in the same way every time. These are likelier times, not fixed events; times not listed are not forbidden, and the choice is theirs.${counted} [ ] = the evidence)`
  )
  return explainOnce(
    resolveExamples([head, ...blocks].join('\n'), locale),
    VOID_WORD[locale],
    VOID_IN_LOVE[locale]
  )
}

// ─── 한 달의 날 ─────────────────────────────────────────────────────────────────────────

/** 달력 페이지의 하루 — PlainDay 에서 이 줄이 읽는 것만. */
export interface MarkedDay {
  iso: string
  k: string
  score: number
  /** 그날의 한마디 — 왜 그날인지. 옛 행에는 없다. */
  lineParts?: { rest: string }
  /** g 가 없는 것은 할 일이 아니라 마음가짐('열이 오르면 잠깐 자리 비우기')이다. */
  good: ReadonlyArray<{ t: string; g?: string | null; band: boolean }>
}

const BEST_DAYS = 3
const HARD_DAYS = 2

/** 달력 페이지의 표시에서 — 좋은 날 셋(최고의 날이 먼저)과 힘든 날 둘. 지난 날은 뺀다. */
export function pickDays(
  days: readonly MarkedDay[],
  today: string
): { best: MarkedDay[]; hard: MarkedDay[]; tiedWith: (d: MarkedDay) => string[] } {
  const left = days.filter((d) => d.iso >= today)
  const GOOD = ['best', 'good']
  const HARD = ['easy']
  const ranked = (kinds: readonly string[], dir: 1 | -1) =>
    left
      .filter((d) => kinds.includes(d.k))
      .sort(
        (a, b) =>
          kinds.indexOf(a.k) - kinds.indexOf(b.k) ||
          dir * (b.score - a.score) ||
          a.iso.localeCompare(b.iso)
      )
  return {
    best: ranked(GOOD, 1).slice(0, BEST_DAYS),
    hard: ranked(HARD, -1).slice(0, HARD_DAYS),
    // 같은 편(좋은 날 · 힘든 날)에서 점수가 같은 다른 날 — 줄에 든 날이든 빠진 날이든.
    tiedWith: (d) =>
      left
        .filter((x) => x !== d && x.score === d.score)
        .filter((x) => (HARD.includes(d.k) ? HARD : GOOD).includes(x.k))
        .map((x) => x.iso),
  }
}

/** 달력의 한마디를 이 줄의 말로 — 끝의 점을 떼고, 상담 자료에 쓰지 않는 말 하나를 바꾼다. */
export const dayReason = (d: MarkedDay) =>
  (d.lineParts?.rest ?? '').replace(/\.$/, '').replace('tend to flow', 'tend to go well')

/** 고른 날의 줄 — 그날의 한마디와 쓸모 하나, 점수가 같은 다른 날은 동점으로 적는다. 고를 날이 없으면 ''. */
export function formatPickedDays(
  month: { ym: string; days: readonly MarkedDay[] },
  today: string,
  locale: Locale
): string {
  const { best, hard, tiedWith } = pickDays(month.days, today)
  if (!best.length && !hard.length) return ''
  const L = (k: string, e: string) => (locale === 'ko' ? k : e)
  const used = new Set<string>()
  const row = (d: MarkedDay, name: string, isHard: boolean) => {
    // 등급마다 늘 붙는 줄(band)보다 그날의 것을 먼저, 앞 줄에서 쓴 말은 피해서. 좋은 날에는 할 일부터 — 화를
    // 식히는 말이 좋은 날에 붙으면 다투는 날로 읽힌다.
    const own = [...d.good.filter((g) => !g.band), ...d.good.filter((g) => g.band)]
    const uses = (
      isHard ? own : [...own.filter((g) => g.g !== null), ...own.filter((g) => g.g === null)]
    ).map((g) => g.t)
    const use = uses.find((u) => !used.has(u)) ?? uses[0]
    if (use) used.add(use)
    const same = tiedWith(d)
    const tie = !same.length
      ? ''
      : same.length > 2
        ? L(`, 같은 점수가 ${same.length}일 더 있음`, `, ${same.length} more days score the same`)
        : L(`, ${same.join(', ')}도 같은 점수`, `, tied with ${same.join(' and ')}`)
    const reason = dayReason(d)
    const said = [reason, use && reason ? L(`해 볼 일: ${use}`, `One use: ${use}`) : use]
      .filter(Boolean)
      .join('. ')
    return `- ${name} ${d.iso} (${weekdayOf(d.iso, locale)}${tie})${said ? `: ${said}` : ''}`
  }
  const head = L(
    `## 계산이 고른 때: ${month.ym}의 날 (이 사이트의 달력 페이지에 있는 표시 그대로임. 날마다 왜 그날인지와 해 볼 일 하나씩. 좋은 날은 하려던 일을 하는 날, 조심할 날은 큰일을 미루는 날. 여기 없는 날도 막힌 날이 아님)`,
    `## PICKED BY THE CALCULATION: days of ${month.ym} (the marks are those of this site's own calendar page; each day has its reason and one use. best days are for going after something, days to take with care for putting big things off; days not listed are not forbidden)`
  )
  // 이름은 점수로 붙이고(으뜸과 같은 점수면 함께 '가장'), 줄은 날짜 순서로 — 휴대폰에서 달력처럼 읽힌다.
  const rows = (days: readonly MarkedDay[], isHard: boolean, first: string, next: string) =>
    [...days]
      .sort((a, b) => a.iso.localeCompare(b.iso))
      .map((d) => row(d, d.score === days[0].score ? first : next, isHard))
  return [
    head,
    ...rows(best, false, L('가장 좋은 날', 'best day'), L('그다음 좋은 날', 'next good day')),
    ...rows(
      hard,
      true,
      L('조심할 날', 'day to take with care'),
      L('그다음으로 조심할 날', 'also a day to take with care')
    ),
  ].join('\n')
}
