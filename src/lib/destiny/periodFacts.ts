/**
 * 시기 한 칸의 계산된 사실(상담 데이터용, 순수) — 대운·해·달·날 줄이 같은 칸을 쓴다.
 *
 *   그 시기의 오행(천간/지지 오행 + 이 차트에서의 역할) · 원국 관계 토큰 · 연애 신호
 *   'Metal balancing/Water rival · 子卯 punishment month · 子丑 union day · seat union'
 *
 * 좋다·나쁘다는 말은 없다. 상담 모델이 이 사실을 직접 저울질한다(예전의 판정은 합과 충을 더하고
 * 빼기만 해서, 차트에 필요한 기운이 오는 시기도 '버거움'이라 했다 — 그 판정 코드는 지웠다). 새 계산도
 * 없다 — 용신 줄(determineYongsin), monthRelations 표 조회, 십성 표, 도화 표를 그대로 읽는다. 운명
 * 상담사의 대운·해·달·날 줄과 궁합 상담사의 두 사람 줄(coupleTimeline)이 같은 함수를 쓴다.
 *
 * formatAreaIndex 는 앞으로 12개월의 달 줄을 삶의 영역(연애·일·집)별로 다시 찾아보게 한 색인이다 —
 * 날짜 구간과 그 영역에 닿는 관계만 적는다. periodLegendLines 는 이 칸들의 범례다.
 */
import { BRANCH_ELEMENT_KO, ELEMENT_KO_TO_EN, STEM_ELEMENT_KO } from '@/lib/saju/constants'
import type { LuckRelation, NatalStemBranchPillars } from '@/lib/saju/currentUnse'
import { DOHWA_BY_DAY_BRANCH } from '@/lib/saju/shinsal'
import { BRANCH_MAIN_QI } from '@/lib/saju/core/sibsin'
import type { SajuFacts } from '@/lib/destiny/sajuFacts'
import { monthRelations } from '@/lib/destiny/monthTimeline'
import {
  formatRelationTokens,
  noRelationLabel,
  PILLAR_WORD_EN,
  PILLAR_WORD_KO,
  sibsinOf,
} from '@/lib/destiny/relationTokens'

type Locale = 'ko' | 'en'

// ─── 오행의 역할 ────────────────────────────────────────────────────────────────────────

/** 이 차트에서 한 오행의 역할 — 용신 · 희신 · 기신 · 구신 · 한신(어느 쪽도 아님). */
export type ElementRole = 'balancing' | 'helper' | 'burdening' | 'rival' | 'neither'

export const ELEMENT_ROLE_WORD: Readonly<Record<ElementRole, { en: string; ko: string }>> = {
  balancing: { en: 'balancing', ko: '용신' },
  helper: { en: 'helper', ko: '희신' },
  burdening: { en: 'burdening', ko: '기신' },
  rival: { en: 'rival', ko: '구신' },
  neither: { en: 'neither', ko: '한신' },
}

/** 오행(목·화·토·금·수) → 역할. 용신 줄에 없는 오행은 빠져 있다(= neither). */
export type ElementRoles = Readonly<Partial<Record<string, ElementRole>>>

/** 용신 결과 → 역할 표. 구신은 기신이 있을 때만(용신 줄과 같은 규칙). 용신이 없으면 null. */
export function elementRolesOf(y: SajuFacts['yongsin']): ElementRoles | null {
  if (!y?.primaryYongsin) return null
  const out: Partial<Record<string, ElementRole>> = {}
  const put = (el: string | undefined, role: ElementRole) => {
    if (el && !out[el]) out[el] = role
  }
  put(y.primaryYongsin, 'balancing')
  put(y.secondaryYongsin, 'helper')
  put(y.kibsin, 'burdening')
  if (y.kibsin) put(y.gusin, 'rival')
  return out
}

// ─── 한 사람의 본명 재료 ─────────────────────────────────────────────────────────────────

