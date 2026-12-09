// src/lib/destiny/sajuFacts.ts
//
// "재료 준비실" — 사주 raw 데이터를 한 번에 모으는 순수 계산 layer.
// counselorContext.ts 의 buildSajuSection 이 raw 호출 + 텍스트 포매팅을 한
// 함수에서 했던 것을 분리해, 다른 서비스(통합 리포트 / 운흐름 / 캘린더) 도
// 같은 facts 를 받아 자기 포매팅 자기가 할 수 있게 한다.
//
// 본 모듈은 **포매팅 0**. locale 무관. text 0. JSON-able 객체만 반환.

import { calculateSajuData } from '@/lib/saju/saju'
import { CALCULATION_STANDARDS } from '@/lib/config/calculationStandards'
import type { CalculateSajuDataResult } from '@/lib/saju/types'
import { determineYongsin, type YongsinResult } from '@/lib/saju/yongsin'
import { determineGeokguk } from '@/lib/saju/geokguk'
import {
  calculateStrengthScore,
  strengthClassOf,
  type StrengthBand,
} from '@/lib/saju/strengthScore'
import { analyzeRelations, toAnalyzeInputFromSaju } from '@/lib/saju/relations'
import { getJohuYongsin, type JohuYongsinInfo } from '@/lib/saju/johuYongsin'
import { getGongmang } from '@/lib/saju/shinsal'
import { TIME_UNKNOWN_ANCHOR } from '@/lib/saju/birthTimeAnchor'
import { STEM_ELEMENT_KO, BRANCH_ELEMENT_KO } from '@/lib/saju/constants'

export interface SajuFactsInput {
  birthDate: string // 'YYYY-MM-DD'
  /** 'HH:MM'. 출생시각 미상이면 정오 앵커(TIME_UNKNOWN_ANCHOR)나 빈 문자열. */
  birthTime: string
  /**
   * 출생시각 미상 — 삼주(년·월·일) 분석(CONVENTIONS §5, OD-5). pillars.time 은 null,
   * 오행·강약·용신·격국·관계·신살·관살혼잡·통근은 세 기둥만 본다. 앵커 시각은 년·월·일주를
   * 절입일에 고정하는 데만 쓴다. 빈 birthTime 도 미상으로 본다(isBirthTimeUnknown 규약).
   */
  birthTimeUnknown?: boolean
  gender: 'male' | 'female'
  timezone?: string
  longitude?: number
  /**
   * solar (default) | lunar. lunar 사용자는 음력 → 양력 변환 후 사주 계산.
   * buildNatalContext 가 음력 입력도 받기 위해 같은 옵션 라우팅.
   */
  calendarType?: 'solar' | 'lunar'
  /** 음력 윤달 여부 — calendarType === 'lunar' 일 때만 의미 있음. */
  lunarLeap?: boolean
  /**
   * 주입된 "지금" — 원국(네 기둥)은 birthDate/Time 만으로 결정되지만 대운/세운/
   * 월운·만나이는 "지금"에 의존한다. calculateSajuData 로 그대로 넘겨 결정론을
   * 지킨다(미지정 시 calculateSajuData 가 new Date() 로 폴백 → 기존 동작).
   */
  now?: Date
}

/** 사주 4기둥 raw 항목 (천간/지지/십신/지장간 평면). */
export interface SajuPillarFact {
  stem: string
  branch: string
  /** 천간 오행 한글 (木·火·土·金·水) — toSajuPillarsLike 등 element 필요 호출용. */
  stemElement: string
  /** 지지 본기 오행 한글. */
  branchElement: string
  stemSibsin: string | null
  branchSibsin: string | null
  jijanggan: string[] // 지장간 천간 0~3개 (여기, 중기, 정기 순 — pillarToFact 가 chogi→junggi→jeonggi 로 넣는다)
}

