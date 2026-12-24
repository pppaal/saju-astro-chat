/**
 * '== 계산이 고른 때 ==' — 연인으로 읽는 두 사람의 좋은 때와 힘든 때를 코드가 고른 줄(순수, 시계 없음 —
 * today 주입).
 *
 * 왜: 표의 사실만 주면 상담 모델이 물을 때마다 다른 해와 다른 달을 골랐다. 고르는 일만 코드가 하고, 그때가 두
 * 사람의 생활에서 무슨 뜻인지는 모델이 말한다. 그래서 한 줄은 날짜 · 쉬운 말 한마디 · [근거]다.
 *
 * 셈 — 커플 표(coupleTimeline)에 이미 있는 사실만 센다.
 *   해: scoreCoupleLoveYears 그대로(한 사람의 연애의 해와 같은 무게).
 *   달: 두 사람의 점수를 더한다. 한 사람의 점수 = 연애 신호의 무게 − 3(배우자 자리의 충) − 1(일간의 충)
 *       − 0.5(배우자 자리의 약한 부딪힘) + 그 시기 두 오행의 역할(돕는 쪽 +0.5, 짐이 되는 쪽 −0.5씩).
 *       그 시기의 지지가 두 배우자 자리와 삼합을 이루면 +3.
 *
 * 고르는 법
 *   - 가장 좋은 달: 어느 배우자 자리도 충이 아니고 점수가 0보다 큰 달. 두 사람 모두에게 신호가 있는 달이 먼저다.
 *   - 힘든 달: 배우자 자리 하나라도 충인 달은 모두(연애 신호가 함께 있어도 충은 지워지지 않는다), 그리고 두 자리 모두
 *     약하게 부딪히는 달 가운데 신호를 빼고 가장 낮은 달.
 *   - 먼저 오는 해: 가장 좋은 해보다 먼저 오는 해 가운데 가장 가까운 해. 두 사람 모두에게 신호가 있고
 *     배우자 자리의 충이 없는 해부터 본다. 두 사람 모두 공망인 해는 넘긴다. 결혼식도 같다(둘 다 공망인 달은 뺀다).
 *   - 가장 좋은 해가 두 사람 모두 공망이고 그 앞에 고를 해가 없으면, 공망이 아닌 다음으로 좋은 해를 하나 더 적는다.
 *   - 점수가 같으면 동점이라고 적고, 가까운 때를 앞에 적는다. 힘든 때는 늘 가까운 때부터.
 *
 * 말: 그 신호가 있는 사람에게만 적고, 일어날 일로 장담하지 않는다('…에 좋음', '…하기 쉬움'). 고른 때에도 두 사람을
 * 똑같이 보고, 걸리는 것이 있는 사람마다 '다만'을 적는다(배우자 자리 · 자신 · 집 · 계획, 둘까지). 공망인 때는 세되
 * 늘 '시작보다 준비와 마무리'라고 적는다. 성별을 모르는 사람은 배우자 십성을 세지 않는다.
 *
 * 이 글은 하루 캐시에 들어가므로 이름을 싣지 않는다 — 이름 자리({A} · {B})는 withCoupleNames 가 채운다.
 */
import { FRICTION_KINDS } from '@/lib/destiny/yearReport/areas'
import {
  loveSignsOf,
  periodRelations,
  type ElementRole,
  type LoveSign,
  type PeriodNatal,
} from '@/lib/destiny/periodFacts'
import {
  LOVE_YEAR_MIN_SCORE,
  LOVE_YEAR_SIGN_WORD,
  LOVE_YEAR_WEIGHT,
  loveYearScore,
  type LoveYearSign,
} from '@/lib/destiny/loveYears'
import type { LifeMap } from '@/lib/destiny/lifeMap'
import { explainOnce } from '@/lib/destiny/pickedWords'
import { addDaysYmd } from '@/lib/destiny/fullDate'
import {
  GLANCE_LEVEL,
  GLANCE_NONE,
  GLANCE_LOW,
  GLANCE_TOP,
  GLANCE_TOP_MAX,
  glanceTitle,
  viewName,
  type YearView,
} from '@/lib/destiny/yearGlance'
import { BRANCH_ELEMENT_KO, STEM_ELEMENT_KO } from '@/lib/saju/constants'
import {
  buildCoupleMonths,
  buildCoupleYearMonths,
  pairHits,
  scoreCoupleLoveYears,
  type CoupleMonth,
  type CoupleYears,
  type RankedCoupleYear,
} from './coupleTimeline'

type Lang = 'ko' | 'en'
type Who = 'A' | 'B'
const WHO: readonly Who[] = ['A', 'B']

// ─── 셈 ───────────────────────────────────────────────────────────────────────────────

/** 한 달이 한 사람에게 하는 일 — 커플 달마다의 한 칸에 적히는 사실. */
export interface PickedHalf {
  love: LoveSign[]
  /** 배우자 자리(일지): 충 · 충보다 약한 부딪힘(형·파·해·원진). */
  seat: 'clash' | 'light' | null
  /** 일간의 충 — 나 자신. */
  self: boolean
  /** 연주의 충(집) · 시주의 충(계획). 점수에는 들지 않고 말로만 적는다. */
  home: boolean
  plans: boolean
  /** 그 시기의 두 오행이 모두 짐이 되는 쪽. */
  heavy: boolean
  isVoid: boolean
  score: number
}

export interface PickedMonth extends CoupleMonth {
  a: PickedHalf
  b: PickedHalf
  /** 그 시기의 지지가 두 배우자 자리와 삼합을 이룸. */
  trine: boolean
  score: number
}

