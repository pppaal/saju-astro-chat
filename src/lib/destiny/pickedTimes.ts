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
 *   달의 날 = 사이트 달력 페이지의 표시 그대로.
 *
 * 말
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
import { BRANCH_MAIN_QI } from '@/lib/saju/core/sibsin'
import type { LuckRelation } from '@/lib/saju/currentUnse'

type Locale = 'ko' | 'en'

// ─── 셈 ───────────────────────────────────────────────────────────────────────────────

/** 십성 다섯 묶음 — 나 · 내놓는 것 · 돈 · 맡은 일 · 배움. */
export type GodGroup = 'self' | 'output' | 'wealth' | 'duty' | 'learn'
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
  /** 천간과 지지 — 십성 묶음과 그 오행이 이 사람에게 하는 일(+1 도움 · −1 짐 · 0). */
  gods: ReadonlyArray<{ group: GodGroup; point: 1 | 0 | -1 }>
  favor: number
  joined: readonly Place[]
  /** 자리마다 충의 수(없는 자리는 빠진다). */
  clashes: Readonly<Partial<Record<Place, number>>>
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
  const god = (char: string, el: string) => ({
    group: GOD_GROUP[TEN_GOD_KEY[sibsinOf(n.dayStem, char)]],
    point: ROLE_POINT[n.roles?.[el] ?? 'neither'],
  })
  const gods = [
    god(stem, STEM_ELEMENT_KO[stem]),
    god(BRANCH_MAIN_QI[branch] ?? '', BRANCH_ELEMENT_KO[branch]),
  ]
  const favor = gods[0].point + gods[1].point
  const at = (p: Place, test: (r: LuckRelation) => boolean) =>
    rels.filter((r) => test(r) && PLACE_OF[palaceOf(r)] === p).length
  const clashes: Partial<Record<Place, number>> = {}
  const joined: Place[] = []
  const touch = { home: 0, work: 0, people: 0, you: 0 }
  for (const p of PLACES) {
    const clash = at(p, isClash)
    if (clash) clashes[p] = clash
    if (at(p, (r) => COOPERATIVE_KINDS.has(r.kind))) joined.push(p)
    const light = !clash && at(p, (r) => FRICTION_KINDS.has(r.kind)) > 0
    touch[p] = (joined.includes(p) ? 1 : 0) - clash - (light ? 0.5 : 0)
  }
  const count = (g: GodGroup) => gods.filter((x) => x.group === g).length
  return {
    stem,
    branch,
    gods,
    favor,
    joined,
    clashes,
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
const MONTH_MIN_DAYS_LEFT = 14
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
  money: { good: Picks<CountedMonth>; hard: Picks<CountedMonth> } | null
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
        : {
            good: pickSide(months, (m) => m.c.money, 1, 2),
            hard: pickSide(months, (m) => m.c.money, -1, 1),
          },
  }
}

// ─── 말 ───────────────────────────────────────────────────────────────────────────────

type Pair = Readonly<Record<Locale, string>>
const w = (ko: string, en: string): Pair => ({ ko, en })
type GodWords = Readonly<Record<GodGroup, { good: Pair; hard: Pair }>>