export interface SajuFacts {
  /** 4기둥 — 출생시각 미상이면 time 은 null (정오 앵커 시주를 내보내지 않는다). */
  pillars: Record<'year' | 'month' | 'day', SajuPillarFact> & { time: SajuPillarFact | null }
  /** 출생시각 미상(삼주 분석) 여부 — true 면 아래 판정은 모두 년·월·일 세 기둥 기준. */
  timeUnknown: boolean
  dayMaster: {
    name: string
    element: string | null
    yinYang: '음' | '양' | null
    rooted: boolean // 지장간 어디에든 일간 오행이 박혀 있으면 true (통근)
  }
  /** 오행 개수 — 8글자(시간 미상이면 6글자) 합. */
  fiveElements: { wood: number; fire: number; earth: number; metal: number; water: number }
  /**
   * 일간 강약 3분류 라벨 — 강약 점수 SSOT 의 5단계(strengthBandOf, CONVENTIONS §10)를
   * {극신강,신강}→신강 · 중화→중화 · {신약,극신약}→신약 으로 접은 것. 용신의
   * daymasterStrength·캘린더 natal strength 와 항상 같은 3분류. 계산 실패 시 빈 문자열.
   */
  strength: '신강' | '중화' | '신약' | ''
  /**
   * 일간 강약 5단계 라벨 — 강약 점수 SSOT 의 strengthBandOf 그대로(극신강·신강·중화·신약·극신약,
   * CONVENTIONS §10). strength(3분류)는 이걸 접은 값이라 소비처(캘린더·리포트)는 그대로 둔다.
   * 점수 숫자는 싣지 않는다(라벨만). 계산 실패 시 null.
   */
  strengthLevel5: StrengthBand | null
  geokguk: string | null
  /**
   * 격국 판정의 엔진 확신도 라벨(determineGeokguk.confidence — high/medium/low). 점수가 아니라
   * 판정 경로의 라벨이다. 격국이 없으면(미정·실패) null.
   */
  geokgukConfidence: 'high' | 'medium' | 'low' | null
  /**
   * 격국이 월령 용사 폴백(투출 미확인 — 월지 본기 십신으로 정한 격)이면 그 사유 코드, 아니면 null.
   * 'month-main-qi-no-protrusion' = 월지 본기 기준, 천간 투출 미확인(geokguk.ts 5c 경로).
   */
  geokgukFallbackReason: 'month-main-qi-no-protrusion' | null
  yongsin: YongsinResult | null
  relations: Array<{ kind: string; detail?: string; pillars?: string[] }>
  /** 정관 AND 편관 같이 있는 관살혼잡 형국. */
  gwansalHonjap: boolean
  /**
   * 대운 (10년 단위) — current 진입 단계 + 전체 리스트. 첫 대운 전(만 나이 < 첫 대운
   * 나이)이면 current 는 null 이고 preDaeun 이 '{startsAtAge}세부터 첫 대운'을 알린다
   * (OD-12, 엔진 감사 E14 — 그 시기는 월주가 맡는다).
   */
  daeun: {
    current: DaeunEntry | null
    preDaeun: { startsAtAge: number } | null
    list: DaeunEntry[]
  }
  /**
   * 조후용신 — 일간 + 월지 룩업으로 결정되는 *계절 균형* 관점의 보조 용신.
   * 격국용신(yongsin) 과 다른 룰. 한겨울 출생 → 火 필요 같은 정통 명리.
   * 매핑 미정의 사주 (일부 일간×월지 조합) 는 null.
   */
  johuYongsin: JohuYongsinInfo | null
  /**
   * 공망 (空亡) — 일주(日柱) 의 60갑자 그룹에서 비어있는 지지 2개. 운명상담사
   * LLM (counselorContext) 도 같은 함수 호출. 통합 리포트가 공망 라벨 표시.
   * 임시정 일주 (드물게 60갑자 매칭 실패) 는 빈 배열.
   */
  gongmang: string[]
  /**
   * 옛 raw saju 객체 (calculateSajuData 결과) — buildNatalContext / 캘린더
   * 엔진처럼 raw shape 자체가 필요한 caller 가 별도 calculateSajuData 호출을
   * 피하게 노출. 평탄화된 facts 만으론 옛 인터페이스 호환이 빠지므로 같은
   * 입력으로 재계산하는 비용/코드중복을 피하려고 escape hatch 로 둠.
   * 신규 호출자는 정제된 dayMaster/pillars/fiveElements 등을 먼저 시도.
   * (astroFacts._chart / ._natalRaw 와 같은 패턴.)
   */
  _raw: CalculateSajuDataResult
}

interface DaeunEntry {
  age: number
  heavenlyStem: string
  earthlyBranch: string
  /** 일간 기준 그 단계 천간/지지 십신. 엔진이 null 보낼 수도 있음. */
  sibsin: { cheon: string | null; ji: string | null } | null
}

// 천간/지지 → 오행 한글은 정본 파생 표(constants.STEM_ELEMENT_KO / BRANCH_ELEMENT_KO) — 복사 금지.

/**
 * birth 정보로 사주 raw 한 번 계산하고 derived 까지 다 채워서 반환.
 * 운명 LLM context, 통합 리포트, 운흐름 등 어디서나 이 facts 를 받아
 * 자기 포매팅만 하면 됨.
 */
