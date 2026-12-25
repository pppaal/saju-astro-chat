/**
 * 궁합 차트 리포트 빌더 — 서버 전용 (엣지 보호).
 *
 * 시너스트리(calculateSynastry)·사주 cross(computeSajuSynastryFacts)·점수
 * 가중치 같은 "계산 로직"을 클라 번들에서 빼서 여기(서버)서만 돌린다. 차트는
 * 이 결과(JSON)만 받아 그린다. natal/pillars 같은 *데이터*는 어차피 차트
 * 시각화(휠·레이더·명식)에 필요해 클라에 있지만, *로직*은 서버에 남는다.
 */

import { isPlaceUnreliable } from '@/lib/astrology/foundation/placeMask'
import { computeSynastryView, type SynastryView } from './synastryView'
import {
  computeSajuSynastryFacts,
  type SajuPillarInput,
  type SajuCompatDayMaster,
  type SajuCompatSpouseStar,
  type SajuCompatPillarRel,
  type SajuCompatBranchCombo,
  type SajuCompatElementBalance,
  type SpouseStarGender,
} from './sajuSynastryFormatter'

// 밴드 값 타입은 판정 SSOT(compatBandVerdict)와 같은 것 — 차트·상담이 같은 키를 읽는다.
import type { CompatBandScores } from './compatBandVerdict'
// 판정 총점 SSOT — 무료 궁합 페이지 큰 숫자와 같은 빌더(이름·언어 무관, 순수 함수).
import { compatHeadlineScore } from './freeReport/buildNarrative'

export interface CompatReport {
  synView: SynastryView | null
  dayMaster: SajuCompatDayMaster | null
  /** 일주(배우자궁) 우선 정렬, 상위 4개 */
  spouseStars: SajuCompatSpouseStar[]
  /** 기둥 cross 관계 (관계 요약 시각화용 — 천간합/충·지지 육합/충/형/자형/해/파) */
  pillarRelations: SajuCompatPillarRel[]
  /** 삼합·방합 교차 (두 사람 지지가 합쳐 3지 국을 이루는 경우) */
  branchCombos: SajuCompatBranchCombo[]
  band?: CompatBandScores
  /** 동·서 교차 종합 — 사주(합/충)와 별자리(조화/긴장)가 한 방향인지 한 줄로. */
  crossVerdict?: { tone: 'aligned' | 'mixed' | 'tension' | 'neutral'; text: string }
  /** 두 사람 오행 합산·강약 — 무료 리포트가 "어느 기운이 넘치고 모자란지" 풀이용. */
  elementBalance?: SajuCompatElementBalance | null
  /**
   * 판정 총점(0~100) — 무료 궁합 페이지 큰 숫자(overallScore)와 같은 값(compatHeadlineScore).
   * 차트 팝업과 궁합 상담 [VERDICT] 가 이 값으로 판정해 페이지와 같은 말을 한다. 신호가 마찰뿐이면
   * null(그땐 모두 막대 평균 — compatVerdictTotal).
   */
  headlineScore?: number | null
}