const LIFE_WORDS: GodWords = {
  self: {
    good: w('내 방식대로 밀고 나감', 'you push ahead your own way'),
    hard: w('혼자 떠맡고 지침', 'you carry it alone and wear out'),
  },
  output: {
    good: w('할 줄 아는 것이 결과로 나옴', 'what you can do turns into results'),
    hard: w('일을 너무 벌임', 'too many things started'),
  },
  wealth: {
    good: w('돈을 모으기 좋음', 'a good time to put money aside'),
    hard: w('돈 걱정이 커짐', 'money worries grow'),
  },
  duty: {
    good: w('책임과 자리가 커짐', 'more responsibility and standing'),
    hard: w('책임에 눌림', 'duties weigh on you'),
  },
  learn: {
    good: w('배우고 준비함', 'learning and preparing'),
    hard: w('생각만 길고 결과가 늦음', 'long thinking, late results'),
  },
}
/** 만 18세가 되기 전의 해와 칸 — 돈은 용돈으로. */
const YOUNG_WORDS: GodWords = {
  ...LIFE_WORDS,
  wealth: {
    good: w('용돈과 물건을 알뜰히 챙김', 'careful with pocket money and belongings'),
    hard: w('갖고 싶은 것이 자꾸 늘어남', 'you keep finding one more thing to want'),
  },
  duty: {
    good: w('맡은 일을 잘 해냄', 'you handle what you are trusted with'),
    hard: w('지킬 것이 많아 답답함', 'too many rules and expectations'),
  },
}
/** 지나간 어린 시절 — 지난 일로만 적는다. */
const CHILDHOOD_WORDS: GodWords = {
  self: {
    good: w('하고 싶은 대로 하며 컸음', 'grew up doing things their own way'),
    hard: w('혼자 참은 일이 많았음', 'kept a lot to themselves'),
  },
  output: {
    good: w('만들고 말하고 노는 일이 잘 맞았음', 'did well at making, talking and playing'),
    hard: w('이것저것 벌이다 말았음', 'started many things and finished few'),
  },
  wealth: {
    good: w('집에서 돈 걱정이 적었음', 'money at home was little of a worry'),
    hard: w('집안의 돈 걱정을 보고 컸음', 'saw money worries at home'),
  },
  duty: {
    good: w('맡은 일을 잘 해내는 아이였음', 'was the child people could count on'),
    hard: w('지킬 것과 눈치 볼 일이 많았음', 'grew up with many rules and expectations'),
  },
  learn: {
    good: w('배우는 일이 잘 맞았음', 'learning came easily'),
    hard: w('생각은 많고 말은 적었음', 'thought a lot and said little'),
  },
}
const MONEY_WORDS: GodWords = {
  self: {
    good: w('내 힘으로 버는 돈이 늘어남', 'you earn more by your own hands'),
    hard: w(
      '남과 얽힌 돈이 나감(동업, 보증, 빌려주기, 한턱)',
      'money tied up with other people goes out (partnerships, co-signing, lending, treating)'
    ),
  },
  output: {
    good: w(
      '만든 것과 솜씨에 값을 매기고 청구하기 좋음',
      'a good time to price your work and bill it'
    ),
    hard: w('벌인 일에 돈이 듦', 'the things you started cost money'),
  },
  wealth: {
    good: w(
      '들어올 돈과 쓸 돈이 또렷함(계약, 수금, 견적 비교)',
      'money in and out is clear (contracts, collecting, comparing quotes)'
    ),
    hard: w('쓸 데가 자꾸 보임', 'you keep seeing one more thing to buy'),
  },
  duty: {
    good: w(
      '맡은 일로 버는 돈이 안정됨(월급, 수당)',
      'regular money through the job (salary, bonus)'
    ),
    hard: w('낼 돈이 몰림(세금, 납부, 회비)', 'bills pile up (taxes, payments, fees)'),
  },
  learn: {
    good: w('서류 일이 풀림(계약서, 지원금)', 'paperwork goes your way (contracts, grants)'),
    hard: w(
      '서류를 대충 보면 손해 보기 쉬움(계약서, 약관)',
      'skimming the paperwork can cost you (contracts, fine print)'
    ),
  },
}
const LOVE_WORDS: Readonly<Record<LoveYearSign, Pair>> = {
  partner: w(
    '짝이 될 만한 사람이 눈에 들어옴',
    'someone who could be a real partner comes into view'
  ),
  tie: w('둘 사이가 금방 가까워짐', 'two people get close quickly'),
  charm: w('사람들이 먼저 말을 걸어옴', 'people notice you and start the talk'),
  shake: w(
    '가까운 사람과 부딪치고 마음이 자주 바뀌기 쉬움',
    'you may clash with the person closest to you and change your mind'
  ),
  jupiter7: w('짝이나 결혼 이야기가 늘어남', 'more talk of a partner or marriage'),
  saturn7: w('오래갈 사이인지 따져 봄', 'you weigh whether it can last'),
  jupiter5: w('데이트와 즐거운 일이 늘어남', 'more dating and fun'),
}
const PLACE_WORD: Readonly<Record<Exclude<Place, 'you'>, Pair>> = {
  home: w('집', 'home'),
  work: w('하는 일', 'work'),
  people: w('가까운 사이', 'close ties'),
}
const SCHOOL = w('학교', 'school')
const COUNT_WORD: Readonly<Record<Locale, readonly string[]>> = {
  ko: ['', '하나', '둘', '셋', '넷', '다섯', '여섯'],
  en: ['', 'one', 'two', 'three', 'four', 'five', 'six'],
}
const VOID_WORD = w('시작보다 준비와 마무리', 'for preparing and finishing, not for starting')

