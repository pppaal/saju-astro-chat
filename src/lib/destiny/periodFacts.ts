/**
 * 시기 한 칸의 계산된 사실(상담 데이터용, 순수) — 대운·해·달·날 줄이 같은 칸을 쓴다.
 *
 *   오는 기운(천간/지지 오행 + 이 차트에서의 역할) · 원국 관계 토큰 · 연애 신호
 *   'Metal balancing/Water rival · 子卯 punishment month · 子丑 union day · seat union'
 *
 * 좋다·나쁘다는 말은 없다. 상담 모델이 이 사실을 직접 저울질한다(예전의 판정은 합과 충을 더하고
 * 빼기만 해서, 차트에 필요한 기운이 오는 시기도 '버거움'이라 했다). 새 계산도 없다 — 용신 줄
 * (determineYongsin), monthRelations 표 조회, isPartnerSign, 도화 표를 그대로 읽는다.
 *
 * formatAreaIndex 는 앞으로 12개월의 달 줄을 삶의 영역(연애·일·집)별로 다시 찾아보게 한 색인이다 —
 * 날짜 구간과 그 영역에 닿는 관계만 적는다.
 */
import { BRANCH_ELEMENT_KO, ELEMENT_KO_TO_EN, STEM_ELEMENT_KO } from '@/lib/saju/constants'
import type { LuckRelation, NatalStemBranchPillars } from '@/lib/saju/currentUnse'
import { DOHWA_BY_DAY_BRANCH } from '@/lib/saju/shinsal'
import type { SajuFacts } from '@/lib/destiny/sajuFacts'
import { isPartnerSign } from '@/lib/destiny/monthJudgment'
import { monthRelations } from '@/lib/destiny/monthTimeline'
import {
  formatRelationTokens,
  noRelationLabel,
  PILLAR_WORD_EN,
  PILLAR_WORD_KO,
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
const brief = (rels: readonly LuckRelation[]): LuckRelation[] =>
  rels.map((r) => (r.kind === '반합' ? { ...r, extra: undefined } : r))

// ─── 연애 신호 ─────────────────────────────────────────────────────────────────────────

/** 연애 신호 — partner 배우자 별 · tie 일지 합(육합·삼합) · shake 일지 충 · charm 도화. */
export type LoveSign = 'partner' | 'tie' | 'shake' | 'charm'

/** 사실 줄의 연애 신호 이름 — 무엇이 계산됐는지 그대로 읽히는 말. */
export const LOVE_SIGN_FACT: Readonly<Record<LoveSign, { en: string; ko: string }>> = {
  partner: { en: 'partner star', ko: '배우자 별' },
  tie: { en: 'seat union', ko: '일지 합' },
  shake: { en: 'seat clash', ko: '일지 충' },
  charm: { en: 'peach blossom', ko: '도화' },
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
 * 오는 기운 — 천간 오행/지지 오행과 저마다의 역할. 둘이 같은 오행이면 한 번 적고 'x2'.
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

/** 한 시기의 사실 한 줄 — 오는 기운 · 원국 관계 · 연애 신호. */
export function formatPeriodFacts(
  n: PeriodNatal,
  stem: string,
  branch: string,
  locale: Locale,
  opts: PeriodFactsOptions = {}
): string {
  const rels = periodRelations(n, stem, branch)
  const toks = formatRelationTokens(opts.brief ? brief(rels) : rels, locale, n.includeHour)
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
  const here = brief(rels).filter(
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
 *    (now) 子卯 punishment · … · sky Saturn 2027-04-06~2027-05-26 ([square] MC 2027-04-30)'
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
    if (over.length) items.push(`${ko ? '하늘' : 'sky'} ${over.join(', ')}`)
    if (items.length) out.push(`${a[locale]}: ${items.join(' · ')}`)
  }
  return out
}