const ROLE_POINT: Readonly<Record<ElementRole, number>> = {
  balancing: 0.5,
  helper: 0.5,
  neither: 0,
  burdening: -0.5,
  rival: -0.5,
}

function halfOf(n: PeriodNatal, stem: string, branch: string): PickedHalf {
  const rels = periodRelations(n, stem, branch)
  const onDay = rels.filter((r) => r.natalPillar === 'day')
  const seat = onDay.some((r) => r.kind === '지지충')
    ? 'clash'
    : onDay.some((r) => r.kind !== '천간충' && FRICTION_KINDS.has(r.kind))
      ? 'light'
      : null
  const self = onDay.some((r) => r.kind === '천간충')
  const clashOn = (pillar: 'year' | 'time') =>
    rels.some((r) => r.natalPillar === pillar && (r.kind === '천간충' || r.kind === '지지충'))
  const love = loveSignsOf(n, stem, branch, rels)
  const point = (el: string) => ROLE_POINT[n.roles?.[el] ?? 'neither']
  const element = point(STEM_ELEMENT_KO[stem]) + point(BRANCH_ELEMENT_KO[branch])
  return {
    love,
    seat,
    self,
    home: clashOn('year'),
    plans: clashOn('time'),
    heavy: element === -1,
    isVoid: rels.some((r) => r.kind === '공망'),
    score:
      loveYearScore(love) -
      (seat === 'clash' ? 3 : seat === 'light' ? 0.5 : 0) -
      (self ? 1 : 0) +
      element,
  }
}

/** 두 사람에게 한 달 — 간지가 없는 줄(점성만)은 매길 것이 없어 뺀다. */
export function scoreCoupleMonths(
  months: readonly CoupleMonth[],
  na: PeriodNatal,
  nb: PeriodNatal
): PickedMonth[] {
  return months.flatMap((m) => {
    if (!m.stem || !m.branch) return []
    const a = halfOf(na, m.stem, m.branch)
    const b = halfOf(nb, m.stem, m.branch)
    const trine = pairHits(m.branch, na.dayBranch, nb.dayBranch).some((h) => h.kind === 'trine')
    return [{ ...m, a, b, trine, score: a.score + b.score + (trine ? LOVE_YEAR_WEIGHT.tie : 0) }]
  })
}

/** 사주 해 한 해의 열두 달(입춘이 드는 寅월부터 이듬해 丑월까지). */
export function sajuYearMonths(year: number, timeZone: string): CoupleMonth[] {
  const two = [year, year + 1].flatMap((y) => buildCoupleYearMonths(y, timeZone))
  const start = two.findIndex((m) => m.branch === '寅')
  return two.slice(start, start + 12)
}

// ─── 고르기 ─────────────────────────────────────────────────────────────────────────────

/** 점수 순 앞의 n 개 — n 째와 점수가 같은 것은 자르지 않는다. 같은 점수면 가까운 때부터. */
function leaders(months: readonly PickedMonth[], n: number, dir: 1 | -1): PickedMonth[] {
  const sorted = [...months].sort(
    (x, y) => dir * (y.score - x.score) || x.from.localeCompare(y.from)
  )
  const last = sorted[Math.min(n, sorted.length) - 1]
  return last ? sorted.filter((m) => dir * (m.score - last.score) >= 0) : []
}

/** 신호(충은 빼고)가 있나. */
const hasSign = (h: PickedHalf) => h.love.some((s) => s !== 'shake')

/**
 * 가장 좋은 달과, 왜 그 달인지 — only 두 사람 모두에게 신호가 있고 걸림이 없는 달이 그뿐, both 그런 달 가운데 으뜸,
 * one 한쪽에만 신호가 있는 달. noVoid 는 결혼식에서 둘 다 공망인 달을 빼지 않았으면 다른 달이 끼었을 때.
 */
export type BestWhy = 'only' | 'both' | 'one' | 'noVoid'
export function pickBestMonths(months: readonly PickedMonth[]): {
  best: PickedMonth[]
  why: BestWhy
} {
  const calm = months.filter((m) => m.a.seat !== 'clash' && m.b.seat !== 'clash' && m.score > 0)
  const both = calm.filter((m) => m.trine || (hasSign(m.a) && hasSign(m.b)))
  if (both.length) return { best: leaders(both, 1, 1), why: both.length === 1 ? 'only' : 'both' }
  return {
    best: leaders(
      calm.filter((m) => hasSign(m.a) || hasSign(m.b)),
      1,
      1
    ),
    why: 'one',
  }
}
export const bestMonths = (months: readonly PickedMonth[]) => pickBestMonths(months).best

/** 연애 신호를 뺀 점수 — 신호가 좋다고 부딪힘이 가려지지 않게. */
const strain = (m: PickedMonth) =>
  m.a.score + m.b.score - loveYearScore(m.a.love) - loveYearScore(m.b.love)

/**
 * 힘든 달(가까운 때부터) — 두 배우자 자리를 함께 본다. 자리 하나라도 충이면 모두 싣는다(한 해에 많아야 둘 남짓이다).
 * 둘 다 약하게 부딪히는 달은 한쪽만 보면 빠지므로 그 가운데 가장 낮은 달을 더한다(같으면 자르지 않는다).
 */
export function hardMonths(months: readonly PickedMonth[]): PickedMonth[] {
  const clash = months.filter((m) => m.a.seat === 'clash' || m.b.seat === 'clash')
  const light = months.filter((m) => m.a.seat === 'light' && m.b.seat === 'light')
  const least = Math.min(...light.map(strain))
  return [...clash, ...light.filter((m) => strain(m) === least)].sort((x, y) =>
    x.from.localeCompare(y.from)
  )
}

