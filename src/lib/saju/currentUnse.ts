// 현재 운(運) — 그날의 세운(年)·월운(月)·일진(日) + 본명 대비 형충회합.
//
// 순수 사주 계산이다. 원래 fusion/adapters/saju.ts 안에 갇혀 있어 상담사가
// fusion 을 거쳐야만 현재 운을 받을 수 있었다(잘못된 결합). 여기 lib/saju 로
// 빼내, calculateSajuData 결과만 있으면 누구나 직접 쓴다.
//
// '그날'은 순간이 아니라 *현지 민용 날짜*다(재감사 G3 · TP-4 · TP-5). 세운·월운은 호출자가
// 캘린더와 같은 헬퍼(calendar-engine/periodPillars.pillarsForLocalDate — 節/立春 이 든 그
// 현지 날이 새 기둥)로 골라 넘긴다. 예전엔 여기서 '그 날짜의 UTC 정오' 순간을 절입 순간과
// 비교해, 캘린더 셀(같은 날짜)과 절입일에 월운·세운이 갈렸고 UTC+12..+14 에선 그 순간이
// 이미 다음 현지 날이라 하루 일찍 바뀌었다. 일진은 날짜 산술(getIljinCalendar)이다.

import { getIljinCalendar } from './unse'
import {
  BRANCH_CLASH,
  BREAK_PAIRS,
  HARM_PAIRS,
  RESENTMENT_PAIRS,
  SIX_HARMONY,
  STEM_CLASH,
  STEM_COMBINE,
  THREE_HARMONY,
  halfHarmonyOf,
  toPairKeySet,
} from './relationTables'
import { isHyeong } from './hyeong'
import type {
  CalculateSajuDataResult,
  FiveElement,
  RelationHit,
  SajuPillars,
  MaybeTimeless,
  PillarKind,
} from './types'
import { presentPillars } from './stemBranchUtils'

// 충/합 키셋 — relationTables(SSOT)에서 파생. 로컬 하드코딩 복제 금지(드리프트
// 방지). toPairKeySet 이 'a-b'/'b-a' 양방향 키를 만들어 .has 가 방향 무관.
const BRANCH_CHUNG = toPairKeySet(BRANCH_CLASH)
const BRANCH_YUKHAP = toPairKeySet(SIX_HARMONY.map((h) => h.pair))
const STEM_CHUNG = toPairKeySet(STEM_CLASH) // 엔진 공통 천간충 모드(4쌍)
const STEM_HAP = toPairKeySet(STEM_COMBINE.map((s) => s.pair))
const BRANCH_PA = toPairKeySet(BREAK_PAIRS)
const BRANCH_HAE = toPairKeySet(HARM_PAIRS)
const BRANCH_WONJIN = toPairKeySet(RESENTMENT_PAIRS)
const STEM_HAP_ELEMENT: Record<string, FiveElement> = Object.fromEntries(
  STEM_COMBINE.flatMap(({ pair: [a, b], element }) => [
    [`${a}-${b}`, element],
    [`${b}-${a}`, element],
  ])
)

/**
 * 운(대운·세운·월운·일진) 간지 하나가 본명 기둥과 이루는 관계 하나 — 판정 없는 사실.
 * kind 는 relationTables 정본 이름(본명 relations 와 같은 한국어 키). '반합' 은 왕지를 낀
 * 두 지지(빠진 세 번째 지지를 extra.missing 에), '지지삼합' 은 운 지지 + 본명 지지로 세
 * 멤버가 다 모인 국(extra.trio), '공망' 은 운 지지가 본명 일주 공망에 드는 경우.
 */
export type LuckRelationKind =
  | '천간합'
  | '천간충'
  | '지지충'
  | '지지육합'
  | '지지형'
  | '지지파'
  | '지지해'
  | '원진'
  | '반합'
  | '지지삼합'
  | '공망'
  // includeRepeats(G7) 전용 — 같은 글자 반복과 천간·지지 동시 충. 표 조회(새 수학 없음).
  | '동일천간'
  | '동일지지'
  | '복음'
  | '반음'

export interface LuckRelation {
  kind: LuckRelationKind
  /** 운 쪽 글자(천간 관계면 천간, 그 밖엔 지지). */
  luckChar: string
  /** 상대 본명 기둥. 공망은 일주(공망은 일주 기준). */
  natalPillar: PillarKind
  /** 본명 쪽 글자. 공망이면 공망 두 지지('申酉'). */
  natalChar: string
  extra?: {
    /** 천간합 化 오행 · 반합/삼합 오행. */
    element?: FiveElement
    /** 반합의 빠진 세 번째 지지. */
    missing?: string
    /** 반합/삼합의 삼합 트리오(정본 순서). */
    trio?: readonly string[]
  }
}

