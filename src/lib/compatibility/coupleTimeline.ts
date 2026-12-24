/**
 * 커플 시기표 — 두 사람의 해·달마다 *계산된 사실*을 한 줄에 나란히 적는다(순수, 시계 없음 — now·today
 * 주입).
 *
 *   한 줄 = 간지 | A 의 칸 | B 의 칸 | (있을 때만) 두 일지에 함께 하는 일
 *   '2027 丁未 | A 37 (Direct Officer/Direct Resource): Fire burdening/Earth rival · 未午 union year
 *    · partner star · J12→1 S8 | B 39 (…): …'
 *
 * 한 사람의 칸은 운명 상담 데이터와 같은 모양이다(periodFacts): 십성 · 그 시기의 오행과 그 사람 차트에서의
 * 역할 · 그 사람 원국 관계 · 연애 신호 · 그 사람 차트의 느린 행성(해: 목성·토성이 지나는 하우스와 생애
 * 마디, 달: 그달에 정확해지는 목성~명왕성의 각). 해와 달은 두 사람에게 같은 간지라, 그 시기가 상대의
 * 일주에 하는 일은 상대 칸의 '일' 관계다. 대운은 저마다 달라서 상대 일주와의 관계를 따로 적는다.
 *
 *   - COUPLE YEARS(stable): 표에 걸친 두 사람의 대운 + 10년 전 ~ 30년 뒤 해마다 + 찾아보기 줄.
 *   - COUPLE LOVE YEARS(stable, 연인 사이만): 앞으로 6년을 두 사람의 연애 신호를 더해 코드가 매긴 해
 *     (loveYears 와 같은 무게) — '언제 결혼할까'에 물을 때마다 다른 해를 대지 않게.
 *   - COUPLE MONTHS(timing): 지금 달 + 다음 12개월.
 *   - COUPLE YEAR DETAIL(턴마다): 질문이 짚은 해의 달.
 *   - COUPLE MONTH DAYS(턴마다): 질문이 짚은 달의 날(운명 상담사의 MONTH DAYS 와 같은 계산).
 *
 * 좋다·나쁘다는 판정은 싣지 않는다. 예전의 태그(둘다-·무난 …)와 '가장 예민한 때' 요약은 합과 충을 더하고
 * 뺀 값이라 그 시기가 두 사람에게 필요한 오행을 가져오는지를 보지 않았다 — 저울질은 상담 모델이 프롬프트의
 * 순서대로 한다. 찾아보기 줄은 사실만 다시 묶는다(용신·기신 오행이 들어오는 때, 일지가 충·합하는 때, 두
 * 사람이 겹치는 때) — 긴 표에서 두 달을 놓친 적이 있어서다.
 */
import type { SajuFacts } from '@/lib/destiny/sajuFacts'
import {
  buildLifeMap,
  houseNote,
  housesText,
  milestoneName,
  type LifeMap,
  type LifeMapPerson,
  type LifeYear,
} from '@/lib/destiny/lifeMap'
import {
  ELEMENT_ROLE_WORD,
  briefRelations,
  formatPeriodFacts,
  loveSignsOf,
  periodLegendLines,
  periodNatalOf,
  periodRelations,
  type ElementRole,
  type PeriodNatal,
} from '@/lib/destiny/periodFacts'
import {
  LOVE_YEAR_MIN_SCORE,
  LOVE_YEAR_SIGN_WORD,
  LOVE_YEAR_WEIGHT,
  loveYearPool,
  loveYearScore,
  loveYearSigns,
  rankByScore,
  type LoveYearSign,
} from '@/lib/destiny/loveYears'
import { formatRelationTokens, tenGodsPair } from '@/lib/destiny/relationTokens'
import { monthTimelineWindows } from '@/lib/destiny/monthTimeline'
import { skyTargetLabel } from '@/lib/destiny/counselorTiming'
import { timingLabels } from '@/lib/destiny/astroSlim'
import { addDaysYmd, dayStartUtcMs, weekdayOf } from '@/lib/destiny/fullDate'
import {
  commonEvents,
  contactEvents,
  daysOfMonth,
  dayTag,
  eventsOn,
  pillarsOfMonth,
} from '@/lib/destiny/monthDays'
import type { NamedMonth } from '@/lib/destiny/lifeYearQuery'
import {
  findExacts,
  keyTargets,
  SLOW_PLANETS,
  type ExactHit,
  type NatalSkySide,
} from '@/lib/destiny/skyScan'
import type { Chart } from '@/lib/astrology/foundation/types'
import { monthWindows, yearWindows } from '@/lib/calendar-engine/periodPillars'
import { BRANCH_ELEMENT_KO, ELEMENT_KO_TO_EN, STEM_ELEMENT_KO } from '@/lib/saju/constants'
import { BRANCH_CHUNG, BRANCH_HAP, TRI_HAP } from './sajuSynastryData'

type Lang = 'ko' | 'en'
type Who = 'A' | 'B'

// ─── 재료 ──────────────────────────────────────────────────────────────────────────────

/** 한 사람 쪽 사주 재료 — 호출자가 이미 모은 facts. */
export interface CoupleSajuSide {
  facts: SajuFacts
  gender: 'male' | 'female'
}

export const coupleNatalOf = (s: CoupleSajuSide): PeriodNatal => periodNatalOf(s.facts, s.gender)

