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
 *   - 힘든 달: 배우자 자리 하나가 충이거나 둘 다 약하게 부딪히는 달 가운데 가장 낮은 둘.
 *   - 기다리지 않을 때 고를 해: 가장 좋은 해보다 먼저 오는 해 가운데 가장 가까운 해. 두 사람 모두에게 신호가 있고
 *     배우자 자리의 충이 없는 해부터 본다. 두 사람 모두 공망인 해는 넘긴다. 결혼식도 같다(둘 다 공망인 달은 뺀다).
 *   - 가장 좋은 해가 두 사람 모두 공망이고 그 앞에 고를 해가 없으면, 공망이 아닌 다음으로 좋은 해를 하나 더 적는다.
 *   - 점수가 같으면 동점이라고 적고, 가까운 때를 앞에 적는다.
 *
 * 말: 그 신호가 있는 사람에게만 적고, 일어날 일로 장담하지 않는다('…에 좋음', '…하기 쉬움'). 공망인 때는 세되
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
import { addDaysYmd } from '@/lib/destiny/fullDate'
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
  /** 일간의 충. */
  self: boolean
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
  const love = loveSignsOf(n, stem, branch, rels)
  const point = (el: string) => ROLE_POINT[n.roles?.[el] ?? 'neither']
  return {
    love,
    seat,
    self,
    isVoid: rels.some((r) => r.kind === '공망'),
    score:
      loveYearScore(love) -
      (seat === 'clash' ? 3 : seat === 'light' ? 0.5 : 0) -
      (self ? 1 : 0) +
      point(STEM_ELEMENT_KO[stem]) +
      point(BRANCH_ELEMENT_KO[branch]),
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

export function bestMonths(months: readonly PickedMonth[]): PickedMonth[] {
  const calm = months.filter((m) => m.a.seat !== 'clash' && m.b.seat !== 'clash' && m.score > 0)
  const both = calm.filter((m) => m.trine || (hasSign(m.a) && hasSign(m.b)))
  return leaders(both.length ? both : calm.filter((m) => hasSign(m.a) || hasSign(m.b)), 1, 1)
}

/** 두 배우자 자리를 함께 본다 — 한쪽만 보면 둘 다 약하게 부딪히는 달이 빠진다. */
export function hardMonths(months: readonly PickedMonth[]): PickedMonth[] {
  const rough = months.filter(
    ({ a, b }) => a.seat === 'clash' || b.seat === 'clash' || (!!a.seat && !!b.seat)
  )
  return leaders(rough, 2, -1)
}

export interface CoupleYearPick extends RankedCoupleYear {
  voidA: boolean
  voidB: boolean
}

export interface CouplePicks {
  /** 오늘 뒤에 시작하는 열두 달 — 사주가 있을 때만(window = 살펴본 구간). */
  months: { window: string; best: PickedMonth[]; hard: PickedMonth[] }
  /** 결혼 — 살펴본 해(가까운 해부터). */
  years: CoupleYearPick[]
  /** 점수가 가장 높은 해(동점이면 여럿). 순위에 들 만한 해가 없으면 빈 배열. */
  strongest: CoupleYearPick[]
  /** 기다리지 않을 때 고를 해. */
  sooner: CoupleYearPick | null
  /** 가장 좋은 해가 두 사람 모두 공망이고 sooner 도 없을 때, 공망이 아닌 다음으로 좋은 해. */
  instead: CoupleYearPick | null
  /** 두 해까지, 그 해 안에서 결혼식에 좋은 때와 피할 때. */
  weddings: Array<{ year: number; best: PickedMonth[]; hard: PickedMonth[] }>
}

/** 성별을 모르는 사람 — 배우자 십성은 성별로 정해지므로 세지 않는다. */
export interface CouplePickOptions {
  sexUnknown?: Partial<Record<Who, boolean>>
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

export function pickCoupleTimes(
  table: CoupleYears,
  today: string,
  timeZone: string,
  opts: CouplePickOptions = {}
): CouplePicks {
  const t = withoutPartnerStar(table, opts.sexUnknown)
  const [na, nb] = [t.a.period, t.b.period]
  const ahead = (rows: readonly CoupleMonth[]) =>
    na && nb
      ? scoreCoupleMonths(
          rows.filter((m) => m.from > today),
          na,
          nb
        )
      : []
  const next = ahead(buildCoupleMonths(today, timeZone))

  const isVoid = (n: PeriodNatal | undefined, branch?: string) =>
    !!n && !!branch && n.voidBranches.includes(branch)
  const years = scoreCoupleLoveYears(t, today).map(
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
    const months = ahead(na && nb ? sajuYearMonths(row.year, timeZone) : [])
    const best = bestMonths(months.filter((m) => !(m.a.isVoid && m.b.isVoid)))
    const hard = hardMonths(months)
    return best.length || hard.length ? [{ year: row.year, best, hard }] : []
  })
  return {
    months: {
      window: next.length ? `${next[0].from}~${next[next.length - 1].through}` : '',
      best: bestMonths(next),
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
  ko: '세워 둔 계획이 바뀌기 쉬움',
  en: 'personal plans are more likely to change',
}
const VOID: Words = {
  ko: '시작보다 준비와 마무리',
  en: 'for preparing and finishing, not for starting',
}

/** 한 사람의 그해 점수 → 말. 점수는 그 사람의 신호 무게(loveYears). */
const YEAR_LEVEL: readonly Words[] = [
  { ko: '결혼 쪽 표시 없음', en: 'no sign for marriage' },
  { ko: '가볍게 좋은 해', en: 'a light good sign' },
  { ko: '좋은 해', en: 'a good year' },
  { ko: '가장 좋은 쪽', en: 'among the strongest' },
]
const NOT_KNOWN: Words = {
  ko: '출생 시각과 장소를 알아야 함',
  en: 'not known without the birth time and place',
}

/** [근거]의 이름 — 신호는 표에 적히는 이름 그대로. */
const EVIDENCE = {
  light: { ko: '일지에 약한 부딪힘', en: 'seat lightly opposed' },
  self: { ko: '일간 충', en: 'day stem clash' },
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

const MONTH_EN =
  'January February March April May June July August September October November December'.split(' ')

/** 구간 안의 토요일 — '토요일 3월 6·13·20·27일, 4월 3일' / 'Saturdays March 6, 13, 20, 27, April 3'. */
export function saturdaysText(from: string, through: string, lang: Lang): string {
  const byMonth = new Map<number, number[]>()
  for (let d = from; d <= through; d = addDaysYmd(d, 1))
    if (new Date(`${d}T00:00:00Z`).getUTCDay() === 6) {
      const month = Number(d.slice(5, 7))
      byMonth.set(month, [...(byMonth.get(month) ?? []), Number(d.slice(8, 10))])
    }
  const list = [...byMonth].map(([m, days]) =>
    lang === 'ko' ? `${m}월 ${days.join('·')}일` : `${MONTH_EN[m - 1]} ${days.join(', ')}`
  )
  return list.length ? `${lang === 'ko' ? '토요일' : 'Saturdays'} ${list.join(', ')}` : ''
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
    forEach((w) =>
      [
        ...(half[w].seat === 'clash' ? [SEAT_CLASH[lang]] : []),
        ...(half[w].seat === 'light' ? [SEAT_LIGHT[lang]] : []),
        ...(half[w].self ? [SELF_CLASH[lang]] : []),
      ].join(', ')
    ),
    lang
  )
  const isVoid = perPerson(
    forEach((w) => (half[w].isVoid ? VOID[lang] : '')),
    lang
  )
  const why = [
    ...WHO.flatMap((w) => {
      const h = half[w]
      const names = [
        ...h.love.map((s) => LOVE_YEAR_SIGN_WORD[s][lang]),
        ...(h.seat === 'light' ? [EVIDENCE.light[lang]] : []),
        ...(h.self ? [EVIDENCE.self[lang]] : []),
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
  return {
    A: { signs: y.a, age: y.row.a.age, isVoid: y.voidA, known: knowable(t.a) },
    B: { signs: y.b, age: y.row.b.age, isVoid: y.voidB, known: knowable(t.b) },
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
        forEach((w) => (half[w].signs.includes('shake') ? SEAT_CLASH[lang] : '')),
        lang
      ),
      lang
    ),
    ...perPerson(
      forEach((w) => (half[w].isVoid ? VOID[lang] : '')),
      lang
    ),
  ]
  const why = [
    ...WHO.flatMap((w) => {
      const names = [
        ...half[w].signs.map((s) => LOVE_YEAR_SIGN_WORD[s][lang]),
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
function whyStrongest(p: CouplePicks, lang: Lang): string {
  const ko = lang === 'ko'
  const [first, second] = p.strongest
  const least = (y: CoupleYearPick) => Math.min(loveYearScore(y.a), loveYearScore(y.b))
  const only = (min: number) =>
    !second && least(first) >= min && p.years.filter((y) => least(y) >= min).length === 1
  if (only(3))
    return ko
      ? '이유: 살펴본 해 가운데 두 사람 모두에게 가장 좋은 쪽인 해는 이 해뿐'
      : 'why: the only year looked at that is among the strongest for both'
  if (only(1))
    return ko
      ? '이유: 살펴본 해 가운데 두 사람 모두에게 좋은 표시가 있는 해는 이 해뿐'
      : 'why: the only year looked at with a good sign for both'
  return ko
    ? '이유: 두 사람의 좋은 표시를 더하면 살펴본 해 가운데 가장 많음'
    : 'why: their good signs together count the most of all the years looked at'
}

/**
 * '== 계산이 고른 때 ==' — 가까운 때부터: 앞으로 열두 달, 기다리지 않을 때 고를 해, 가장 좋은 해, 나머지 해.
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
  const month = (kind: 'best' | 'hard', saturdays = false) => {
    return (m: PickedMonth) => monthText(m, kind, lang, { saturdays })
  }
  add(
    '앞으로 열두 달, 둘 사이에 가장 좋은 때',
    'next 12 months, best weeks for the two of them',
    joinTied(p.months.best, month('best'), lang)
  )
  add(
    '앞으로 열두 달, 둘 사이에 힘든 때',
    'next 12 months, hard weeks for the two of them',
    joinTied(p.months.hard, month('hard'), lang)
  )

  const wedding = (year: number) => {
    const w = p.weddings.find((x) => x.year === year)
    if (!w) return
    add(
      `${year}년에 식 올리기 좋은 때`,
      `${year}, best weeks for a wedding`,
      joinTied(w.best, month('best', true), lang)
    )
    add(
      `${year}년에 식 올리기 힘든 때`,
      `${year}, hard weeks for a wedding`,
      joinTied(w.hard, month('hard'), lang)
    )
  }
  const free = ko
    ? '여기 없는 해도 안 된다는 뜻은 아니고 고르는 것은 두 사람의 몫'
    : 'a year not listed here is not forbidden, the choice is theirs'
  if (p.sooner) {
    add(
      '결혼, 기다리지 않을 때 고를 해',
      'marriage, the year if they do not want to wait',
      `${yearText(table, p.sooner, timeZone, lang)} · ${free}`
    )
    wedding(p.sooner.row.year)
  }
  if (p.strongest.length) {
    // 동점이 셋 이상이면 가까운 두 해만 자세히 적고 나머지는 한마디씩.
    const full = p.strongest.slice(0, 2)
    add(
      '결혼, 가장 좋은 해',
      'marriage, the strongest year',
      `${joinTied(p.strongest, (y) => (full.includes(y) ? yearText(table, y, timeZone, lang) : shortYear(table, y, lang)), lang)} · ${whyStrongest(p, lang)}`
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
      ? '커플 표의 사실을 코드가 세어 고름. 한 줄에 여럿이면 더 뚜렷한 때부터이고, [ ]는 근거'
      : 'counted in code from the facts of the couple tables. when a row names several, the clearest comes first; [ ] = the evidence',
    ...(p.months.window
      ? [
          ko
            ? `달은 ${p.months.window}을 보았고, 두 사람의 연애 신호와 돕는 오행은 더하고 배우자 자리와 일간의 부딪힘과 짐이 되는 오행은 뺌. 좋은 때는 두 배우자 자리에 충이 없는 달이고 두 사람 모두에게 신호가 있는 달이 먼저, 힘든 때는 한 자리에 충이 있거나 두 자리 모두 약하게 부딪히는 달`
            : `months: ${p.months.window}, the love signs of both and helping elements added, clashes on the partner seats and day stems and burdening elements taken off. best = no clash on either partner seat, months with a sign for both first; hard = a clash on one seat or a light one on both`,
        ]
      : []),
    ...(years
      ? [
          ko
            ? `결혼 줄은 결혼할 때를 물을 때만 봄: ${years}년을 커플 연애의 해와 같은 셈으로 보았고${saju ? ', 한 해는 2월 초에 시작함' : ''}. 그 뒤의 해는 보지 않았을 뿐 나쁘다는 뜻이 아님`
            : `marriage rows are only for questions about when to marry: ${years}, counted as in COUPLE LOVE YEARS${saju ? '; a year starts in early February' : ''}. later years were not looked at, which does not make them bad`,
        ]
      : []),
    ...(p.sooner
      ? [
          ko
            ? `기다리지 않을 때 고를 해는 가장 좋은 해보다 먼저 오는 가까운 해: 두 사람 모두에게 신호가 있${saju ? '고 일지 충이 없는 해가 먼저이고 둘 다 공망인 해는 넘김' : '는 해가 먼저'}`
            : `the year if they do not want to wait = the nearest one before the strongest: a year with a sign for both${saju ? ' and no seat clash first, never one that is void for both' : ' first'}`,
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
  return [
    ko ? '== 계산이 고른 때 ==' : '== PICKED BY THE CALCULATION ==',
    `(${head})`,
    ...rows,
  ].join('\n')
}

// ─── 이름 ─────────────────────────────────────────────────────────────────────────────

/** 줄마다 되풀이되므로 이보다 긴 이름은 A · B 로 적는다. */
const NAME_MAX = 40

/**
 * 캐시에서 꺼낸 글의 이름 자리를 채운다 — 한국어는 '하은님', 영어는 이름 그대로. 이름이 없거나 너무 길거나 두
 * 사람의 이름이 같으면 표와 같은 A · B 로 적는다.
 */
export function withCoupleNames(
  text: string,
  names: readonly [string | null | undefined, string | null | undefined],
  lang: Lang
): string {
  const [a, b] = names.map((n) => (n ?? '').replace(/\s+/g, ' ').trim())
  const label = (who: Who, name: string) => {
    if (!name || name.length > NAME_MAX || a === b) return who
    return lang === 'ko' && !name.endsWith('님') ? `${name}님` : name
  }
  const label_ = { A: label('A', a), B: label('B', b) }
  return text.replace(/\{([AB])\}/g, (_, who: Who) => label_[who])
}