type Level = 'good' | 'hard' | 'even'
const levelOf = (score: number): Level =>
  score >= GOOD_FROM ? 'good' : score <= HARD_FROM ? 'hard' : 'even'
const LEVEL_WORD: Readonly<Record<Level, Pair>> = {
  good: w('좋은 편', 'on the good side'),
  hard: w('힘든 편', 'on the hard side'),
  even: w('보통', 'in between'),
}

/** 어느 말로 읽나 — 어른 · 아직 18세 전 · 지나간 어린 시절. */
type Voice = 'adult' | 'young' | 'childhood'
const GOD_WORDS: Readonly<Record<Voice, GodWords>> = {
  adult: LIFE_WORDS,
  young: YOUNG_WORDS,
  childhood: CHILDHOOD_WORDS,
}
/** 그 줄의 쪽은 셋까지, '다만' 뒤에는 하나만 — 나머지는 표에 있다. */
const MAIN_PHRASES: Readonly<Record<Voice, number>> = { adult: 3, young: 3, childhood: 2 }

interface Phrases {
  plus: string[]
  minus: string[]
}

/** 십성 → 말. 그 오행이 돕는 쪽이면 좋은 말, 짐이면 힘든 말, 어느 쪽도 아니면 그 줄의 쪽. */
function godPhrases(c: PeriodCount, words: GodWords, side: 1 | -1, locale: Locale): Phrases {
  const said: Phrases = { plus: [], minus: [] }
  for (const g of c.gods) {
    const plus = (g.point || side) > 0
    const text = words[g.group][plus ? 'good' : 'hard'][locale]
    const list = plus ? said.plus : said.minus
    if (!list.includes(text)) list.push(text)
  }
  return said
}

/** 닿는 자리 → 말. 충이 있는 자리는 부딪침만 적는다. 같은 말이 되는 자리는 한데 묶는다. */
function placePhrases(
  c: PeriodCount,
  places: readonly Place[],
  voice: Voice,
  locale: Locale
): Phrases {
  const ko = locale === 'ko'
  const was = voice === 'childhood'
  const named = (test: (p: Place) => boolean) =>
    places
      .filter((p): p is Exclude<Place, 'you'> => p !== 'you' && test(p))
      .slice(0, 2)
      .map((p) => (p === 'work' && voice !== 'adult' ? SCHOOL : PLACE_WORD[p])[locale])
  const list = (xs: readonly string[]) =>
    ko ? xs.join('과 ').replace('사이과', '사이와') : xs.join(' and ')
  const clash = (xs: readonly string[], big: boolean) =>
    !xs.length
      ? []
      : ko
        ? [`${list(xs)}에서 ${big ? '크게 ' : ''}부딪치고 ${was ? '바뀌었음' : '바뀜'}`]
        : [`${big ? 'big ' : ''}clashes and change around ${list(xs)}`]
  const smooth = named((p) => c.joined.includes(p) && !c.clashes[p])
  // 영어는 자리마다 전치사가 다르다.
  const at = smooth.map((x) => (x === PLACE_WORD.people.en ? `in ${x}` : `at ${x}`))
  return {
    minus: [
      ...clash(
        named((p) => (c.clashes[p] ?? 0) > 1),
        true
      ),
      ...clash(
        named((p) => c.clashes[p] === 1),
        false
      ),
      ...(places.includes('you') && c.clashes.you
        ? [
            ko
              ? `마음과 계획이 자주 ${was ? '바뀌었음' : '바뀜'}`
              : was
                ? 'changed their mind and plans often'
                : 'you change your mind and plans often',
          ]
        : []),
    ],
    plus: !smooth.length
      ? []
      : ko
        ? [`${list(smooth)}에서 손발이 ${was ? '맞았음' : '맞음'}`]
        : [`things ${was ? 'ran' : 'run'} smoothly ${list(at)}`],
  }
}