/** 한 시기의 간지 — 점성만이면 달력 해·달이라 간지가 없다. */
export interface CouplePillar {
  stem?: string
  branch?: string
}

export interface CoupleYear extends CouplePillar {
  /** 사주 해(입춘~), 점성만이면 달력 해. */
  year: number
  a: LifeYear
  b: LifeYear
}

export interface CoupleYears {
  a: LifeMap
  b: LifeMap
  rows: CoupleYear[]
}

export interface CoupleMonth extends CouplePillar {
  /** 절입 시작일(보는 사람 tz 민용 날짜), 점성만이면 그달 1일. */
  from: string
  /** 마지막 날(포함). */
  through: string
}

export interface CoupleYearsInput {
  /** chart = 이미 계산한 본명 차트(있으면 다시 계산하지 않는다). */
  a: LifeMapPerson & { chart?: Chart }
  b: LifeMapPerson & { chart?: Chart }
  now: Date
  sources: { saju: boolean; astro: boolean }
  yearsBack?: number
  yearsAhead?: number
}

const sidesOf = (t: CoupleYears): ReadonlyArray<readonly [Who, LifeMap]> => [
  ['A', t.a],
  ['B', t.b],
]

/**
 * 해마다 — 두 사람의 평생 지도(buildLifeMap 그대로)를 같은 해끼리 맞댄다. 점성만이고 한쪽의 하우스를 못
 * 실으면(출생 시각·장소 미상) 그쪽 칸은 나이와 생애 마디만 남는다.
 */
export async function buildCoupleYears(input: CoupleYearsInput): Promise<CoupleYears> {
  const mapOf = ({ chart, ...person }: CoupleYearsInput['a']) =>
    buildLifeMap(person, {
      now: input.now,
      sources: input.sources,
      yearsBack: input.yearsBack ?? 10,
      yearsAhead: input.yearsAhead ?? 30,
      chart,
    })
  const [a, b] = await Promise.all([mapOf(input.a), mapOf(input.b)])
  const byA = new Map(a.years.map((y) => [y.year, y]))
  const byB = new Map(b.years.map((y) => [y.year, y]))
  const blank = (person: LifeMapPerson, year: number): LifeYear => ({
    year,
    age: year - Number(person.birthDate.slice(0, 4)),
    from: `${year}-01-01`,
    through: `${year}-12-31`,
  })
  const saju = !!a.period && !!b.period
  const years = saju
    ? [...byA.keys()].filter((y) => byB.has(y))
    : [...new Set([...byA.keys(), ...byB.keys()])]
  const rows = years
    .sort((x, y) => x - y)
    .map((year): CoupleYear => {
      const ya = byA.get(year) ?? blank(input.a, year)
      const yb = byB.get(year) ?? blank(input.b, year)
      return { year, stem: ya.stem, branch: ya.branch, a: ya, b: yb }
    })
    // 두 사람이 다 태어난 해부터.
    .filter((r) => r.a.age >= 0 && r.b.age >= 0)
  return { a, b, rows }
}

/** 점성 재료가 일부 빠진 채 만들어졌나(천체력 오류) — 캐시를 짧게 둘지 정한다. */
export const coupleYearsDegraded = (t: CoupleYears): boolean =>
  sidesOf(t).some(
    ([, m]) => m.sources.astro && (m.houses === 'unavailable' || !m.milestones.length)
  )

type Window = { startDate: string; endDate: string; stem: string; branch: string }
const toMonth = (w: Window): CoupleMonth => ({
  from: w.startDate,
  through: w.endDate,
  stem: w.stem,
  branch: w.branch,
})

/**
 * 지금 달 + 다음 12개월 — 늘 13줄(오늘이 절입 날이어도 12번째 다음 달까지 싣는다; 그래서 창을
 * 넉넉히 400일로 잡고 앞 13개만).
 */
export const buildCoupleMonths = (today: string, timeZone: string): CoupleMonth[] =>
  monthTimelineWindows(today, timeZone, 400).slice(0, 13).map(toMonth)

/** 그해(달력 해)에 시작하는 월주 12줄 — 질문이 짚은 해. */
export const buildCoupleYearMonths = (year: number, timeZone: string): CoupleMonth[] =>
  monthWindows({ start: `${year}-01-01`, end: `${year}-12-31` }, timeZone)
    .filter((w) => w.startDate.slice(0, 4) === String(year))
    .sort((x, y) => x.startDate.localeCompare(y.startDate))
    .map(toMonth)

/** 그해 달력 달 12줄 — 점성만일 때(월주가 없다). */
export const calendarMonthsOf = (year: number): CoupleMonth[] =>
  Array.from({ length: 12 }, (_, i) => {
    const mm = String(i + 1).padStart(2, '0')
    const last = new Date(Date.UTC(year, i + 1, 0)).getUTCDate()
    return { from: `${year}-${mm}-01`, through: `${year}-${mm}-${last}` }
  })

/** 그해에 시작하는 달이 모두 커플 달마다(지금 달 + 12개월)에 이미 있나 — 있으면 그해 달마다를 또 싣지 않는다. */
export function coupleMonthsCover(year: number, today: string, timeZone: string): boolean {
  const shown = new Set(buildCoupleMonths(today, timeZone).map((m) => m.from))
  const months = buildCoupleYearMonths(year, timeZone)
  return months.length > 0 && months.every((m) => shown.has(m.from))
}