/** 시기 줄이 읽는 본명 재료 — 한 사람에 하나(모든 줄이 같은 값을 본다). */
export interface PeriodNatal {
  dayStem: string
  dayBranch: string
  gender: string
  pillars: NatalStemBranchPillars
  /** 시간 미상이면 false — 시주 관계는 만들지 않는다(CONVENTIONS §5). */
  includeHour: boolean
  voidBranches: string[]
  roles: ElementRoles | null
}

export function periodNatalOf(facts: SajuFacts, gender: string): PeriodNatal {
  const P = facts.pillars
  return {
    dayStem: P.day.stem,
    dayBranch: P.day.branch,
    gender,
    pillars: {
      year: { stem: P.year.stem, branch: P.year.branch },
      month: { stem: P.month.stem, branch: P.month.branch },
      day: { stem: P.day.stem, branch: P.day.branch },
      time: P.time ? { stem: P.time.stem, branch: P.time.branch } : null,
    },
    includeHour: !!P.time,
    voidBranches: facts.gongmang.length === 2 ? facts.gongmang : [],
    roles: elementRolesOf(facts.yongsin),
  }
}

export const periodRelations = (n: PeriodNatal, stem: string, branch: string): LuckRelation[] =>
  monthRelations(
    n.pillars,
    { stem, branch },
    { includeHour: n.includeHour, voidBranches: n.voidBranches }
  )

/** 반합의 빠진 셋째 지지 꼬리를 뗀 관계 — 긴 표와 색인용(범례가 반합은 셋 중 둘이라 적는다). */
export const briefRelations = (rels: readonly LuckRelation[]): LuckRelation[] =>
  rels.map((r) => (r.kind === '반합' ? { ...r, extra: undefined } : r))

// ─── 연애 신호 ─────────────────────────────────────────────────────────────────────────

/** 연애 신호 — partner 배우자 별 · tie 일지 합(육합·삼합) · shake 일지 충 · charm 도화. */
export type LoveSign = 'partner' | 'tie' | 'shake' | 'charm'

/** 사실 줄의 연애 신호 이름 — 무엇이 계산됐는지 그대로 읽히는 말. */
export const LOVE_SIGN_FACT: Readonly<Record<LoveSign, { en: string; ko: string }>> = {
  partner: { en: 'partner star', ko: '배우자 십성' },
  tie: { en: 'seat union', ko: '일지 합' },
  shake: { en: 'seat clash', ko: '일지 충' },
  charm: { en: 'peach blossom', ko: '도화' },
}

/** 배우자 별 — 여자는 관성(정관·편관), 남자는 재성(정재·편재). 천간 또는 지지 정기 십성. */
const PARTNER_GODS: Record<'male' | 'female', readonly string[]> = {
  female: ['정관', '편관'],
  male: ['정재', '편재'],
}
export function isPartnerSign(
  dayStem: string,
  stem: string,
  branch: string,
  gender: string | null | undefined
): boolean {
  const set = gender === 'male' || gender === 'female' ? PARTNER_GODS[gender] : null
  if (!set) return false
  return (
    set.includes(sibsinOf(dayStem, stem)) ||
    set.includes(sibsinOf(dayStem, BRANCH_MAIN_QI[branch] ?? ''))
  )
}

export function loveSignsOf(
  n: { dayStem: string; dayBranch: string; gender: string },
  stem: string,
  branch: string,
  rels: readonly LuckRelation[]
): LoveSign[] {
  const love: LoveSign[] = []
  if (isPartnerSign(n.dayStem, stem, branch, n.gender)) love.push('partner')
  const onDay = rels.filter((r) => r.natalPillar === 'day')
  if (onDay.some((r) => r.kind === '지지육합' || r.kind === '지지삼합')) love.push('tie')
  if (onDay.some((r) => r.kind === '지지충')) love.push('shake')
  if (DOHWA_BY_DAY_BRANCH[n.dayBranch] === branch) love.push('charm')
  return love
}