/** 문장 끝에 한 문장 더 — 영어는 첫 글자를 대문자로. */
const andThen = (text: string, more: string) =>
  text && more ? `${text}. ${more[0].toUpperCase()}${more.slice(1)}` : text || more

const withVoid = (text: string, isVoid: boolean, locale: Locale) =>
  isVoid ? andThen(text, VOID_WORD[locale]) : text

/** 그 줄의 쪽을 먼저, 다른 쪽은 '다만' 뒤에. 공망이면 늘 그 말로 맺는다. */
function sentence(
  main: readonly string[],
  other: readonly string[],
  isVoid: boolean,
  locale: Locale
): string {
  // 영어의 말에는 쉼표가 들어 있어 쌍반점으로 나눈다.
  const list = (xs: readonly string[]) => xs.join(locale === 'ko' ? ', ' : '; ')
  const but = main.length && other.length ? (locale === 'ko' ? '다만 ' : 'but ') : ''
  return withVoid(andThen(list(main), `${but}${list(other)}`), isVoid, locale)
}

function countWords(
  c: PeriodCount,
  words: GodWords,
  places: readonly Place[],
  side: 1 | -1,
  voice: Voice,
  locale: Locale
): string {
  const gods = godPhrases(c, words, side, locale)
  const spots = placePhrases(c, places, voice, locale)
  const [main, other]: ('plus' | 'minus')[] = side > 0 ? ['plus', 'minus'] : ['minus', 'plus']
  return sentence(
    [...gods[main], ...spots[main]].slice(0, MAIN_PHRASES[voice]),
    [...spots[other], ...gods[other]].slice(0, 1),
    c.isVoid,
    locale
  )
}

const periodWords = (c: PeriodCount, voice: Voice, locale: Locale) =>
  countWords(c, GOD_WORDS[voice], PLACES, (c.all || c.favor) < 0 ? -1 : 1, voice, locale)

const loveWords = (signs: readonly LoveYearSign[], isVoid: boolean, locale: Locale) => {
  const say = (shake: boolean) =>
    signs.filter((s) => (s === 'shake') === shake).map((s) => LOVE_WORDS[s][locale])
  return sentence(say(false), say(true), isVoid, locale)
}

// ─── 줄 ───────────────────────────────────────────────────────────────────────────────