export interface CoupleYearPick extends RankedCoupleYear {
  voidA: boolean
  voidB: boolean
}

export interface CouplePicks {
  /** 오늘 뒤에 시작하는 열두 달 — 사주가 있을 때만(window = 살펴본 구간). */
  months: { window: string; best: PickedMonth[]; why: BestWhy; hard: PickedMonth[] }
  /** 결혼 — 살펴본 해(가까운 해부터). */
  years: CoupleYearPick[]
  /** 점수가 가장 높은 해(동점이면 여럿). 순위에 들 만한 해가 없으면 빈 배열. */
  strongest: CoupleYearPick[]
  /** 가장 좋은 해보다 먼저 오는, 두 사람에게 함께 좋은 해. */
  sooner: CoupleYearPick | null
  /** 가장 좋은 해가 두 사람 모두 공망이고 sooner 도 없을 때, 공망이 아닌 다음으로 좋은 해. */
  instead: CoupleYearPick | null
  /** 두 해까지, 그 해 안에서 결혼식에 좋은 때와 피할 때. */
  weddings: WeddingMonths[]
}

export interface WeddingMonths {
  year: number
  best: PickedMonth[]
  why: BestWhy
  hard: PickedMonth[]
}

/** 성별을 모르는 사람 — 배우자 십성은 성별로 정해지므로 세지 않는다. */
export interface CouplePickOptions {
  sexUnknown?: Partial<Record<Who, boolean>>
  /** 이미 부부 — 결혼할 해와 식 올릴 때는 적지 않는다. */
  married?: boolean
}

/** 배우자 십성을 뺀 표 — 성별을 모르는 사람이 없으면 그대로. */
function withoutPartnerStar(t: CoupleYears, unknown: CouplePickOptions['sexUnknown']): CoupleYears {
  if (!unknown?.A && !unknown?.B) return t
  const drop = <Y extends { love?: LoveSign[] }>(who: Who, y: Y): Y =>
    unknown[who] ? { ...y, love: y.love?.filter((s) => s !== 'partner') } : y
  const map = (who: Who, m: LifeMap): LifeMap =>
    unknown[who] && m.period ? { ...m, period: { ...m.period, gender: '' } } : m
  return {
    a: map('A', t.a),
    b: map('B', t.b),
    rows: t.rows.map((r) => ({ ...r, a: drop('A', r.a), b: drop('B', r.b) })),
  }
}

/** 오늘 뒤에 시작하는 달만. */
const monthsAhead = (
  rows: readonly CoupleMonth[],
  na: PeriodNatal,
  nb: PeriodNatal,
  today: string
) =>
  scoreCoupleMonths(
    rows.filter((m) => m.from > today),
    na,
    nb
  )

/** 한 사주 해 안에서 결혼식에 좋은 때와 피할 때 — 적을 달이 없으면 null. */
export function pickWeddingMonths(
  year: number,
  na: PeriodNatal,
  nb: PeriodNatal,
  today: string,
  timeZone: string
): WeddingMonths | null {
  const months = monthsAhead(sajuYearMonths(year, timeZone), na, nb, today)
  // 둘 다 공망인 달은 새 약속의 날로 권하지 않는다.
  const usable = months.filter((m) => !(m.a.isVoid && m.b.isVoid))
  const { best, why } = pickBestMonths(usable)
  const all = pickBestMonths(months)
  const skipped = all.why !== why || all.best.length !== best.length || all.best[0] !== best[0]
  const hard = hardMonths(months)
  return best.length || hard.length ? { year, best, why: skipped ? 'noVoid' : why, hard } : null
}

export function pickCoupleTimes(
  table: CoupleYears,
  today: string,
  timeZone: string,
  opts: CouplePickOptions = {}
): CouplePicks {
  const t = withoutPartnerStar(table, opts.sexUnknown)
  const [na, nb] = [t.a.period, t.b.period]
  const next = na && nb ? monthsAhead(buildCoupleMonths(today, timeZone), na, nb, today) : []

  const isVoid = (n: PeriodNatal | undefined, branch?: string) =>
    !!n && !!branch && n.voidBranches.includes(branch)
  const years = (opts.married ? [] : scoreCoupleLoveYears(t, today)).map(
    (y): CoupleYearPick => ({
      ...y,
      voidA: isVoid(na, y.row.branch),
      voidB: isVoid(nb, y.row.branch),
    })
  )
  const top = Math.max(LOVE_YEAR_MIN_SCORE, ...years.map((y) => y.score))
  const strongest = years.filter((y) => y.score === top)
  const bothVoid = (y: CoupleYearPick) => y.voidA && y.voidB
  const early = strongest.length
    ? years.filter((y) => y.row.year < strongest[0].row.year && !bothVoid(y))
    : []
  const signed = early.filter((y) => loveYearScore(y.a) > 0 && loveYearScore(y.b) > 0)
  const rest = signed.length ? signed : early.filter((y) => y.score >= LOVE_YEAR_MIN_SCORE)
  const clashed = (y: CoupleYearPick) => y.a.includes('shake') || y.b.includes('shake')
  const sooner = rest.find((y) => !clashed(y)) ?? rest[0] ?? null
  const instead =
    !sooner && strongest.length && strongest.every(bothVoid)
      ? (years
          .filter((y) => !bothVoid(y) && y.score >= LOVE_YEAR_MIN_SCORE)
          .sort((x, y) => y.score - x.score)[0] ?? null)
      : null

  const focus = instead
    ? [strongest[0], instead]
    : [...(sooner ? [sooner] : []), ...strongest].slice(0, 2)
  const weddings = focus.flatMap(({ row }) => {
    const wedding = na && nb ? pickWeddingMonths(row.year, na, nb, today, timeZone) : null
    return wedding ? [wedding] : []
  })
  return {
    months: {
      window: next.length ? `${next[0].from}~${next[next.length - 1].through}` : '',
      ...pickBestMonths(next),
      hard: hardMonths(next),
    },
    years,
    strongest,
    sooner,
    instead,
    weddings,
  }
}