export function collectSajuFacts(input: SajuFactsInput): SajuFacts {
  const tz = input.timezone ?? CALCULATION_STANDARDS.saju.baseTimezone
  // 출생시각 미상 — 명시 플래그 또는 빈 시각. ('00:00' 레거시 휴리스틱은 호출자가
  // resolveBirthTimeAnchor 로 이미 풀어 플래그로 넘긴다 — 여기서 다시 추정하면 실제
  // 자정 출생자가 미상으로 오분류된다.)
  const timeUnknown = input.birthTimeUnknown === true || !String(input.birthTime ?? '').trim()
  // longitude 진태양시 보정. 출생 시간대 + 경도로 본명·운기 모두 동일 기준.
  // calendarType / lunarLeap 은 buildNatalContext (음력 입력) 호환용.
  // 미상이면 넘어온 시각 문자열('03:00' 등)이 아니라 정오 앵커로 — 년·월·일주·대운은 앵커가
  // 고정한다(CONVENTIONS §5, 재감사 SP-2·SDR-08). calculateSajuData 도 같은 규칙을 지킨다.
  const raw = calculateSajuData(
    input.birthDate,
    timeUnknown ? TIME_UNKNOWN_ANCHOR : input.birthTime,
    input.gender,
    input.calendarType ?? 'solar',
    tz,
    input.lunarLeap,
    input.longitude,
    input.now, // 주입된 "지금" — 대운/세운/월운·만나이 결정론. 미지정 시 new Date().
    { timeUnknown }
  ) as unknown as RawSajuShape

  const P = raw.pillars
  const day = P.day.heavenlyStem.name
  // 판정에 쓰는 기둥 — 시간 미상이면 시주 없이 삼주(정오 앵커 시주는 날짜 고정용 자리표시).
  const scoped = {
    year: P.year,
    month: P.month,
    day: P.day,
    time: timeUnknown ? null : P.time,
  }
  const presentKeys = timeUnknown
    ? (['year', 'month', 'day'] as const)
    : (['year', 'month', 'day', 'time'] as const)

  // simple 기둥 평면 (yongsin / geokguk 입력용) — 미상이면 time: null
  const simple = {
    year: { stem: P.year.heavenlyStem.name, branch: P.year.earthlyBranch.name },
    month: { stem: P.month.heavenlyStem.name, branch: P.month.earthlyBranch.name },
    day: { stem: P.day.heavenlyStem.name, branch: P.day.earthlyBranch.name },
    time: timeUnknown
      ? null
      : { stem: P.time.heavenlyStem.name, branch: P.time.earthlyBranch.name },
  }

  // 일간 강약 3분류 — 5단계 단일 매핑에서 접는다. 예전엔 별도 6단계 컷(총점 ≥55 →
  // 신강, 나머지 신약)이라 중화가 없었고, 같은 사주가 상담사·리포트는 신약인데
  // 캘린더는 중화로 갈렸다(엔진 감사 SD-08).
  const STRENGTH_KO = { strong: '신강', medium: '중화', weak: '신약' } as const
  let strengthLabel: SajuFacts['strength'] = ''
  let strengthLevel5: StrengthBand | null = null
  try {
    const s = calculateStrengthScore(scoped as never)
    strengthLevel5 = s.level
    strengthLabel = STRENGTH_KO[strengthClassOf(s.level)]
  } catch {
    /* leave empty */
  }

  // 격국 — 이름과 함께 엔진의 확신도 라벨·폴백 사유도 싣는다(판정 아님, 판정 경로의 사실).
  let geokguk: string | null = null
  let geokgukConfidence: SajuFacts['geokgukConfidence'] = null
  let geokgukFallbackReason: SajuFacts['geokgukFallbackReason'] = null
  try {
    const g = determineGeokguk(simple as never)
    geokguk = g.primary && g.primary !== '미정' ? g.primary : null
    if (geokguk) {
      geokgukConfidence = g.confidence
      geokgukFallbackReason = g.fallback ? 'month-main-qi-no-protrusion' : null
    }
  } catch {
    geokguk = null
  }

  // 용신
  let yongsin: YongsinResult | null = null
  try {
    yongsin = determineYongsin(simple as never)
  } catch {
    yongsin = null
  }

  // 합·충·형 관계
  let relations: SajuFacts['relations'] = []
  try {
    relations = analyzeRelations(toAnalyzeInputFromSaju(scoped, day)) as SajuFacts['relations']
  } catch {
    relations = []
  }

  // 관살혼잡 (정관 + 편관 둘 다 있음) — 있는 기둥만
  const allSibsin = presentKeys.flatMap((k) => [
    P[k].heavenlyStem.sibsin ?? null,
    P[k].earthlyBranch.sibsin ?? null,
  ])
  const gwansalHonjap = allSibsin.includes('정관') && allSibsin.includes('편관')

  // 통근 — 있는 기둥(4기둥, 미상이면 3기둥) 지장간 어디에든 일간 오행이 있으면 true
  const dayEl = STEM_ELEMENT_KO[day] ?? null
  const rooted = dayEl
    ? presentKeys.some((k) => {
        const jg = P[k].jijanggan
        return [jg?.chogi?.name, jg?.junggi?.name, jg?.jeonggi?.name].some(
          (s) => !!s && STEM_ELEMENT_KO[s] === dayEl
        )
      })
    : false

  return {
    pillars: {
      year: pillarToFact(P.year),
      month: pillarToFact(P.month),
      day: pillarToFact(P.day),
      time: timeUnknown ? null : pillarToFact(P.time),
    },
    timeUnknown,
    dayMaster: {
      name: raw.dayMaster.name,
      element: raw.dayMaster.element ?? null,
      yinYang: (raw.dayMaster.yin_yang as '음' | '양' | undefined) ?? null,
      rooted,
    },
    fiveElements: {
      wood: raw.fiveElements.wood ?? 0,
      fire: raw.fiveElements.fire ?? 0,
      earth: raw.fiveElements.earth ?? 0,
      metal: raw.fiveElements.metal ?? 0,
      water: raw.fiveElements.water ?? 0,
    },
    strength: strengthLabel,
    strengthLevel5,
    geokguk,
    geokgukConfidence,
    geokgukFallbackReason,
    yongsin,
    relations,
    gwansalHonjap,
    daeun: {
      current: raw.daeWoon?.current
        ? {
            age: raw.daeWoon.current.age ?? 0,
            heavenlyStem: raw.daeWoon.current.heavenlyStem ?? '',
            earthlyBranch: raw.daeWoon.current.earthlyBranch ?? '',
            sibsin: raw.daeWoon.current.sibsin
              ? {
                  cheon: raw.daeWoon.current.sibsin.cheon ?? null,
                  ji: raw.daeWoon.current.sibsin.ji ?? null,
                }
              : null,
          }
        : null,
      preDaeun: raw.daeWoon?.preDaeun ? { startsAtAge: raw.daeWoon.preDaeun.startsAtAge } : null,
      list: (raw.daeWoon?.list ?? []).map((d) => ({
        age: d.age ?? 0,
        heavenlyStem: d.heavenlyStem ?? '',
        earthlyBranch: d.earthlyBranch ?? '',
        sibsin: d.sibsin ? { cheon: d.sibsin.cheon ?? null, ji: d.sibsin.ji ?? null } : null,
      })),
    },
    // 조후용신 — JOHU_YONGSIN_DB 정적 룩업. 비용 거의 0.
    johuYongsin: getJohuYongsin(day, P.month.earthlyBranch.name),
    gongmang: getGongmang(day, P.day.earthlyBranch.name),
    _raw: raw as unknown as CalculateSajuDataResult,
  }
}