/** detectLuckRelationsAll 이 읽는 본명 기둥 — 간지 글자만. */
export interface NatalStemBranchPillars {
  year: StemBranch
  month: StemBranch
  day: StemBranch
  time?: StemBranch | null
}

/**
 * 운 간지(stem, branch)가 본명 기둥과 이루는 관계 *전부* — 표 조회만(새 수학 없음).
 *
 * relationTables(SSOT)의 천간합·천간충(엔진 공통 4쌍)·지지충·육합·파·해·원진·반합(왕지 짝)
 * 과 hyeong.isHyeong 의 형을 본다. 국(삼합)은 운 지지 + 본명 지지로 서로 다른 세 멤버가
 * 모일 때만 '지지삼합' 이고, 그때 같은 트리오의 반합은 싣지 않는다(본명 relations·캘린더
 * saju-hyeongchung 과 같은 중복 숨김, CONVENTIONS §8.2). 방합(계절 국) 완성은 싣지 않는다.
 *
 * includeHour=false(출생시각 미상, CONVENTIONS §5)면 시주를 보지 않는다. voidBranches(본명
 * 일주 공망 두 지지)를 주면 운 지지가 그 안에 들 때 '공망' 한 줄을 더한다. 순수 함수.
 * 순서: 기둥 순(년→월→일→시), 기둥 안에선 천간 관계 → 지지 관계, 국·공망은 끝.
 */
export function detectLuckRelationsAll(
  natalPillars: NatalStemBranchPillars,
  stem: string,
  branch: string,
  opts: {
    includeHour?: boolean
    voidBranches?: readonly string[]
    /**
     * G7 — 같은 천간·같은 지지·같은 기둥(伏吟)·천간+지지 동시 충(反吟)도 싣는다. 기본 false:
     * 기존 호출자(캘린더·옛 상담사 블록)의 출력은 바이트 그대로다.
     */
    includeRepeats?: boolean
  } = {}
): LuckRelation[] {
  const includeHour = opts.includeHour !== false
  const pillars: Array<[PillarKind, StemBranch]> = [
    ['year', natalPillars.year],
    ['month', natalPillars.month],
    ['day', natalPillars.day],
  ]
  if (includeHour && natalPillars.time) pillars.push(['time', natalPillars.time])

  const natalBranches = new Set(pillars.map(([, p]) => p.branch))
  // 국 완성 — 운 지지를 뺀 나머지 두 멤버가 본명에 있으면 삼합.
  const completed = THREE_HARMONY.filter(
    (t) =>
      t.members.includes(branch) &&
      t.members.filter((m) => m !== branch).every((m) => natalBranches.has(m))
  )

  const out: LuckRelation[] = []
  for (const [kind, p] of pillars) {
    const ns = p.stem
    const nb = p.branch
    const stemKey = `${stem}-${ns}`
    if (STEM_HAP.has(stemKey))
      out.push({
        kind: '천간합',
        luckChar: stem,
        natalPillar: kind,
        natalChar: ns,
        extra: { element: STEM_HAP_ELEMENT[stemKey] },
      })
    else if (STEM_CHUNG.has(stemKey))
      out.push({ kind: '천간충', luckChar: stem, natalPillar: kind, natalChar: ns })

    const br = (k: LuckRelationKind, extra?: LuckRelation['extra']) =>
      out.push({
        kind: k,
        luckChar: branch,
        natalPillar: kind,
        natalChar: nb,
        ...(extra ? { extra } : {}),
      })
    const brKey = `${branch}-${nb}`
    if (BRANCH_CHUNG.has(brKey)) br('지지충')
    if (BRANCH_YUKHAP.has(brKey)) br('지지육합')
    if (isHyeong(branch, nb)) br('지지형')
    if (BRANCH_PA.has(brKey)) br('지지파')
    if (BRANCH_HAE.has(brKey)) br('지지해')
    if (BRANCH_WONJIN.has(brKey)) br('원진')
    const half = halfHarmonyOf(branch, nb)
    if (half && !completed.some((t) => t.members.join('') === half.trio.join('')))
      br('반합', { element: half.element, missing: half.missing, trio: half.trio })
    if (opts.includeRepeats) {
      const pillarRel = (k: LuckRelationKind) =>
        out.push({
          kind: k,
          luckChar: `${stem}${branch}`,
          natalPillar: kind,
          natalChar: `${ns}${nb}`,
        })
      if (stem === ns && branch === nb) pillarRel('복음')
      else if (stem === ns)
        out.push({ kind: '동일천간', luckChar: stem, natalPillar: kind, natalChar: ns })
      else if (branch === nb) br('동일지지')
      if (STEM_CHUNG.has(stemKey) && BRANCH_CHUNG.has(brKey)) pillarRel('반음')
    }
  }
  for (const t of completed) {
    const others = t.members.filter((m) => m !== branch)
    for (const [kind, p] of pillars)
      if (others.includes(p.branch))
        out.push({
          kind: '지지삼합',
          luckChar: branch,
          natalPillar: kind,
          natalChar: p.branch,
          extra: { element: t.element, trio: t.members },
        })
  }
  if (opts.voidBranches?.length && opts.voidBranches.includes(branch))
    out.push({
      kind: '공망',
      luckChar: branch,
      natalPillar: 'day',
      natalChar: opts.voidBranches.join(''),
    })
  return out
}
/**
 * 운(運)의 천간·지지가 본명 네 기둥과 이루는 충/합. 시주가 null 이면(출생시각 미상)
 * 년·월·일 세 기둥만 본다(CONVENTIONS §5).
 */