// ─── 말 ───────────────────────────────────────────────────────────────────────────────

type Words = { ko: string; en: string }

/** 신호마다 그때 하기 좋은 일 — '…에 좋음' / 'good for …' 앞뒤에 들어간다. */
const GOOD_FOR: Readonly<Record<Exclude<LoveYearSign, 'shake'>, Words>> = {
  partner: { ko: '한 식구가 되는 이야기', en: 'talking about becoming a family' },
  tie: { ko: '함께 오래 지내는 시간', en: 'spending whole days together' },
  charm: { ko: '설레는 데이트', en: 'dates and flirting' },
  jupiter7: { ko: '둘 사이를 공식으로 정하는 일', en: 'making it official' },
  saturn7: { ko: '오래 지킬 약속을 정하는 일', en: 'settling long-term promises' },
  jupiter5: { ko: '둘이 놀러 다니는 일', en: 'having fun together' },
}
const TEAM: Words = { ko: '둘이 손발을 맞추는 일', en: 'doing things as a team' }

const SEAT_CLASH: Words = {
  ko: '사소한 생활 습관으로 다투기 쉬움',
  en: 'fights over small household habits are more likely',
}
const SEAT_LIGHT: Words = {
  ko: '작은 일에 서운해지기 쉬움',
  en: 'small things are more likely to hurt',
}
const SELF_CLASH: Words = {
  ko: '마음이 자주 바뀌기 쉬움',
  en: 'second thoughts are more likely',
}
const HOME_CLASH: Words = {
  ko: '집안 사정이 바뀌기 쉬움',
  en: 'family matters are more likely to get in the way',
}
const PLANS_CLASH: Words = {
  ko: '세워 둔 계획이 바뀌기 쉬움',
  en: 'plans made earlier are more likely to change',
}
const HEAVY: Words = {
  ko: '할 일과 부담이 겹치기 쉬움',
  en: 'too much at once is more likely',
}
const VOID: Words = {
  ko: '시작보다 준비와 마무리',
  en: 'for preparing and finishing, not for starting',
}
/** 좋은 때에 함께 적히는 공망 — 무엇은 되고 무엇은 천천히인지까지. */
const VOID_MEANS: Words = {
  ko: `${VOID.ko}(이미 정해 둔 일은 괜찮고 새 약속은 천천히)`,
  en: `${VOID.en} (fine for what is already settled, slow with new promises)`,
}

/** 한 사람의 그해 점수 → 말. 점수는 그 사람의 신호 무게(loveYears). 그 사람이 할 일로 적지 않는다. */
const YEAR_LEVEL: readonly Words[] = [
  {
    ko: '결혼 이야기가 먼저 나오지는 않기 쉬움',
    en: 'marriage is less likely to come up on its own',
  },
  {
    ko: '가볍게 좋은 해, 즐겁지만 서두르지 않기 쉬움',
    en: 'a light good year, fun but in no hurry',
  },
  {
    ko: '좋은 해, 결혼 이야기에 마음이 열리기 쉬움',
    en: 'a good year, more open to talking about marriage',
  },
  {
    ko: '아주 좋은 해, 결혼 생각이 뚜렷해지기 쉬움',
    en: 'a very good year, marriage is more likely to feel right',
  },
]
const NOT_KNOWN: Words = {
  ko: '출생 시각과 장소를 알아야 함',
  en: 'not known without the birth time and place',
}

/** [근거]의 이름 — 신호는 표에 적히는 이름 그대로. */
const EVIDENCE = {
  light: { ko: '일지에 약한 부딪힘', en: 'seat lightly opposed' },
  self: { ko: '일간 충', en: 'day stem clash' },
  home: { ko: '연주 충', en: 'year pillar clash' },
  plans: { ko: '시주 충', en: 'hour pillar clash' },
  void: { ko: '공망', en: 'void' },
  trine: { ko: '두 일지와 삼합', en: 'trine with both day branches' },
} satisfies Record<string, Words>

/** 두 사람에게 같은 말이면 한 번만, 다르면 저마다. 할 말이 없는 사람은 뺀다. */
function perPerson(said: Readonly<Record<Who, string>>, lang: Lang): string[] {
  if (said.A && said.A === said.B) return [`${lang === 'ko' ? '두 사람 모두' : 'both'}: ${said.A}`]
  return WHO.filter((w) => said[w]).map((w) => `{${w}}: ${said[w]}`)
}
const forEach = (f: (w: Who) => string): Record<Who, string> => ({ A: f('A'), B: f('B') })

const goodFor = (signs: readonly LoveYearSign[], lang: Lang): string => {
  const what = signs.flatMap((s) => (s === 'shake' ? [] : [GOOD_FOR[s][lang]])).join(', ')
  if (!what) return ''
  return lang === 'ko' ? `${what}에 좋음` : `good for ${what}`
}
const but = (lines: readonly string[], lang: Lang) =>
  lines.map((l) => (lang === 'ko' ? `다만 ${l}` : `but ${l}`))