/**
 * 달 줄들이 덮는 구간에서 느린 행성이 그 사람의 본명 점과 정확한 각을 이루는 순간 — == 시기 ==의 느린
 * 정확각과 같은 스캔(skyScan.findExacts), 날짜는 timeZone 의 민용 날짜. 한 번에 370일까지만 볼 수 있어
 * 1년씩 끊어 잇는다.
 */
export function slowExactsIn(
  side: NatalSkySide,
  rows: readonly CoupleMonth[],
  timeZone: string
): ExactHit[] {
  if (!rows.length) return []
  const targets = keyTargets(side)
  const end = addDaysYmd(rows[rows.length - 1].through, 1)
  const out: ExactHit[] = []
  for (let from = rows[0].from; from < end; from = addDaysYmd(from, 365)) {
    const next = addDaysYmd(from, 365)
    const [t0, t1] = [from, next < end ? next : end].map((d) => dayStartUtcMs(d, timeZone))
    for (const body of SLOW_PLANETS) out.push(...findExacts(body, targets, t0, t1, timeZone))
  }
  return out
}

// ─── 한 칸 ─────────────────────────────────────────────────────────────────────────────

/** 두 일지에 그 시기의 지지가 함께 하는 일 — 한 사람의 칸만으로는 보이지 않는 사실 둘. */
export type PairHit =
  /** 두 일지와 삼합을 이룸. */
  | { kind: 'trine'; branches: string; element: string }
  /** 육합으로 묶인 두 일지(tie) 중 하나를 충(clash = 그 시기 지지 + 맞은 일지). */
  | { kind: 'tieClash'; clash: string; tie: string }

export function pairHits(branch: string, dayA: string, dayB: string): PairHit[] {
  const out: PairHit[] = []
  const trio = new Set([branch, dayA, dayB])
  const full =
    trio.size === 3 ? TRI_HAP.find((t) => t.branches.every((x) => trio.has(x))) : undefined
  if (full) out.push({ kind: 'trine', branches: full.branches.join(''), element: full.element })
  if (BRANCH_HAP[dayA]?.other === dayB) {
    const seat = [dayA, dayB].find((d) => BRANCH_CHUNG[branch] === d)
    if (seat) out.push({ kind: 'tieClash', clash: `${branch}${seat}`, tie: `${dayA}${dayB}` })
  }
  return out
}

function pairText(branch: string | undefined, a: PeriodNatal, b: PeriodNatal, lang: Lang): string {
  if (!branch) return ''
  const hits = pairHits(branch, a.dayBranch, b.dayBranch).map((h) => {
    if (h.kind === 'trine')
      return lang === 'ko'
        ? `${h.branches} 삼합(${h.element})`
        : `${h.branches} trine (${ELEMENT_KO_TO_EN[h.element] ?? h.element})`
    return lang === 'ko'
      ? `${h.tie} 육합에 ${h.clash} 충`
      : `${h.clash} clash on the ${h.tie} union`
  })
  return hits.length ? `${lang === 'ko' ? '두 일지' : 'pair'}: ${hits.join(' · ')}` : ''
}

/**
 * 한 사람의 대운이 상대의 일주와 맺는 관계 — 'to B 丑酉 half-trine day'. 없으면 ''.
 * 상대 원국의 다른 지지와 함께 일지까지 삼합을 다 이루면 반합 대신 삼합이 온다. 삼합은 기둥마다 한 건씩이라
 * 나머지 기둥의 것도 함께 적어야 세 글자가 선다('to B 酉丑巳 trine year,day (Metal)').
 */
function onPartnerDay(p: CouplePillar, who: Who, partner: PeriodNatal, lang: Lang): string {
  if (!p.stem || !p.branch) return ''
  const all = periodRelations(partner, p.stem, p.branch)
  const trine = all.some((r) => r.kind === '지지삼합' && r.natalPillar === 'day')
  const rels = all.filter((r) =>
    r.kind === '지지삼합' ? trine : r.natalPillar === 'day' && r.kind !== '공망'
  )
  const toks = formatRelationTokens(briefRelations(rels), lang, partner.includeHour)
  if (!toks.length) return ''
  return `${lang === 'ko' ? `${who}에게` : `to ${who}`} ${toks.join(', ')}`
}

/** 한 사람의 칸 — 'A 37 (십성): 그 시기의 오행 · 관계 · 연애 신호 · 느린 행성'. */
function halfText(
  who: Who,
  n: PeriodNatal | null | undefined,
  p: CouplePillar,
  lang: Lang,
  o: { age?: string; love: boolean; wordsOnly?: boolean; tail?: readonly string[] }
): string {
  const head = [who, o.age].filter(Boolean).join(' ')
  const tail = (o.tail ?? []).filter(Boolean)
  if (!n || !p.stem || !p.branch) return tail.length ? `${head}: ${tail.join(' · ')}` : head
  const facts = formatPeriodFacts(n, p.stem, p.branch, lang, {
    brief: true,
    love: o.love,
    wordsOnly: o.wordsOnly,
  })
  const gods = tenGodsPair(n.dayStem, p.stem, p.branch, lang)
  return `${head} (${gods}): ${[facts, ...tail].join(' · ')}`
}

const joinCells = (cells: readonly string[]) => cells.filter(Boolean).join(' | ')

// ─── 느린 행성(달 줄) ──────────────────────────────────────────────────────────────────────