// 사주(합/충)와 별자리(조화/긴장)의 net 을 교차해 "둘이 같은 말 하는지" 한 줄.
// raw 행 나열 대신 관계 전체의 결을 먼저 짚어줌(자연 리포트의 종합과 같은 결).
function buildCrossVerdict(
  pillarRels: SajuCompatPillarRel[],
  syn: SynastryView | null,
  isKo: boolean
): CompatReport['crossVerdict'] {
  if (pillarRels.length === 0 && (!syn || syn.aspects.length === 0)) return undefined
  let sajuNet = 0
  for (const r of pillarRels) {
    if (r.tone === 'bond') sajuNet++
    else if (r.tone === 'clash') sajuNet--
  }
  let astroNet = 0
  if (syn) {
    for (const a of syn.aspects) {
      if (a.tone === 'harmony') astroNet++
      else if (a.tone === 'tension') astroNet--
    }
  }
  const sp = sajuNet > 0
  const sn = sajuNet < 0
  const ap = astroNet > 0
  const an = astroNet < 0
  if (sp && ap)
    return {
      tone: 'aligned',
      text: isKo
        ? '사주도 별자리도 한목소리로 끌려요 — 동·서가 같은 방향을 가리키는, 자연스럽게 통하는 궁합이에요.'
        : 'Saju and the stars speak with one voice — both point the same way, a naturally flowing match.',
    }
  if (sn && an)
    return {
      tone: 'tension',
      text: isKo
        ? '사주도 별자리도 부딪힘을 짚어요 — 안 맞아서가 아니라, 마찰을 거치며 서로를 깎아 빛내는 단련형 관계예요.'
        : 'Both Saju and the stars flag friction — not a mismatch but a forging bond that sharpens you through the rub.',
    }
  if ((sp && an) || (sn && ap))
    return {
      tone: 'mixed',
      text: isKo
        ? `한쪽은 끌리고 한쪽은 부딪혀요 — 겉과 속(동·서)이 다른 입체적인 관계. 어디서 통하고 어디서 조율할지가 핵심이에요.`
        : 'One side pulls while the other rubs — a layered East-West contrast. The work is knowing where you click and where to tune.',
    }
  return {
    tone: 'neutral',
    text: isKo
      ? '끌림과 마찰이 고르게 섞인 균형형 — 극적이진 않아도 결이 오래가는 사이예요.'
      : 'Pull and friction evenly mixed — not dramatic, but a bond that lasts.',
  }
}

export interface CompatReportInput {
  /** unwrap된 natal (chartData) — A/B */
  astroA: unknown
  astroB: unknown
  /** {stem,branch}[] (년·월·일·시) — A/B. 없으면 사주측 생략 */
  pillarsA: SajuPillarInput[] | null
  pillarsB: SajuPillarInput[] | null
  /**
   * 출생 시각 미상 — true 면 그 사람 시주(時)를 cross/배우자성/오행균형에서 제외하고,
   * 점성 앵글·하우스(시너스트리 뷰)도 가린다.
   */
  timeUnknownA?: boolean
  timeUnknownB?: boolean
  /**
   * 출생 도시 미상(좌표 = 타임존 기준점) — 시주는 그대로 두고 점성 앵글·하우스만 가린다
   * (placeUnreliable = 시간 또는 도시 미상, 재감사 CS-2).
   */
  cityUnknownA?: boolean
  cityUnknownB?: boolean
  /**
   * A/B 성별 — 배우자성 판정용(남=재성이 처, 여=관성이 부). 없으면 재성·관성이
   * 모두 배우자성으로 올라가 남녀 모순 라벨이 섞인다.
   */
  genderA?: SpouseStarGender
  genderB?: SpouseStarGender
  lang?: 'ko' | 'en'
}

const ELEMENTS = ['목', '화', '토', '금', '수'] as const

/**
 * 배우자성 상위 4를 두 관점(A/B) 균형 있게 뽑는다. 각 관점에서 일주(배우자궁)
 * 우선 상위 2개씩 → 남는 슬롯은 나머지에서 일주 우선으로 채움. 최종 정렬은 일주
 * 우선(표시 순서 기존 유지). 한쪽 관점이 비-일주 배우자성을 많이 가져도 다른
 * 쪽이 통째로 잘리지 않게 한다.
 */
function balanceSpouseStars(all: SajuCompatSpouseStar[]): SajuCompatSpouseStar[] {
  const byDay = (a: SajuCompatSpouseStar, b: SajuCompatSpouseStar) =>
    Number(b.isDayPillar) - Number(a.isDayPillar)
  const aSide = all.filter((s) => s.from === 'A').sort(byDay)
  const bSide = all.filter((s) => s.from === 'B').sort(byDay)
  const picked = [...aSide.slice(0, 2), ...bSide.slice(0, 2)]
  if (picked.length < 4) {
    const rest = [...aSide.slice(2), ...bSide.slice(2)].sort(byDay)
    picked.push(...rest.slice(0, 4 - picked.length))
  }
  return picked.sort(byDay).slice(0, 4)
}