/** 동점은 자르지 않고 동점이라 적는다. */
const joinTied = <T extends { score: number }>(
  items: readonly T[],
  text: (x: T) => string,
  lang: Lang
): string =>
  items
    .map((x, i) =>
      i && items[i - 1].score === x.score
        ? `${lang === 'ko' ? '동점' : 'tied'}: ${text(x)}`
        : text(x)
    )
    .join(' / ')

/** 걸리는 것 — 배우자 자리부터, 한 사람에 둘까지. */
const careOf = (h: PickedHalf, lang: Lang, kind: 'month' | 'year', max = 2): string =>
  [
    ...(h.seat === 'clash' ? [SEAT_CLASH] : []),
    ...(h.seat === 'light' ? [SEAT_LIGHT] : []),
    ...(h.self ? [SELF_CLASH] : []),
    ...(h.home ? [HOME_CLASH] : []),
    ...(h.plans ? [PLANS_CLASH] : []),
    ...(kind === 'year' && h.heavy ? [HEAVY] : []),
  ]
    .slice(0, max)
    .map((x) => x[lang])
    .join(', ')
/** 그 근거의 이름 — careOf 가 적은 것과 같은 자리들. */
const careEvidence = (h: PickedHalf, lang: Lang): string[] => [
  ...(h.seat === 'light' ? [EVIDENCE.light[lang]] : []),
  ...(h.self ? [EVIDENCE.self[lang]] : []),
  ...(h.home ? [EVIDENCE.home[lang]] : []),
  ...(h.plans ? [EVIDENCE.plans[lang]] : []),
]

const MONTH_EN =
  'January February March April May June July August September October November December'.split(' ')

/** 12월 20일부터 1월 2일까지 — 손님이 오기 어려운 주말이라 보통 토요일과 섞어 적지 않는다. */
const inYearEndHolidays = (ymd: string): boolean =>
  ymd.slice(5) >= '12-20' || ymd.slice(5) <= '01-02'

/**
 * 구간 안의 토요일 — '토요일 3월 6·13·20·27일, 4월 3일' / 'Saturdays March 6, 13, 20, 27, April 3'.
 * 연말 휴일에 걸린 토요일은 뒤에 따로 적는다('Saturdays December 9, 16; December 23, 30 are holiday weekends').
 */
export function saturdaysText(from: string, through: string, lang: Lang): string {
  const days: string[] = []
  for (let d = from; d <= through; d = addDaysYmd(d, 1))
    if (new Date(`${d}T00:00:00Z`).getUTCDay() === 6) days.push(d)
  const listed = (ymds: string[]): string => {
    const byMonth = new Map<number, number[]>()
    for (const d of ymds) {
      const month = Number(d.slice(5, 7))
      byMonth.set(month, [...(byMonth.get(month) ?? []), Number(d.slice(8, 10))])
    }
    return [...byMonth]
      .map(([m, of]) =>
        lang === 'ko' ? `${m}월 ${of.join('·')}일` : `${MONTH_EN[m - 1]} ${of.join(', ')}`
      )
      .join(', ')
  }
  const usual = listed(days.filter((d) => !inYearEndHolidays(d)))
  const holiday = listed(days.filter(inYearEndHolidays))
  return [
    ...(usual ? [`${lang === 'ko' ? '토요일' : 'Saturdays'} ${usual}`] : []),
    ...(holiday
      ? [lang === 'ko' ? `${holiday}은 연말 휴일` : `${holiday} are holiday weekends`]
      : []),
  ].join('; ')
}

function monthText(
  m: PickedMonth,
  kind: 'best' | 'hard',
  lang: Lang,
  o: { saturdays?: boolean } = {}
): string {
  const half = { A: m.a, B: m.b }
  const good = [
    ...perPerson(
      forEach((w) => goodFor(half[w].love, lang)),
      lang
    ),
    ...(m.trine
      ? [lang === 'ko' ? `두 사람 모두: ${TEAM.ko}에 좋음` : `both: good for ${TEAM.en}`]
      : []),
  ]
  const care = perPerson(
    forEach((w) => careOf(half[w], lang, 'month')),
    lang
  )
  const isVoid = perPerson(
    forEach((w) => (half[w].isVoid ? (kind === 'best' ? VOID_MEANS : VOID)[lang] : '')),
    lang
  )
  const why = [
    ...WHO.flatMap((w) => {
      const h = half[w]
      const names = [
        ...h.love.map((s) => LOVE_YEAR_SIGN_WORD[s][lang]),
        ...careEvidence(h, lang),
        ...(h.isVoid ? [EVIDENCE.void[lang]] : []),
      ]
      return names.length ? [`{${w}} ${names.join(', ')}`] : []
    }),
    ...(m.trine ? [EVIDENCE.trine[lang]] : []),
  ].join('; ')
  const said = [
    `${m.from}~${m.through}${o.saturdays ? ` (${saturdaysText(m.from, m.through, lang)})` : ''}`,
    ...(kind === 'best' ? [...good, ...but(care, lang)] : care),
    ...isVoid,
  ].join(' · ')
  return `${said} [${m.stem}${m.branch}: ${why}]`
}

/** 신호를 알 수 있는 사람인가 — 점성만인데 하우스가 없으면(출생 시각·장소 미상) '없음'이 아니라 '알 수 없음'. */
const knowable = (m: LifeMap) => !!m.period || m.houses === 'ok'