/** 그달에 정확해지는 느린 행성의 각 — 'planets Saturn [square] Venus 2028-04-30 R'. */
export function skyText(
  hits: readonly ExactHit[] | undefined,
  m: Pick<CoupleMonth, 'from' | 'through'>,
  lang: Lang
): string {
  const items = (hits ?? [])
    .filter((h) => m.from <= h.ymd && h.ymd <= m.through)
    .sort((x, y) => x.instantMs - y.instantMs)
    .map((h) => {
      const what = skyTargetLabel(h.target, h.varies, h.aspect, lang)
      return `${timingLabels.point(h.body, lang)} ${what} ${h.ymd}${h.retro ? ' R' : ''}`
    })
  return items.length ? `${lang === 'ko' ? '행성' : 'planets'} ${items.join(', ')}` : ''
}

// ─── 찾아보기 줄 — 사실만 다시 묶는다 ───────────────────────────────────────────────────────

/** 이어진 칸 묶기 — 조건이 이어지면 한 구간. */
function runs<T>(rows: readonly T[], hit: (r: T) => boolean): T[][] {
  const out: T[][] = []
  let cur: T[] = []
  for (const r of rows) {
    if (hit(r)) cur.push(r)
    else if (cur.length) {
      out.push(cur)
      cur = []
    }
  }
  if (cur.length) out.push(cur)
  return out
}

type Hit = (n: PeriodNatal, stem: string, branch: string) => boolean
const brings =
  (role: ElementRole): Hit =>
  (n, stem, branch) =>
    n.roles?.[STEM_ELEMENT_KO[stem]] === role || n.roles?.[BRANCH_ELEMENT_KO[branch]] === role
const seat =
  (sign: 'tie' | 'shake'): Hit =>
  (n, stem, branch) =>
    loveSignsOf(n, stem, branch, periodRelations(n, stem, branch)).includes(sign)

const INDEX: ReadonlyArray<{ en: string; ko: string; hit: Hit; role?: ElementRole }> = [
  {
    en: 'with the balancing element (anything opposed in that stretch is in its row)',
    ko: '용신 오행이 든 때(그 안의 부딪힘은 그 줄에)',
    hit: brings('balancing'),
    role: 'balancing',
  },
  {
    en: 'with the burdening element',
    ko: '기신 오행이 든 때',
    hit: brings('burdening'),
    role: 'burdening',
  },
  { en: 'day branch joined (union or trine)', ko: '일지가 합(육합·삼합)', hit: seat('tie') },
  { en: 'day branch clashed', ko: '일지가 충', hit: seat('shake') },
]

/**
 * 표 아래 찾아보기 — 사실마다 A 의 때 · B 의 때 · 둘이 겹치는 때. 아무에게도 없는 사실은 줄을 만들지
 * 않고, 한 사람에게만 없으면 '없음'이라 적는다(지어내지 않게). 기신이 아예 없는 차트도 있다 — 그냥 '없음'이면
 * 그 사람에겐 힘든 때가 없다고 읽히므로 까닭을 붙인다.
 */
function indexLines<T extends CouplePillar>(
  rows: readonly T[],
  span: (g: readonly T[]) => string,
  a: PeriodNatal,
  b: PeriodNatal,
  lang: Lang
): string[] {
  const ko = lang === 'ko'
  return INDEX.flatMap(({ hit, role, ...name }) => {
    const on = (n: PeriodNatal) => (r: T) => !!r.stem && !!r.branch && hit(n, r.stem, r.branch)
    const list = (test: (r: T) => boolean) => runs(rows, test).map(span).join(', ')
    const la = list(on(a))
    const lb = list(on(b))
    if (!la && !lb) return []
    const none = (n: PeriodNatal) => {
      if (!role || Object.values(n.roles ?? {}).includes(role)) return ko ? '없음' : 'none'
      const word = ELEMENT_ROLE_WORD[role][lang]
      return ko ? `없음(이 차트엔 ${word}이 없음)` : `none (this chart has no ${word} element)`
    }
    const two = list((r) => on(a)(r) && on(b)(r))
    const both = two ? ` · ${ko ? '둘 다' : 'both'} ${two}` : ''
    return [
      `${ko ? '한눈에' : 'at a glance'} · ${name[lang]}: A ${la || none(a)} · B ${lb || none(b)}${both}`,
    ]
  })
}

// ─── COUPLE YEARS ──────────────────────────────────────────────────────────────────────

export interface CoupleFormatOptions {
  /** 연애 신호를 싣나 — 연인·부부 같은 사이만(친구·가족·동료에겐 뜻이 없다). */
  love: boolean
}

const yearSpan = (g: ReadonlyArray<{ year: number }>) =>
  g.length === 1 ? `${g[0].year}` : `${g[0].year}~${g[g.length - 1].year}`

/** 그해에 정확해지는 생애 마디 — 'first Saturn return 2022-01-21'. */
const milestonesIn = (map: LifeMap, y: LifeYear, lang: Lang): string[] =>
  map.milestones
    .filter((m) => y.from <= m.exact && m.exact <= y.through)
    .map((m) => `${milestoneName(m, lang)} ${m.exact}`)