export function buildCompatReport(input: CompatReportInput): CompatReport {
  const {
    astroA,
    astroB,
    pillarsA,
    pillarsB,
    timeUnknownA,
    timeUnknownB,
    cityUnknownA,
    cityUnknownB,
    genderA,
    genderB,
    lang = 'ko',
  } = input

  // 점성 앵글·하우스 마스크 = 시간 *또는* 도시 미상(placeMask). 사주 시주 마스크는 시간만.
  const synView = computeSynastryView(
    astroA,
    astroB,
    lang,
    isPlaceUnreliable({ timeUnknown: timeUnknownA, cityUnknown: cityUnknownA }),
    isPlaceUnreliable({ timeUnknown: timeUnknownB, cityUnknown: cityUnknownB })
  )

  const sajuFacts =
    pillarsA && pillarsB
      ? computeSajuSynastryFacts({
          pillarsA,
          pillarsB,
          timeUnknownA,
          timeUnknownB,
          genderA,
          genderB,
        })
      : null

  // 배우자성 — 일주(배우자궁) 우선, 두 사람 관점 균형 후 상위 4.
  // 예전엔 isDayPillar 로만 정렬 후 slice(0,4) 했는데, facts 가 A 관점을 먼저
  // push 하고 안정 정렬이라 A 가 비-일주 배우자성을 4개 이상 가지면 B 관점이
  // 통째로 잘려 한쪽 편향 리포트가 됐다(buildNarrative 는 "사람당 대표 1개씩"을
  // 의도). 각 관점에서 일주 우선 상위 2개씩 뽑아 균형을 맞추고, 슬롯이 남으면
  // 나머지로 채운다. 최종 표시 순서는 기존과 동일하게 일주 우선.
  const spouseStars = sajuFacts ? balanceSpouseStars(sajuFacts.spouseStars) : []

  // 밴드 분해 바 — SSOT(엔진 시너스트리 + 사주 facts)에서 도출. 가중치는 서버에만.
  const band: CompatBandScores = {}
  if (sajuFacts) {
    let bond = 0
    let clash = 0
    for (const r of sajuFacts.pillarRelations) {
      if (r.tone === 'bond') bond++
      else if (r.tone === 'clash') clash++
    }
    // 삼합·방합 완성(3지 국)은 강한 결속 신호라 결합(bond)으로 가산. 부분(2/3)은
    // "비중 낮음"이라 밴드엔 넣지 않고 내러티브에서만 가볍게 다룬다.
    for (const c of sajuFacts.branchCombos) {
      if (c.completion === 'full') bond++
    }
    band.eastern_hap = Math.min(100, bond * 20)
    band.eastern_chung = Math.max(0, 100 - clash * 15)
    if (sajuFacts.elementBalance) {
      const { a, b } = sajuFacts.elementBalance
      let comp = 0
      for (const e of ELEMENTS) {
        const av = a[e] ?? 0
        const bv = b[e] ?? 0
        if (av <= 1 && bv >= 2) comp += 20
        if (bv <= 1 && av >= 2) comp += 20
      }
      band.elements_match = Math.min(100, comp)
    }
  }
  if (synView && synView.aspects.length > 0) {
    let harm = 0
    let tens = 0
    for (const asp of synView.aspects) {
      if (asp.tone === 'harmony') harm++
      else if (asp.tone === 'tension') tens++
    }
    band.synastry_harmonic = Math.min(100, harm * 20)
    band.synastry_tension = Math.max(0, 100 - tens * 20)
  }

  const pillarRelations = sajuFacts?.pillarRelations ?? []
  const report: CompatReport = {
    synView,
    dayMaster: sajuFacts?.dayMaster ?? null,
    spouseStars,
    pillarRelations,
    branchCombos: sajuFacts?.branchCombos ?? [],
    band: Object.keys(band).length > 0 ? band : undefined,
    crossVerdict: buildCrossVerdict(pillarRelations, synView, lang === 'ko'),
    elementBalance: sajuFacts?.elementBalance ?? null,
  }
  // 판정 총점 — 페이지가 이 리포트로 그리는 큰 숫자와 같은 값을 실어, 팝업·상담이 다시 계산하지 않고 읽는다.
  report.headlineScore = compatHeadlineScore(report)
  return report
}