// ─── 줄 ───────────────────────────────────────────────────────────────────────────────

/**
 * 그 시기의 오행 — 천간 오행/지지 오행과 저마다의 역할. 둘이 같은 오행이면 한 번 적고 'x2'.
 * 'Metal balancing/Water rival' · 'Fire helper x2' / '금(용신)/수(구신)' · '화(희신) x2'.
 */
export function formatElements(
  stem: string,
  branch: string,
  roles: ElementRoles | null,
  locale: Locale
): string {
  const one = (el: string) => {
    const name = locale === 'en' ? (ELEMENT_KO_TO_EN[el] ?? el) : el
    if (!roles) return name
    const role = ELEMENT_ROLE_WORD[roles[el] ?? 'neither'][locale]
    return locale === 'en' ? `${name} ${role}` : `${name}(${role})`
  }
  const s = STEM_ELEMENT_KO[stem]
  const b = BRANCH_ELEMENT_KO[branch]
  if (!s || !b) return ''
  return s === b ? `${one(s)} x2` : `${one(s)}/${one(b)}`
}

export interface PeriodFactsOptions {
  /** 관계 토큰 대신 적을 말(다른 줄이 이미 같은 관계를 적었을 때 그 줄을 가리킨다 — R8). */
  relations?: string
  /** 연애 신호를 싣나(기본 싣는다). 날 줄은 뺀다 — 배우자 별이 사흘에 하루꼴이라 신호가 못 된다. */
  love?: boolean
  /** 긴 표(대운·해마다)용 — 반합의 '(亥 absent)' 꼬리를 뺀다. */
  brief?: boolean
}

/** 한 시기의 사실 한 줄 — 그 시기의 오행 · 원국 관계 · 연애 신호. */
export function formatPeriodFacts(
  n: PeriodNatal,
  stem: string,
  branch: string,
  locale: Locale,
  opts: PeriodFactsOptions = {}
): string {
  const rels = periodRelations(n, stem, branch)
  const toks = formatRelationTokens(opts.brief ? briefRelations(rels) : rels, locale, n.includeHour)
  const love =
    opts.love === false
      ? ''
      : loveSignsOf(n, stem, branch, rels)
          .map((s) => LOVE_SIGN_FACT[s][locale])
          .join(', ')
  return [
    formatElements(stem, branch, n.roles, locale),
    opts.relations ?? (toks.length ? toks.join(' · ') : noRelationLabel(locale)),
    love,
  ]
    .filter(Boolean)
    .join(' · ')
}

/** 줄 머리말의 원국 기둥 목록 — 시간 미상이면 시주가 없다. */
export const natalPillarsLabel = (includeHour: boolean, locale: Locale): string =>
  locale === 'ko'
    ? includeHour
      ? '년/월/일/시'
      : '년/월/일'
    : includeHour
      ? 'year/month/day/hour'
      : 'year/month/day'

/**
 * 시기 칸의 범례 네 줄(십성 · 그 시기의 오행 · 원국 관계 · 연애 신호) — 무엇이 계산된 것인지만 쉬운 말로
 * 적고, 좋다·나쁘다는 적지 않는다(저울질은 모델이 한다). dayMaster 를 주면 한 사람
 * 표(운명 상담사), 주지 않으면 두 사람 표(궁합 — '그 사람' 기준). includeHour 는 시주가 있을 때만
 * 시주의 영역을 적게 한다. love 를 끄면(연인이 아닌 사이) 연애 신호 줄과 일주의 '연애'를 뺀다.
 */