function yearHalves(t: CoupleYears, y: CoupleYearPick) {
  const { stem, branch } = y.row
  const one = (map: LifeMap, signs: readonly LoveYearSign[], age: number, isVoid: boolean) => ({
    signs,
    age,
    isVoid,
    known: knowable(map),
    // 걸리는 것 — 달과 같은 눈으로. 사주가 없으면 배우자 자리의 신호만.
    spot: map.period && stem && branch ? halfOf(map.period, stem, branch) : null,
  })
  return {
    A: one(t.a, y.a, y.row.a.age, y.voidA),
    B: one(t.b, y.b, y.row.b.age, y.voidB),
  }
}

const levelOf = (h: { signs: readonly LoveYearSign[]; known: boolean }, lang: Lang) =>
  (h.known ? YEAR_LEVEL[Math.min(3, loveYearScore(h.signs))] : NOT_KNOWN)[lang]

function yearText(t: CoupleYears, y: CoupleYearPick, timeZone: string, lang: Lang): string {
  const ko = lang === 'ko'
  const half = yearHalves(t, y)
  const months = y.row.branch ? sajuYearMonths(y.row.year, timeZone) : []
  const span = months.length ? ` (${months[0].from}~${months[months.length - 1].through})` : ''
  const said = [
    ...perPerson(
      forEach((w) => {
        const what = goodFor(half[w].signs, lang)
        return `${levelOf(half[w], lang)}${what ? ` (${what})` : ''}`
      }),
      lang
    ),
    ...(y.trine ? [ko ? `두 사람 모두: ${TEAM.ko}에 좋음` : `both: good for ${TEAM.en}`] : []),
    ...but(
      perPerson(
        forEach((w) => {
          const { spot } = half[w]
          return spot ? careOf(spot, lang, 'year') : ''
        }),
        lang
      ),
      lang
    ),
    ...perPerson(
      forEach((w) => (half[w].isVoid ? VOID_MEANS[lang] : '')),
      lang
    ),
  ]
  const why = [
    ...WHO.flatMap((w) => {
      const names = [
        ...half[w].signs.map((s) => LOVE_YEAR_SIGN_WORD[s][lang]),
        ...(half[w].spot ? careEvidence(half[w].spot, lang) : []),
        ...(half[w].isVoid ? [EVIDENCE.void[lang]] : []),
      ]
      return names.length ? [`{${w}} ${names.join(', ')}`] : []
    }),
    ...(y.trine ? [EVIDENCE.trine[lang]] : []),
  ].join('; ')
  const pillar = y.row.stem && y.row.branch ? `${y.row.stem}${y.row.branch}: ` : ''
  const line = [
    `${y.row.year}${ko ? '년' : ''}${span}`,
    ko
      ? `그해 생일에 {A} 만 ${half.A.age}세, {B} 만 ${half.B.age}세가 됨`
      : `{A} turns ${half.A.age}, {B} turns ${half.B.age}`,
    ...said,
  ].join(' · ')
  return `${line} [${pillar}${why}]`
}

/** 나머지 해 한 해 — 근거 없이 한마디씩(근거는 커플 해마다에 있다). */
function shortYear(t: CoupleYears, y: CoupleYearPick, lang: Lang): string {
  const ko = lang === 'ko'
  const half = yearHalves(t, y)
  const said = perPerson(
    forEach((w) => levelOf(half[w], lang)),
    lang
  )
  const care = perPerson(
    forEach((w) => (half[w].signs.includes('shake') ? SEAT_CLASH[lang] : '')),
    lang
  )
  const isVoid = perPerson(
    forEach((w) => (half[w].isVoid ? VOID[lang] : '')),
    lang
  )
  return `${y.row.year}${ko ? '년' : ''} (${[...said, ...but(care, lang), ...isVoid].join('; ')})`
}

/** 가장 좋은 해가 왜 앞에 서는지 — 먼 해일 때 까닭 없이 '그때까지 기다리라'로 들리지 않게. */
const FAR_YEARS = 3
function whyStrongest(p: CouplePicks, today: string, lang: Lang): string {
  const ko = lang === 'ko'
  const [first, second] = p.strongest
  const least = (y: CoupleYearPick) => Math.min(loveYearScore(y.a), loveYearScore(y.b))
  const only = (min: number) =>
    !second && least(first) >= min && p.years.filter((y) => least(y) >= min).length === 1
  const why = only(3)
    ? ko
      ? '이유: 살펴본 해 가운데 두 사람 모두에게 아주 좋은 해는 이 해뿐'
      : 'why: the only year looked at that is very good for both'
    : only(1)
      ? ko
        ? '이유: 살펴본 해 가운데 두 사람 모두에게 좋은 표시가 있는 해는 이 해뿐'
        : 'why: the only year looked at with a good sign for both'
      : ko
        ? '이유: 두 사람의 좋은 표시가 살펴본 다른 해보다 이 해에 많이 모임'
        : 'why: more of their good signs meet in this year than in the others looked at'
  if (first.row.year - Number(today.slice(0, 4)) <= FAR_YEARS) return why
  return `${why} · ${ko ? '먼 해라 그때까지 기다리라는 뜻은 아님' : 'it is far off, and that does not mean waiting for it'}`
}