type Side = 'good' | 'hard'
/** 고른 때의 이름 — over 문턱을 넘음, even 넘은 때가 없어 서로 견준 것. */
type SideWords = Readonly<Record<Side, { over: Pair; even: Pair }>>
const TEN_YEARS: SideWords = {
  good: {
    over: w('가장 좋은 10년', 'the best ten years'),
    even: w('그중 나은 10년', 'the best of these'),
  },
  hard: {
    over: w('가장 힘든 10년', 'the hardest ten years'),
    even: w('그중 덜 편한 10년', 'the least easy of these'),
  },
}
const TEN_YEARS_AHEAD: SideWords = {
  good: {
    over: w('앞으로는 여기가 가장 좋음', 'the best of those still ahead'),
    even: w('앞으로는 여기가 나음', 'the best of those still ahead'),
  },
  hard: {
    over: w('앞으로는 여기가 가장 힘듦', 'the hardest of those still ahead'),
    even: w('앞으로는 여기가 덜 편함', 'the least easy of those still ahead'),
  },
}
/** 해와 달에는 홀로 으뜸인 때의 이름(top)도 있다. */
type RankWords = SideWords[Side] & { top: Pair }
const YEARS: Readonly<Record<Side, RankWords>> = {
  good: {
    top: w('가장 좋은 해', 'the best year'),
    over: w('좋은 해', 'a good year'),
    even: w('그중 나은 해', 'the best of these'),
  },
  hard: {
    top: w('가장 힘든 해', 'the hardest year'),
    over: w('힘든 해', 'a hard year'),
    even: w('그중 덜 편한 해', 'the least easy of these'),
  },
}
const TIMES: Readonly<Record<Side, RankWords>> = {
  good: {
    top: w('가장 좋은 때', 'best time'),
    over: w('좋은 때', 'good time'),
    even: w('그중 나은 때', 'the better time'),
  },
  hard: {
    top: w('가장 힘든 때', 'hardest time'),
    over: w('힘든 때', 'hard time'),
    even: w('그중 덜 편한 때', 'the least easy time'),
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

/** 동점을 밝히는 말 — 함께 실은 것끼리면 '동점', 싣지 못한 것은 둘까지 날짜로, 더 많으면 몇 번인지. */
function tieNote<T>(
  r: Picks<T>,
  x: T,
  scoreOf: (t: T) => number,
  nameOf: (t: T) => string,
  locale: Locale
): string {
  const ko = locale === 'ko'
  const same = (t: T) => scoreOf(t) === scoreOf(x)
  const out = r.alsoTied.filter(same)
  return [
    r.picks.filter(same).length > 1 ? (ko ? '동점' : 'tied') : '',
    !out.length
      ? ''
      : out.length <= 2
        ? ko
          ? `${out.map(nameOf).join(', ')}도 같은 점수`
          : `${out.map(nameOf).join(' and ')} ${out.length > 1 ? 'score' : 'scores'} the same`
        : ko
          ? `같은 점수가 ${out.length}번 더 있음`
          : `${out.length} more score the same`,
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
  return p.cycles.map((c) => {
    const level = levelOf(c.c.all)
    const over = c.through < today
    const voice: Voice = c.startAge >= ADULT ? 'adult' : over ? 'childhood' : 'young'
    const named = [
      ...tag(c, p.best, TEN_YEARS.good, level === 'good'),
      ...tag(c, p.hardest, TEN_YEARS.hard, level === 'hard'),
    ]
    const labels =
      voice === 'childhood'
        ? [ko ? '어린 시절' : 'childhood']
        : [
            over ? (ko ? '지난 때' : 'past') : c.from <= today ? (ko ? '지금' : 'now') : '',
            level !== 'even' && named.length ? '' : LEVEL_WORD[level][locale],
            ...named,
            ...tag(c, p.bestAhead, TEN_YEARS_AHEAD.good, level === 'good'),
            ...tag(c, p.hardestAhead, TEN_YEARS_AHEAD.hard, level === 'hard'),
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
    const at = PLACES.filter((x): x is Exclude<Place, 'you'> => (c.clashes[x] ?? 0) > 1)
      .map((x) => PLACE_WORD[x][locale])
      .join(ko ? '과 ' : ' and ')
    const was = ko
      ? `${at}에서 크게 부딪치고 바뀌었기 쉬움`
      : `big clashes and change around ${at} were likely`
    const ask = ko ? '정말 그랬는지 물어보면 좋음' : 'worth asking whether it was so'
    rows.push(
      `- ${year}${paren(ko ? turns(age, locale) : `turned ${age}`)}, ${ko ? '지난 해 가운데 견주어 볼 해' : 'a past year to compare'}: ${andThen(withVoid(was, c.isVoid, locale), ask)}${countEvidence(c, row)}`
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

function loveRows(p: PickedTimes, { locale, period }: Row): string[] {
  if (!p.love) return []
  const ko = locale === 'ko'
  const { months, goEasy, strongest, sooner } = p.love
  const score = (m: CountedMonth) => loveYearScore(m.c.love)
  const names = (signs: readonly LoveYearSign[]) =>
    signs.map((s) => LOVE_YEAR_SIGN_WORD[s][locale]).join(', ')
  const monthRow = (m: CountedMonth, name: string, note: string, signs: readonly LoveSign[]) =>
    `- ${name} ${monthSpan(m, locale)}${paren(note)}: ${loveWords(signs, m.c.isVoid, locale)}${evidence(`${m.c.stem}${m.c.branch} ${names(signs)}`, voidMark(m.c.isVoid, locale))}`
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
      tieNote(months, m, score, (t) => monthSpan(t, locale), locale),
      m.c.love
    )
  )
  if (period && !near.length)
    near.push(
      ko
        ? '- 앞으로 열두 달에는 따로 꼽을 때가 없음'
        : '- nothing stands out in the next twelve months'
    )
  if (goEasy) near.push(monthRow(goEasy, ko ? '조심할 때' : 'time to go easy', '', ['shake']))

  const yearRow = (r: RankedLoveYear, name: string, note: string, reason: string) => {
    const isVoid = !!r.year.branch && !!period?.voidBranches.includes(r.year.branch)
    return `- ${name} ${r.year.year}${paren(turns(r.year.age, locale), note)}: ${andThen(reason, loveWords(r.signs, isVoid, locale))}${evidence(names(r.signs), voidMark(isVoid, locale))}`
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
    years.push(
      yearRow(
        first,
        ko ? '가장 뚜렷한 해' : 'the clearest year',
        yearTie({ picks: [first], alsoTied: others, clear: true }, first),
        n > 1
          ? ko
            ? `사랑을 가리키는 표시 ${COUNT_WORD.ko[n]}이 한 해에 모임`
            : `${COUNT_WORD.en[n]} signs of love fall in one year`
          : ''
      )
    )
  } else if (p.love.span) {
    years.push(ko ? '- 해로는 따로 꼽을 때가 없음' : '- no single year stands out')
  }
  return [...near, ...years]
}

function moneyRows(p: PickedTimes, row: Row): string[] {
  if (!p.money) return []
  const { locale } = row
  const score = (m: CountedMonth) => m.c.money
  // 괄호 속 보기는 처음 나올 때 한 번만.
  const seen = new Set<string>()
  const once = (text: string) =>
    text.replace(/ ?\([^)]*\)/g, (eg) => {
      if (seen.has(eg)) return ''
      seen.add(eg)
      return eg
    })
  return (
    [
      ['good', 1],
      ['hard', -1],
    ] as const
  ).flatMap(([side, dir]) => {
    const r = p.money![side]
    return [...r.picks]
      .sort((a, b) => a.from.localeCompare(b.from))
      .map((m) => {
        const note = tieNote(r, m, score, (t) => monthSpan(t, locale), locale)
        const words = once(countWords(m.c, MONEY_WORDS, ['work'], dir, 'adult', locale))
        return `- ${rankName(r, m, score, TIMES[side])[locale]} ${monthSpan(m, locale)}${paren(note)}: ${words}${countEvidence(m.c, row)}`
      })
  })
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
  const loveSpan = p.love?.span?.to
  const loveSeen = [
    ...(map.period ? [L('앞으로 열두 달', 'the next twelve months')] : []),
    ...(loveSpan ? [L(`${loveSpan}년까지의 해`, `the years up to ${loveSpan}`)] : []),
  ].join(L('과 ', ' and '))
  const blocks = [
    ...block(
      L(
        '10년씩 (시작하는 나이와 날짜. 어린 시절은 배경일 뿐이고 본인 기억이 먼저임. 가장 좋은 10년과 가장 힘든 10년은 만 18~80세에 시작하는 칸에서 고름. 목록의 끝은 표의 끝일 뿐임):',
        'Ten years at a time (starting age and date; childhood is background only and their own memory comes first; the best and the hardest are picked among those starting at age 18 to 80; the list ends where the table ends):'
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
        `사랑 (혼자면 사람을 만나는 때, 짝이 있으면 둘의 앞날을 이야기할 때로 읽음. ${loveSeen}를 봄):`,
        `Love (single: a time to meet someone; with a partner: a time to talk about their future. Looked at: ${loveSeen}):`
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
    '## 계산이 고른 때 (코드가 위 표의 사실을 늘 같은 방법으로 세어 고름. 그러기 쉬운 때이지 정해진 일이 아님. 여기 없는 때도 막힌 때가 아니고, 고르는 건 본인. [ ]는 근거)',
    '## PICKED BY THE CALCULATION (code counts the facts above in the same way every time. These are likelier times, not fixed events; times not listed are not forbidden, and the choice is theirs. [ ] = the evidence)'
  )
  return [head, ...blocks].join('\n')
}

// ─── 한 달의 날 ─────────────────────────────────────────────────────────────────────────

/** 달력 페이지의 하루 — PlainDay 에서 이 줄이 읽는 것만. */
export interface MarkedDay {
  iso: string
  k: string
  score: number
  good: ReadonlyArray<{ t: string; band: boolean }>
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

/** 고른 날의 줄 — 하루에 쓸모 하나, 점수가 같은 다른 날은 동점으로 적는다. 고를 날이 없으면 ''. */
export function formatPickedDays(
  month: { ym: string; days: readonly MarkedDay[] },
  today: string,
  locale: Locale
): string {
  const { best, hard, tiedWith } = pickDays(month.days, today)
  if (!best.length && !hard.length) return ''
  const L = (k: string, e: string) => (locale === 'ko' ? k : e)
  const used = new Set<string>()
  const row = (d: MarkedDay, name: string) => {
    // 등급마다 늘 붙는 줄(band)보다 그날의 것을 먼저, 앞 줄에서 쓴 말은 피해서.
    const uses = [...d.good.filter((g) => !g.band), ...d.good.filter((g) => g.band)].map((g) => g.t)
    const use = uses.find((u) => !used.has(u)) ?? uses[0]
    if (use) used.add(use)
    const same = tiedWith(d)
    const tie = !same.length
      ? ''
      : same.length > 2
        ? L(`, 같은 점수가 ${same.length}일 더 있음`, `, ${same.length} more days score the same`)
        : L(`, ${same.join(', ')}도 같은 점수`, `, tied with ${same.join(' and ')}`)
    return `- ${name} ${d.iso} (${weekdayOf(d.iso, locale)}${tie})${use ? `: ${use}` : ''}`
  }
  const head = L(
    `## 계산이 고른 때: ${month.ym}의 날 (이 사이트의 달력 페이지에 있는 표시 그대로임. 하루에 해 볼 일 하나씩. 여기 없는 날도 막힌 날이 아님)`,
    `## PICKED BY THE CALCULATION: days of ${month.ym} (the marks are those of this site's own calendar page, with one use for each day; days not listed are not forbidden)`
  )
  return [
    head,
    ...best.map((d, i) =>
      row(d, i ? L('그다음 좋은 날', 'next good day') : L('가장 좋은 날', 'best day'))
    ),
    ...hard.map((d, i) =>
      row(d, i ? L('그다음 힘든 날', 'next hard day') : L('가장 힘든 날', 'hardest day'))
    ),
  ].join('\n')
}