export function periodLegendLines(
  locale: Locale,
  opts: { dayMaster?: string; includeHour: boolean; love?: boolean }
): string[] {
  const one = opts.dayMaster
  const love = opts.love !== false
  if (locale === 'en') {
    const chart = one ? 'this chart' : "that person's chart"
    return [
      `- ten gods: ${one ? `each (X/Y) after a pillar is its stem's/branch's ten god relative to the day master ${one}: what the period is about` : `each (X/Y) is the stem's/branch's ten god relative to that person's day master: what the period is about for them`}.`,
      `- elements: "Metal balancing/Water rival" = the element of the stem, then of the branch ("x2" = both), with its role in ${chart}: balancing = the yongsin, the one element it needs most; helper = the second one that does it good; burdening = weighs on it; rival = adds to that weight; neither = no role.`,
      `- relations: "未丑 clash day" = its character, the natal one it meets, the relation, the natal pillar touched (year = home and family, month = work, day = ${love ? 'love and ' : ''}closest ties, or their own pace for the day stem${opts.includeHour ? ', hour = plans and creative work' : ''}). combine, union, trine, half-trine (two of a trine's three: lightly) = joined (doing something together, or being tied to it); clash = opposed (an argument, a change of plan); break, punishment, harm, resentment = a smaller clash; void = its branch is in the day pillar's void pair (for preparing and finishing, not for starting).`,
      ...(love
        ? [
            `- love signs: partner star = a ten god that stands for a partner; seat union/seat clash = the branch joins/clashes with the day branch, which is read for life with a partner; peach blossom = attraction. They count from age 18; skip them before that.`,
          ]
        : []),
    ]
  }
  const chart = one ? '이 차트' : '그 사람 차트'
  return [
    one
      ? `- 십성: 간지 뒤 (X/Y)는 일간 ${one} 기준 천간/지지 십성. 그 시기가 무엇에 관한지다.`
      : `- 십성: (X/Y)는 그 사람 일간 기준 천간/지지 십성. 그 시기가 그 사람에게 무엇에 관한지다.`,
    `- 그 시기의 오행: '금(용신)/수(구신)' = 그 시기 천간, 지지의 오행('x2' = 둘이 같음)과 ${chart}에서의 역할: 용신 = ${chart}에 가장 필요한 오행 하나, 희신 = 그다음으로 ${chart}를 돕는 오행, 기신 = 짐이 되는 오행, 구신 = 그 짐을 보태는 오행, 한신 = 어느 쪽도 아님.`,
    `- 원국 관계: '未丑 충 일' = 그 시기의 글자, 만나는 원국 글자, 관계, 닿는 기둥(년 = 집과 가족, 월 = 일, 일 = ${love ? '연애와 ' : ''}가까운 사이, 일간이면 나 자신${opts.includeHour ? ', 시 = 계획과 창작' : ''}). 합·육합·삼합·반합(삼합 셋 중 둘: 가볍게) = 이어짐(무언가를 함께 하거나 거기에 매이는 일), 충 = 맞부딪침(말다툼, 계획이 바뀌는 일), 파·형·해·원진 = 충보다 약한 부딪힘, 공망 = 지지가 일주 공망에 듦(새로 시작하기보다 준비와 마무리).`,
    ...(love
      ? [
          `- 연애 신호: 배우자 십성 = 짝을 뜻하는 십성, 일지 합/일지 충 = 지지가 연인 사이를 보는 일지와 합/충, 도화 = 끌림. 만 18세부터 읽고, 그 전 나이에서는 건너뛴다.`,
        ]
      : []),
  ]
}

// ─── 삶의 영역별 색인(## AT A GLANCE / ## 한눈에) ─────────────────────────────────────────────

/** 색인에 두는 영역 — 질문이 가장 많이 묻는 셋(나머지 관계는 달 줄에 그대로 있다). */
export type IndexArea = 'people' | 'work' | 'home'