function yearRow(t: CoupleYears, r: CoupleYear, lang: Lang, o: CoupleFormatOptions): string {
  const half = (who: Who, map: LifeMap, y: LifeYear) =>
    halfText(who, map.period, r, lang, {
      age: lang === 'ko' ? `${y.age}세` : `${y.age}`,
      love: o.love,
      wordsOnly: true,
      tail: [housesText(y, lang), ...milestonesIn(map, y, lang)],
    })
  const pair = t.a.period && t.b.period ? pairText(r.branch, t.a.period, t.b.period, lang) : ''
  const name = r.stem && r.branch ? `${r.year} ${r.stem}${r.branch}` : `${r.year}`
  return joinCells([name, half('A', t.a, r.a), half('B', t.b, r.b), pair])
}

/** 하우스를 못 실은 사람과 까닭 — 'A (birth time unknown: no houses)'. */
const houseNotes = (t: CoupleYears, lang: Lang): string[] =>
  sidesOf(t).flatMap(([who, m]) => {
    const note = m.sources.astro ? houseNote(m.houses, lang) : ''
    return note ? [`${who} ${note}`] : []
  })

/** '== COUPLE YEARS ==' — 머리·범례·두 사람의 대운·해마다 줄·찾아보기 줄. */
export function formatCoupleYears(t: CoupleYears, lang: Lang, o: CoupleFormatOptions): string {
  const ko = lang === 'ko'
  const pa = t.a.period
  const pb = t.b.period
  const saju = !!pa && !!pb
  // 점성만이면 간지가 없다 — 아무 말도 없는 해는 줄을 만들지 않는다.
  const rows = saju
    ? t.rows
    : t.rows.filter((r) =>
        [
          housesText(r.a, lang),
          housesText(r.b, lang),
          ...milestonesIn(t.a, r.a, lang),
          ...milestonesIn(t.b, r.b, lang),
        ].some(Boolean)
      )
  if (!rows.length) return ''
  const js = sidesOf(t).some(([, m]) => m.houses === 'ok')
    ? ko
      ? ' · 목성/토성 숫자 = 그 행성이 지나는 그 사람 본명 하우스'
      : ' · J/S = the natal houses Jupiter/Saturn pass through for that person'
    : ''
  const marks = sidesOf(t).some(([, m]) => m.milestones.length)
    ? ko
      ? ' · 생애 마디(정확한 날짜)'
      : ' · life milestones (exact date)'
    : ''
  const out: string[] = [ko ? '== 커플 해마다 ==' : '== COUPLE YEARS ==']
  if (pa && pb) {
    const love = o.love ? (ko ? ' · 연애 신호' : ' · love signs') : ''
    out.push(
      ko
        ? `(사주 해마다 한 줄, 입춘(2월 초)에 바뀜: 간지 | A 의 칸 | B 의 칸. 칸 = 그해 생일에 되는 만 나이 (십성): 그 시기의 오행(천간/지지, 그 사람 차트에서의 역할) · 그 사람 원국 관계${love}${js}${marks}. 그해가 상대의 일주에 하는 일 = 상대 칸의 '가까운 사이'와 '자신'. 두 일지 = 그해 지지가 두 사람 일지에 함께 하는 일)`
        : `(one row per saju year from Ipchun, early February: pillar | A's part | B's part. A part = the age that person turns that year (ten gods): its elements (stem/branch, each with its role in that person's chart) · relations to that person's natal pillars${love}${js}${marks}. What the year does to the partner's day pillar = "close ties" and "self" in the partner's part. pair = what its branch does to the two day branches together)`,
      ...periodLegendLines(lang, { includeHour: pa.includeHour || pb.includeHour, love: o.love })
    )
    const first = rows[0].a.from
    const last = rows[rows.length - 1].a.through
    const cycles = sidesOf(t).flatMap(([who, map]) => {
      const [other, partner]: [Who, PeriodNatal] = who === 'A' ? ['B', pb] : ['A', pa]
      return map.cycles
        .filter((c) => c.from <= last && c.through >= first)
        .map((c) =>
          halfText(who, map.period, c, lang, {
            age: `${c.startAge}~${c.endAge}${ko ? '세' : ''} ${c.from}~${c.through} ${c.stem}${c.branch}`,
            love: o.love,
            tail: [onPartnerDay(c, other, partner, lang)],
          })
        )
    })
    if (cycles.length)
      out.push(
        ko
          ? "대운(나이, 시작~끝, 간지; 나머지는 같은 칸, 'B에게' = 그 대운이 상대의 일주와 맺는 관계):"
          : `ten-year cycles (ages, from~through, pillar; the rest as above; "to B" = what that cycle does to the partner's day pillar):`,
        ...cycles,
        ko ? '해마다:' : 'years:'
      )
  } else {
    out.push(
      ko
        ? `(달력 해마다 한 줄: A 의 칸 | B 의 칸. 칸 = 그해 생일에 되는 만 나이${js}${marks})`
        : `(one row per calendar year: A's part | B's part. A part = the age that person turns that year${js}${marks})`
    )
  }
  out.push(...houseNotes(t, lang))
  for (const r of rows) out.push(yearRow(t, r, lang, o))
  if (pa && pb) out.push(...indexLines(rows, yearSpan, pa, pb, lang))
  return out.join('\n')
}

// ─── COUPLE LOVE YEARS ─────────────────────────────────────────────────────────────────

/**
 * 살펴보는 해 수 — 한 사람(loveYears)은 12년을 보지만, 이미 만난 두 사람이 묻는 '언제'는 가까운 몇 해다.
 * 12년으로 하면 두 사람의 신호가 우연히 겹치는 십 년 뒤가 1위가 되어 답이 되지 못했다. 6년이면 지지의
 * 반 바퀴라 저마다 배우자 별이 두세 해는 들어온다. 그 뒤의 해는 표의 연애 신호로 읽는다.
 */