/** 그 달을 고른 까닭 — '왜 하필 그때냐'에 답할 말. */
const MONTH_WHY: Readonly<Record<BestWhy, Words>> = {
  only: {
    ko: '이유: 두 사람 모두에게 좋은 표시가 있고 크게 다툴 표시는 없는 때가 이때뿐',
    en: 'why: the only weeks with a good sign for both and no sign of big fights',
  },
  both: {
    ko: '이유: 두 사람 모두에게 좋은 표시가 있고 크게 다툴 표시는 없는 때 가운데 가장 뚜렷함',
    en: 'why: the clearest of the weeks with a good sign for both and no sign of big fights',
  },
  one: {
    ko: '이유: 두 사람 모두에게 좋은 표시가 있으면서 크게 다툴 표시가 없는 때는 없고, 그다음으로 뚜렷함',
    en: 'why: no weeks have a good sign for both without a sign of big fights; these come next',
  },
  noVoid: {
    ko: '이유: 두 사람 모두에게 시작보다 마무리에 맞는 때를 빼면 가장 뚜렷함',
    en: 'why: the clearest once the weeks that suit finishing more than starting for both are left out',
  },
}

/**
 * '== 계산이 고른 때 ==' — 가까운 때부터: 앞으로 열두 달, 가장 좋은 해보다 먼저 오는 해, 가장 좋은 해, 나머지 해.
 * 적을 줄이 없으면 ''. 부를지 말지(연인으로 읽는 두 어른인지)는 호출자가 정한다.
 */
export function formatCouplePickedTimes(
  table: CoupleYears,
  today: string,
  timeZone: string,
  lang: Lang,
  opts: CouplePickOptions = {}
): string {
  const ko = lang === 'ko'
  const p = pickCoupleTimes(table, today, timeZone, opts)
  const rows: string[] = []
  const add = (ko_: string, en: string, text: string) => {
    if (text) rows.push(`${ko ? ko_ : en}: ${text}`)
  }
  const bestRow = (
    ko_: string,
    en: string,
    x: { best: PickedMonth[]; why: BestWhy },
    saturdays = false
  ) => {
    if (!x.best.length) return
    const text = joinTied(x.best, (m) => monthText(m, 'best', lang, { saturdays }), lang)
    add(ko_, en, `${text} · ${MONTH_WHY[x.why][lang]}`)
  }
  // 힘든 때가 몇 번인지 앞에 적는다 — 하나만 옮기고 나머지를 빠뜨리면 그때가 '유일한 힘든 때'로 들린다.
  const hardRow = (ko_: string, en: string, hard: readonly PickedMonth[]) =>
    add(
      `${ko_} (모두 ${hard.length}번, 가까운 때부터)`,
      `${en} (${hard.length} in all, nearest first)`,
      hard.map((m) => monthText(m, 'hard', lang)).join(' / ')
    )
  bestRow(
    '앞으로 열두 달, 둘 사이에 가장 좋은 때',
    'next 12 months, best weeks for the two of them',
    p.months
  )
  hardRow(
    '앞으로 열두 달, 둘 사이에 조심할 때',
    'next 12 months, weeks for the two of them to take with care',
    p.months.hard
  )

  const wedding = (year: number) => {
    const w = p.weddings.find((x) => x.year === year)
    if (!w) return
    bestRow(`${year}년에 식 올리기 좋은 때`, `${year}, best weeks for a wedding`, w, true)
    hardRow(`${year}년에 식은 피하면 좋은 때`, `${year}, weeks to avoid for a wedding`, w.hard)
  }
  const free = ko
    ? '더 일찍 결혼해도 괜찮음: 여기 없는 해는 안 되는 해가 아니라 표시가 덜 뚜렷한 해이고, 고르는 것은 두 사람의 몫'
    : 'marrying earlier is fine too: a year not listed here is not forbidden, only less clear, and the choice is theirs'
  if (p.sooner) {
    add(
      '결혼, 가장 좋은 해보다 먼저 오는 해',
      'marriage, a good year that comes sooner',
      `${yearText(table, p.sooner, timeZone, lang)} · ${free}`
    )
    wedding(p.sooner.row.year)
  }
  if (p.strongest.length) {
    // 동점이 셋 이상이면 가까운 두 해만 자세히 적고 나머지는 한마디씩.
    const full = p.strongest.slice(0, 2)
    add(
      '결혼, 가장 좋은 해',
      'marriage, the year with the most good signs',
      `${joinTied(p.strongest, (y) => (full.includes(y) ? yearText(table, y, timeZone, lang) : shortYear(table, y, lang)), lang)} · ${whyStrongest(p, today, lang)}`
    )
    for (const y of p.strongest) wedding(y.row.year)
    if (p.instead) {
      add(
        '결혼, 새로 시작하기에 더 나은 해',
        'marriage, the better year for a new start',
        yearText(table, p.instead, timeZone, lang)
      )
      wedding(p.instead.row.year)
    }
    const picked = [p.sooner, p.instead, ...p.strongest]
    const others = p.years.filter((y) => !picked.includes(y))
    add(
      '결혼, 나머지 해',
      'marriage, the other years',
      [
        ...(others.length ? [others.map((y) => shortYear(table, y, lang)).join(' / ')] : []),
        ...(p.sooner ? [] : [free]),
      ].join(' · ')
    )
  }
  if (!rows.length) return ''

  const saju = !!table.a.period && !!table.b.period
  const unsexed = saju ? WHO.filter((w) => opts.sexUnknown?.[w]) : []
  const years = p.strongest.length
    ? `${p.years[0].row.year}~${p.years[p.years.length - 1].row.year}`
    : ''
  const head = [
    ko
      ? '커플 표의 사실을 코드가 늘 같은 방법으로 세어 고름. 그러기 쉬운 때이지 정해진 일이 아님. [ ]는 근거'
      : 'code counts the facts of the couple tables in the same way every time. these are likelier times, not fixed events. [ ] = the evidence',
    ...(p.months.window
      ? [
          ko
            ? `달은 ${p.months.window} 사이를 봄: 좋은 때는 두 배우자 자리에 충이 없는 달, 조심할 때는 한 자리에라도 충이 있거나 두 자리 모두 약하게 부딪히는 달`
            : `months from ${p.months.window} are looked at: best = no clash on either partner seat, take with care = a clash on one of them or a light one on both`,
        ]
      : []),
    ...(years
      ? [
          ko
            ? `결혼 줄은 결혼할 때를 물을 때만 봄: ${years}년을 커플 연애의 해와 같은 셈으로 봄${saju ? ', 한 해는 2월 초에 시작함' : ''}. 그 뒤의 해는 보지 않았을 뿐임`
            : `marriage rows are only for questions about when to marry: ${years}, counted as in COUPLE LOVE YEARS${saju ? '; a year starts in early February' : ''}. later years were not looked at`,
        ]
      : []),
    ...(unsexed.length
      ? [
          ko
            ? `${unsexed.map((w) => `{${w}}`).join(', ')}: 성별을 알려 주지 않아 배우자 십성은 세지 않음`
            : `${unsexed.map((w) => `{${w}}`).join(', ')}: sex not given, so the partner star is not counted`,
        ]
      : []),
  ].join('. ')
  const text = [
    ko ? '== 계산이 고른 때 ==' : '== PICKED BY THE CALCULATION ==',
    `(${head})`,
    ...rows,
  ].join('\n')
  return explainOnce(text, VOID[lang], VOID_MEANS[lang])
}