const INDEX_AREAS: ReadonlyArray<{
  area: IndexArea
  pillar: 'day' | 'month' | 'year'
  en: string
  ko: string
}> = [
  {
    area: 'people',
    pillar: 'day',
    en: 'love and people (day branch)',
    ko: '연애와 인간관계(일지)',
  },
  { area: 'work', pillar: 'month', en: 'work (month pillar)', ko: '일(월주)' },
  { area: 'home', pillar: 'year', en: 'home and family (year pillar)', ko: '집과 가족(연주)' },
]

/** 색인의 한 줄 재료 — 운의 한 달 또는 한 해. 날짜는 출생 tz 민용 날짜, end 는 마지막 날(포함). */
export interface AreaIndexRow {
  /** 해 항목이면 그 사주 해. */
  year?: number
  start: string
  end: string
  current: boolean
  stem: string
  branch: string
}

const isStemKind = (r: LuckRelation) => r.kind === '천간합' || r.kind === '천간충'

/** 그 기둥에 닿는 관계만 토큰으로 — 머리에 기둥 이름이 있으니 기둥 낱말은 뺀다(국 완성 삼합은 둔다). */
function tokensOn(
  rels: readonly LuckRelation[],
  pillar: 'day' | 'month' | 'year',
  locale: Locale,
  includeHour: boolean
): string[] {
  const here = briefRelations(rels).filter(
    (r) =>
      r.natalPillar === pillar &&
      r.kind !== '공망' &&
      r.kind !== '지지삼합' &&
      // 일간에 닿는 천간 관계는 나 자신의 몫이라 연애 줄(일지)에 넣지 않는다.
      !(pillar === 'day' && isStemKind(r))
  )
  const trine = rels.filter((r) => r.kind === '지지삼합')
  const word = (locale === 'en' ? PILLAR_WORD_EN : PILLAR_WORD_KO)[pillar]
  return [
    ...formatRelationTokens(here, locale, includeHour).map((t) =>
      t.replace(new RegExp(` ${word}(?= \\(|$)`), '')
    ),
    ...(trine.some((r) => r.natalPillar === pillar)
      ? formatRelationTokens(trine, locale, includeHour)
      : []),
  ]
}

/**
 * 달(과 그 달들을 덮는 해) 줄을 영역별로 다시 적은 색인 — 닿는 관계가 있는 구간만, 날짜 순.
 *   'work (month pillar): year 2027 丁癸 clash, 未卯 half-trine · 2026-12-06~2027-01-04
 *    (now) 子卯 punishment · … · planets Saturn 2027-04-06~2027-05-26 ([square] MC 2027-04-30)'
 * 연애 줄엔 배우자 별이 든 달도 적는다. sky(둘 다 모드)는 그 영역에 걸린 느린 행성 구간.
 */
export function formatAreaIndex(
  rows: readonly AreaIndexRow[],
  n: PeriodNatal,
  locale: Locale,
  sky: Partial<Record<IndexArea, readonly string[]>> = {}
): string[] {
  const ko = locale === 'ko'
  const cells = rows.map((r) => ({ r, rels: periodRelations(n, r.stem, r.branch) }))
  const out: string[] = []
  for (const a of INDEX_AREAS) {
    const items = cells.flatMap(({ r, rels }) => {
      const toks = tokensOn(rels, a.pillar, locale, n.includeHour)
      if (a.area === 'people' && isPartnerSign(n.dayStem, r.stem, r.branch, n.gender))
        toks.push(LOVE_SIGN_FACT.partner[locale])
      if (!toks.length) return []
      const when =
        r.year !== undefined
          ? ko
            ? `${r.year}년 전체`
            : `year ${r.year}`
          : `${r.start}~${r.end}${r.current ? (ko ? ' (지금)' : ' (now)') : ''}`
      return [`${when} ${toks.join(', ')}`]
    })
    const over = sky[a.area] ?? []
    if (over.length) items.push(`${ko ? '행성' : 'planets'} ${over.join(', ')}`)
    if (items.length) out.push(`${a[locale]}: ${items.join(' · ')}`)
  }
  return out
}