export const COUPLE_LOVE_YEAR_SPAN = 6

export interface RankedCoupleYear {
  row: CoupleYear
  a: LoveYearSign[]
  b: LoveYearSign[]
  /** 그해 지지가 두 일지와 삼합을 이룸(두 배우자 자리의 합). */
  trine: boolean
  score: number
}

/**
 * 결혼·함께 살기의 해 — 두 사람의 연애 신호 무게를 더한 순위(loveYears 와 같은 무게·같은 최소 점수).
 * 한 사람에게만 신호가 있는 해도 들어가되 다른 사람 칸에 '없음'이라 적는다 — 누구에게 기대는 해인지
 * 상담사가 말할 수 있게. 두 일지와 삼합을 이루는 해는 두 배우자 자리의 합이라 일지 합과 같은 무게로 한 번
 * 더한다. 일지 충은 적기만 한다.
 */
export function rankCoupleLoveYears(
  t: CoupleYears,
  today: string
): { window: { from: number; to: number } | null; ranks: RankedCoupleYear[][] } {
  const scored = scoreCoupleLoveYears(t, today)
  if (!scored.length) return { window: null, ranks: [] }
  return {
    window: { from: scored[0].row.year, to: scored[scored.length - 1].row.year },
    ranks: rankByScore(scored.filter((r) => r.score >= LOVE_YEAR_MIN_SCORE)),
  }
}

/** 살펴보는 해 모두와 그 점수(가까운 해부터) — 순위에 못 드는 해도 있다('계산이 고른 때'의 나머지 해). */
export function scoreCoupleLoveYears(t: CoupleYears, today: string): RankedCoupleYear[] {
  const pool = loveYearPool(
    t.rows.map((r) => ({
      row: r,
      year: r.year,
      age: Math.min(r.a.age, r.b.age),
      through: r.a.through,
    })),
    today,
    COUPLE_LOVE_YEAR_SPAN
  )
  const seats = t.a.period && t.b.period ? [t.a.period.dayBranch, t.b.period.dayBranch] : null
  return pool.map(({ row: r }): RankedCoupleYear => {
    const a = loveYearSigns(r.a)
    const b = loveYearSigns(r.b)
    const hits = r.branch && seats ? pairHits(r.branch, seats[0], seats[1]) : []
    const trine = hits.some((h) => h.kind === 'trine')
    const score = loveYearScore(a) + loveYearScore(b) + (trine ? LOVE_YEAR_WEIGHT.tie : 0)
    return { row: r, a, b, trine, score }
  })
}

/** '== COUPLE LOVE YEARS ==' — 점수는 적지 않고 신호만 적는다. 매길 재료가 없으면 그 까닭 한 줄. */
export function formatCoupleLoveYears(t: CoupleYears, today: string, lang: Lang): string {
  const ko = lang === 'ko'
  const name = ko ? '== 커플 연애의 해 ==' : '== COUPLE LOVE YEARS =='
  const saju = !!t.a.period && !!t.b.period
  const withHouses = sidesOf(t).some(([, m]) => m.houses === 'ok')
  if (!saju && !withHouses) {
    const why = houseNotes(t, lang).join(', ')
    if (!why) return ''
    return `${name}\n${ko ? `매길 수 있는 해가 없음: ${why}` : `no year can be ranked: ${why}`}`
  }
  const { window: w, ranks } = rankCoupleLoveYears(t, today)
  if (!w) return ''
  const rule = [
    ...(saju ? [ko ? '배우자 십성·일지 합' : 'partner star and seat union'] : []),
    ...(withHouses ? [ko ? '목성·토성 7하우스' : 'Jupiter or Saturn in the 7th house'] : []),
    [
      ...(saju ? [ko ? '도화' : 'peach blossom'] : []),
      ...(withHouses ? [ko ? '목성 5하우스' : 'Jupiter in the 5th'] : []),
    ].join(ko ? '·' : ' and '),
  ].join(ko ? ', 다음 ' : ', then ')
  const clash = saju ? (ko ? '; 일지 충은 적기만 함' : '; a seat clash is shown, not counted') : ''
  const head = ko
    ? `${name}\n(결혼·함께 살 시기용: ${w.from}~${w.to}년을 두 사람의 연애 신호를 더해 코드가 매긴 순위. ${rule} 순으로 무겁게 봄${clash}; 이름 뒤 숫자 = 그해 생일에 되는 만 나이; '없음' = 그 사람에겐 그해 연애 신호가 없음; 한 줄의 해들은 동점)`
    : `${name}\n(for when to marry or move in together: ${w.from}~${w.to} ranked by code on both people's love signs added up, ${rule}${clash}; the number after a name = the age they turn that year; "none" = no love sign for that person that year; years on one line tie)`
  if (!ranks.length)
    return `${head}\n${ko ? '순위에 넣을 만한 연애 신호가 든 해가 없음' : 'no year in that span carries enough love signs to rank'}`
  // 점성만인데 하우스가 없는 사람(출생 시각·장소 미상)은 '없음'이 아니라 '알 수 없음'이다.
  const words = (signs: readonly LoveYearSign[], m: LifeMap) => {
    if (signs.length) return signs.map((s) => LOVE_YEAR_SIGN_WORD[s][lang]).join(', ')
    const known = !!m.period || m.houses === 'ok'
    return known ? (ko ? '없음' : 'none') : ko ? '알 수 없음' : 'not known'
  }
  const lines = ranks.map((group, i) => {
    const items = group.map(({ row: r, a, b, trine }) => {
      const gz = r.stem && r.branch ? ` ${r.stem}${r.branch}` : ''
      const both = trine ? (ko ? '; 두 일지와 삼합' : '; trine with both day branches') : ''
      return ko
        ? `${r.year}${gz} (A ${r.a.age}세 ${words(a, t.a)}; B ${r.b.age}세 ${words(b, t.b)}${both})`
        : `${r.year}${gz} (A ${r.a.age} ${words(a, t.a)}; B ${r.b.age} ${words(b, t.b)}${both})`
    })
    const tie = group.length > 1
    return ko
      ? `${i + 1}위${tie ? ' (동점)' : ''}: ${items.join(' · ')}`
      : `rank ${i + 1}${tie ? ' (tie)' : ''}: ${items.join(' · ')}`
  })
  return [head, ...lines].join('\n')
}