// ── 내부 헬퍼 ────────────────────────────────────────────────────────────

interface RawSajuPillar {
  heavenlyStem: { name: string; sibsin?: string | null }
  earthlyBranch: { name: string; sibsin?: string | null }
  jijanggan?: {
    chogi?: { name: string }
    junggi?: { name: string }
    jeonggi?: { name: string }
  }
}

interface RawSajuShape {
  pillars: Record<'year' | 'month' | 'day' | 'time', RawSajuPillar>
  dayMaster: { name: string; element?: string; yin_yang?: string }
  fiveElements: { wood?: number; fire?: number; earth?: number; metal?: number; water?: number }
  daeWoon?: {
    current?: {
      heavenlyStem?: string
      earthlyBranch?: string
      age?: number
      sibsin?: { cheon?: string | null; ji?: string | null }
    } | null
    preDaeun?: { startsAtAge: number } | null
    list?: Array<{
      age?: number
      heavenlyStem?: string
      earthlyBranch?: string
      sibsin?: { cheon?: string | null; ji?: string | null }
    }>
  }
}

function pillarToFact(p: RawSajuPillar): SajuPillarFact {
  const jg = p.jijanggan
  const stems: string[] = []
  if (jg?.chogi?.name) stems.push(jg.chogi.name)
  if (jg?.junggi?.name) stems.push(jg.junggi.name)
  if (jg?.jeonggi?.name) stems.push(jg.jeonggi.name)
  return {
    stem: p.heavenlyStem.name,
    branch: p.earthlyBranch.name,
    stemElement: STEM_ELEMENT_KO[p.heavenlyStem.name] ?? '',
    branchElement: BRANCH_ELEMENT_KO[p.earthlyBranch.name] ?? '',
    stemSibsin: p.heavenlyStem.sibsin ?? null,
    branchSibsin: p.earthlyBranch.sibsin ?? null,
    jijanggan: stems,
  }
}