export function detectUnseRelations(
  pillars: MaybeTimeless<SajuPillars>,
  unseStem: string,
  unseBranch: string
): RelationHit[] {
  const out: RelationHit[] = []
  for (const [name, p] of presentPillars(pillars)) {
    const ns = p.heavenlyStem.name
    const nb = p.earthlyBranch.name
    if (STEM_CHUNG.has(`${unseStem}-${ns}`))
      out.push({ kind: '천간충', pillars: [name], detail: `운 ${unseStem} - ${name} ${ns}` })
    else if (STEM_HAP.has(`${unseStem}-${ns}`))
      out.push({ kind: '천간합', pillars: [name], detail: `운 ${unseStem} - ${name} ${ns}` })
    if (BRANCH_CHUNG.has(`${unseBranch}-${nb}`))
      out.push({ kind: '지지충', pillars: [name], detail: `운 ${unseBranch} - ${name} ${nb}` })
    else if (BRANCH_YUKHAP.has(`${unseBranch}-${nb}`))
      out.push({ kind: '지지육합', pillars: [name], detail: `운 ${unseBranch} - ${name} ${nb}` })
  }
  return out
}

interface StemBranch {
  stem: string
  branch: string
}

/** 현지 민용 날짜(연·월·일) — 상담사 '오늘'. */
export interface CivilDay {
  year: number
  /** 1–12 */
  month: number
  day: number
}

/**
 * 그 날짜의 세운·월운 — 캘린더 셀과 같은 절입일 규칙으로 고른 값
 * (calendar-engine/periodPillars.pillarsForLocalDate 의 { year, month }).
 */
export interface DayPeriodPillars {
  year: StemBranch
  month: StemBranch
}

function pickIljin(raw: CalculateSajuDataResult, day: CivilDay): StemBranch | null {
  try {
    // 일진은 날짜 산술 — 현지 날짜의 연·월·일 그대로(서버 TZ·순간 무관).
    const cal = getIljinCalendar(day.year, day.month, raw.dayMaster)
    const found = cal.find((d) => d.day === day.day)
    return found ? { stem: found.heavenlyStem, branch: found.earthlyBranch } : null
  } catch {
    return null
  }
}

/** 기둥 객체에서 간지만 — sajuYear·termIndex 같은 부가 필드는 싣지 않는다. */
const pickSb = (p: StemBranch): StemBranch => ({ stem: p.stem, branch: p.branch })

export interface CurrentUnse {
  seun: StemBranch | null
  wolun: StemBranch | null
  iljin: StemBranch | null
  relations: Array<{ source: 'seun' | 'wolun' | 'iljin'; relation: RelationHit }>
}

/**
 * 현지 날짜 day 의 세운·월운·일진 + 각 운이 본명과 이루는 충/합.
 * period 는 그 날짜의 세운·월운(pillarsForLocalDate — 캘린더 셀과 같은 값).
 */
export function computeCurrentUnse(
  raw: CalculateSajuDataResult,
  day: CivilDay,
  period: DayPeriodPillars
): CurrentUnse {
  const seun = period.year.stem && period.year.branch ? pickSb(period.year) : null
  const wolun = period.month.stem && period.month.branch ? pickSb(period.month) : null
  const iljin = pickIljin(raw, day)
  const relations: CurrentUnse['relations'] = []
  // 시간 미상이면 raw.pillars.time 은 정오 앵커 자리표시 — 운과의 충/합에서 뺀다.
  const natal = raw.timeUnknown ? { ...raw.pillars, time: null } : raw.pillars
  for (const [sb, source] of [
    [seun, 'seun'],
    [wolun, 'wolun'],
    [iljin, 'iljin'],
  ] as const) {
    if (!sb) continue
    for (const r of detectUnseRelations(natal, sb.stem, sb.branch)) {
      relations.push({ source, relation: r })
    }
  }
  return { seun, wolun, iljin, relations }
}