// ─── COUPLE MONTHS · COUPLE YEAR DETAIL ─────────────────────────────────────────────────

/** 달 줄 한 묶음의 재료 — 두 사람의 본명 재료(점성만이면 없음)와 그 구간의 느린 행성 정확각. */
export interface CoupleMonthsInput {
  rows: readonly CoupleMonth[]
  a?: PeriodNatal | null
  b?: PeriodNatal | null
  skyA?: readonly ExactHit[]
  skyB?: readonly ExactHit[]
}

const skyLegend = (t: CoupleMonthsInput, lang: Lang) =>
  !t.skyA && !t.skyB
    ? ''
    : lang === 'ko'
      ? '. 행성 = 그달에 그 사람의 태양·달·수성·금성·화성·상승점·중천점과 정확한 각을 이루는 느린 행성(그 앞뒤 몇 주에 걸침; R = 거꾸로 가며)'
      : ". planets = slow planets exact that month to that person's Sun, Moon, Mercury, Venus, Mars, ASC or MC (felt for weeks around the date; R = moving backward)"

function monthRows(
  head: readonly string[],
  t: CoupleMonthsInput,
  lang: Lang,
  o: CoupleFormatOptions & { today?: string }
): string {
  if (!t.rows.length) return ''
  const now = lang === 'ko' ? ' (지금)' : ' (now)'
  const out = [...head]
  for (const m of t.rows) {
    const isNow = !!o.today && m.from <= o.today && o.today <= m.through
    const half = (who: Who, n: PeriodNatal | null | undefined, sky?: readonly ExactHit[]) =>
      halfText(who, n, m, lang, { love: o.love, tail: [skyText(sky, m, lang)] })
    const name =
      m.stem && m.branch
        ? `${m.from}~${m.through} ${m.stem}${m.branch}${isNow ? now : ''}`
        : m.from.slice(0, 7)
    const pair = t.a && t.b ? pairText(m.branch, t.a, t.b, lang) : ''
    out.push(joinCells([name, half('A', t.a, t.skyA), half('B', t.b, t.skyB), pair]))
  }
  const span = (g: readonly CoupleMonth[]) => `${g[0].from}~${g[g.length - 1].through}`
  if (t.a && t.b) out.push(...indexLines(t.rows, span, t.a, t.b, lang))
  return out.join('\n')
}

/** '== COUPLE MONTHS ==' — 지금 달 + 다음 12개월. */
export function formatCoupleMonths(
  t: CoupleMonthsInput,
  lang: Lang,
  o: CoupleFormatOptions & { today: string }
): string {
  const ko = lang === 'ko'
  return monthRows(
    [
      ko ? '== 커플 달마다 ==' : '== COUPLE MONTHS ==',
      ko
        ? `(지금 달과 다음 12개월: 절입일~끝날 월주 | A 의 칸 | B 의 칸; 칸은 커플 해마다와 같음${skyLegend(t, lang)})`
        : `(this month and the next 12: from~through, month pillar | A's part | B's part; parts as in COUPLE YEARS${skyLegend(t, lang)})`,
    ],
    t,
    lang,
    o
  )
}

/**
 * '## COUPLE YEAR DETAIL 2028' — 질문이 짚은 해(턴마다, 캐시 밖). 사주가 있으면 그해에 시작하는 월주
 * 12줄(앞에 그 사주 해 한 줄), 점성만이면 달력 달 가운데 느린 행성의 정확각이 있는 달만.
 */