// ─── 한 해 한눈에 ────────────────────────────────────────────────────────────────────────

/**
 * 한 해를 통째로 묻는 질문에 달마다 한 줄 — 셈은 위의 달과 같다. 연인으로 읽는 두 어른에게만 부른다.
 * 좋음 = 어느 배우자 자리에도 걸림이 없고 좋은 표시가 있는 달, 조심 = hardMonths, 나머지는 말을 붙이지 않는다.
 */
export function formatCoupleYearGlance(
  view: YearView,
  months: readonly CoupleMonth[],
  na: PeriodNatal,
  nb: PeriodNatal,
  lang: Lang
): string {
  const ko = lang === 'ko'
  const rows = scoreCoupleMonths(months, na, nb)
  if (!rows.length) return ''
  const hard = hardMonths(rows)
  const { best } = pickBestMonths(rows)
  const worst = Math.min(...hard.map((m) => m.score))
  const lowest = hard.filter((m) => m.score === worst)
  const levelOf = (m: PickedMonth) =>
    hard.includes(m)
      ? 'hard'
      : m.score > 0 && (m.trine || hasSign(m.a) || hasSign(m.b))
        ? 'good'
        : 'even'
  const lines = rows.map((m) => {
    const half = { A: m.a, B: m.b }
    const level = levelOf(m)
    const mark =
      best.includes(m) && best.length <= GLANCE_TOP_MAX
        ? GLANCE_TOP
        : lowest.includes(m) && lowest.length <= GLANCE_TOP_MAX
          ? GLANCE_LOW
          : null
    const good = perPerson(
      forEach((w) => goodFor(half[w].love.filter((s) => s !== 'shake').slice(0, 1), lang)),
      lang
    )
    const care = perPerson(
      forEach((w) => careOf(half[w], lang, 'month', 1)),
      lang
    )
    const said = [
      ...(level === 'hard' ? care : [...good, ...(good.length ? but(care, lang) : care)]),
      ...(m.a.isVoid && m.b.isVoid ? [VOID[lang]] : []),
    ].join(' · ')
    const marked =
      level === 'even' ? '' : `${GLANCE_LEVEL[level][lang]}${mark ? ` (${mark[lang]})` : ''}`
    return `- ${m.from}~${m.through}: ${[marked, said].filter(Boolean).join('. ') || GLANCE_NONE[lang]}`
  })
  const head = ko
    ? `${viewName(view, lang)}, 둘 사이를 달마다 한 줄. 좋음 = 좋은 표시가 있고 두 배우자 자리에 걸림이 없음, 조심 = 한 자리에라도 충이 있거나 두 자리 모두 약하게 부딪힘, 말이 없으면 어느 쪽도 아님. 그러기 쉬운 때이지 정해진 일이 아님`
    : `${viewName(view, lang)}, the two of them, one row per month. good = good signs and nothing against either partner seat, take care = a clash on one of them or a light one on both, no word = neither. Likelier times, not fixed events`
  return [glanceTitle(lang, head), ...lines].join('\n')
}

// ─── 이름 ─────────────────────────────────────────────────────────────────────────────

/** 줄마다 되풀이되므로 이보다 긴 이름은 A · B 로 적는다. */
const NAME_MAX = 40

/**
 * 캐시에서 꺼낸 글의 이름 자리를 채운다 — 한국어는 '하은 님'(라우트의 호출자 줄과 같은 띄어쓰기),
 * 영어는 이름 그대로. 이름이 없거나 너무 길거나 두 사람의 이름이 같으면 표와 같은 A · B 로 적는다.
 */
export function withCoupleNames(
  text: string,
  names: readonly [string | null | undefined, string | null | undefined],
  lang: Lang
): string {
  const [a, b] = names.map((n) => (n ?? '').replace(/\s+/g, ' ').trim())
  const label = (who: Who, name: string) => {
    if (!name || name.length > NAME_MAX || a === b) return who
    return lang === 'ko' && !name.endsWith('님') ? `${name} 님` : name
  }
  const label_ = { A: label('A', a), B: label('B', b) }
  return text.replace(/\{([AB])\}/g, (_, who: Who) => label_[who])
}