export function formatCoupleYearDetail(
  year: number,
  t: CoupleMonthsInput,
  lang: Lang,
  o: CoupleFormatOptions & { timeZone: string }
): string {
  const ko = lang === 'ko'
  const title = ko ? `## 커플 그해 달마다 ${year}` : `## COUPLE YEAR DETAIL ${year}`
  if (!t.a || !t.b) {
    const rows = t.rows.filter((m) => skyText(t.skyA, m, lang) || skyText(t.skyB, m, lang))
    return monthRows(
      [
        title,
        ko
          ? `(${year}년 달력 달마다 한 줄; 정확한 각이 없는 달은 뺌${skyLegend(t, lang)})`
          : `(one row per calendar month of ${year}; months without an exact date are left out${skyLegend(t, lang)})`,
      ],
      { ...t, rows },
      lang,
      o
    )
  }
  const yw = yearWindows({ start: `${year}-03-01`, end: `${year}-03-01` }, o.timeZone).find(
    (w) => w.sajuYear === year
  )
  const annual = yw
    ? joinCells([
        ko
          ? `세운 ${yw.stem}${yw.branch} ${yw.startDate}부터`
          : `annual ${yw.stem}${yw.branch} from ${yw.startDate}`,
        halfText('A', t.a, yw, lang, { love: o.love }),
        halfText('B', t.b, yw, lang, { love: o.love }),
        pairText(yw.branch, t.a, t.b, lang),
      ])
    : ''
  return monthRows(
    [
      title,
      ko
        ? `(${year}년에 시작하는 달; 칸은 커플 달마다와 같음${skyLegend(t, lang)})`
        : `(the months that start in ${year}; parts as in COUPLE MONTHS${skyLegend(t, lang)})`,
      ...(annual ? [annual] : []),
    ],
    t,
    lang,
    o
  )
}

// ─── COUPLE MONTH DAYS ──────────────────────────────────────────────────────────────────

/** 한 달의 재료 — 두 사람의 본명 재료(점성만이면 없음)와 하늘 재료(사주만이면 없음). */
export interface CoupleDaysInput {
  month: NamedMonth
  a?: PeriodNatal | null
  b?: PeriodNatal | null
  skyA?: NatalSkySide | null
  skyB?: NatalSkySide | null
}

/**
 * '## COUPLE MONTH DAYS 2027-06' — 질문이 짚은 달의 날마다(턴마다, 캐시 밖). 앞에 그 달에 걸친 월주, 그다음
 * 하루 한 줄: 일진 | A 의 칸 | B 의 칸 | 두 일지에 함께 하는 일 | 둘에게 같은 것(정지·삭·보름달).
 * 점성만이면 간지가 없어, 하늘에 정확해지는 일이 있는 날만 적는다. from = 두 사람이 다 태어난 날.
 */
export function formatCoupleMonthDays(
  t: CoupleDaysInput,
  lang: Lang,
  o: CoupleFormatOptions & { timeZone: string; today: string; from: string }
): string {
  const ko = lang === 'ko'
  const days = daysOfMonth(t.month).filter((d) => d.ymd >= o.from)
  const saju = !!t.a && !!t.b
  const sky = !!t.skyA || !!t.skyB
  if (!days.length || (!saju && !sky)) return ''
  const eventsOf = (side: NatalSkySide | null | undefined) =>
    side ? contactEvents(keyTargets(side), days, o.timeZone, lang) : []
  const [forA, forB] = [eventsOf(t.skyA), eventsOf(t.skyB)]
  const forBoth = sky ? commonEvents(days, o.timeZone, lang) : []
  const legend = !sky
    ? ''
    : ko
      ? '. 행성 = 그날 그 사람의 태양·달·수성·금성·화성·상승점·중천점과 정확한 각을 이루는 행성(R = 거꾸로 가며). 둘 다 = 두 사람에게 같이 해당하는 것: 행성의 역행·순행 시작, 삭과 보름달'
      : ". planets = a planet exact that day to that person's Sun, Moon, Mercury, Venus, Mars, ASC or MC (R = moving backward). both = the same for the two of them: a planet turning retrograde or direct, the new and full moon"
  const name = `${ko ? '## 커플 그 달의 날마다' : '## COUPLE MONTH DAYS'} ${days[0].ymd.slice(0, 7)}`
  const head = saju
    ? ko
      ? `${name}\n(그 달의 모든 날: 일진 | A 의 칸 | B 의 칸; 칸은 커플 달마다와 같음${legend})`
      : `${name}\n(every day of the month: day pillar | A's part | B's part; parts as in COUPLE MONTHS${legend})`
    : ko
      ? `${name}\n(행성의 정확한 각이 있는 날만${legend})`
      : `${name}\n(only the days with an exact planet${legend})`
  const word = ko ? '행성' : 'planets'
  const months = saju
    ? pillarsOfMonth(days, o.timeZone).map((w) =>
        joinCells([
          `${ko ? '월주' : 'month'} ${w.startDate}~${w.endDate} ${w.stem}${w.branch}`,
          halfText('A', t.a, w, lang, { love: o.love }),
          halfText('B', t.b, w, lang, { love: o.love }),
          t.a && t.b ? pairText(w.branch, t.a, t.b, lang) : '',
        ])
      )
    : []
  const rows = days.flatMap((d) => {
    const [a, b, both] = [forA, forB, forBoth].map((list) => eventsOn(list, d.ymd))
    if (!saju && !a && !b && !both) return []
    const day = `${d.ymd} ${weekdayOf(d.ymd, lang)}${dayTag(d.ymd, o.today, lang)}`
    const half = (who: Who, n: PeriodNatal | null | undefined, text: string) =>
      saju || text
        ? halfText(who, n, d, lang, { love: false, tail: [text && `${word} ${text}`] })
        : ''
    return [
      joinCells([
        saju ? `${day} ${d.stem}${d.branch}` : day,
        half('A', t.a, a),
        half('B', t.b, b),
        t.a && t.b ? pairText(d.branch, t.a, t.b, lang) : '',
        both && `${ko ? '둘 다' : 'both'}: ${both}`,
      ]),
    ]
  })
  return rows.length ? [head, ...months, ...rows].join('\n') : ''
}
