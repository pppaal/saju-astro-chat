/**
 * 궁합 판정(SSOT) — 무료 궁합 페이지, 차트 팝업(ScoreBreakdown), 궁합 상담 데이터(compatCodeVerdict)가
 * 같은 숫자·같은 말로 판정하게 하는 순수 함수. 밴드 값(0~100)은 buildCompatReport 가 만든다.
 *
 * 판정 총점 = 궁합 페이지 헤드라인 점수(compatHeadlineScore, 리포트의 headlineScore)가 있으면 그 값,
 * 없으면(신호가 마찰뿐) 막대 평균 — compatVerdictTotal. 판정 말 = 총점 구간(compatVerdictText).
 * 클라이언트 번들에서도 쓰므로 서버 전용 모듈을 import 하지 않는다.
 */

export interface CompatBandScores {
  /** 사주 합 (천간합·삼합·육합·방합) — 0~100 */
  eastern_hap?: number
  /** 사주 충 (감점 반전 — 높을수록 충 없음) — 0~100 */
  eastern_chung?: number
  /** 오행 보완 — 0~100 */
  elements_match?: number
  /** 시너스트리 트라인/섹스타일 — 0~100 */
  synastry_harmonic?: number
  /** 시너스트리 사각/대립 (감점 반전 — 높을수록 긴장 없음) — 0~100 */
  synastry_tension?: number
}

/** 차트 막대 순서와 같은 키 순서. */
export const COMPAT_BAND_KEYS = [
  'eastern_hap',
  'eastern_chung',
  'elements_match',
  'synastry_harmonic',
  'synastry_tension',
] as const satisfies ReadonlyArray<keyof CompatBandScores>

/** 있는 밴드 값의 반올림 평균 — 값이 하나도 없으면 null. */
export function compatBandTotal(band: CompatBandScores | null | undefined): number | null {
  const vals = COMPAT_BAND_KEYS.map((k) => band?.[k]).filter(
    (v): v is number => typeof v === 'number'
  )
  return vals.length ? Math.round(vals.reduce((s, v) => s + v, 0) / vals.length) : null
}

/**
 * 판정 총점 — 헤드라인 점수(궁합 페이지 큰 숫자)가 있으면 그 값(0~100 로 자름), 없으면 막대 평균.
 * 페이지(ScoreBreakdown total=overallScore)·팝업(total=headlineScore)·상담([VERDICT])이 모두 이 규칙.
 */
export function compatVerdictTotal(
  headline: number | null | undefined,
  band: CompatBandScores | null | undefined
): number | null {
  if (typeof headline === 'number' && Number.isFinite(headline))
    return Math.max(0, Math.min(100, Math.round(headline)))
  return compatBandTotal(band)
}

export type CompatVerdictTier = 'profound' | 'complementary' | 'moderate' | 'challenging' | 'apart'

/** 총점 구간 — 90 / 75 / 60 / 45. */
export function compatVerdictTier(total: number): CompatVerdictTier {
  if (total >= 90) return 'profound'
  if (total >= 75) return 'complementary'
  if (total >= 60) return 'moderate'
  if (total >= 45) return 'challenging'
  return 'apart'
}

const VERDICT_TEXT: Record<CompatVerdictTier, { ko: string; en: string }> = {
  profound: { ko: '매우 깊은 인연 — 자연스러운 합', en: 'Profound bond — naturally aligned' },
  complementary: {
    ko: '다른 결이 서로 보완 — 깊되 살짝 자극도',
    en: 'Complementary differences — deep harmony with gentle spark',
  },
  moderate: { ko: '보통 — 노력하면 좋아짐', en: 'Moderate — grows with mutual effort' },
  challenging: {
    ko: '쉽지 않음 — 부딪히는 지점 조심',
    en: 'Challenging — mind the friction zones',
  },
  apart: {
    ko: '결이 많이 달라 — 천천히 다가가기',
    en: 'Very different rhythms — approach with care',
  },
}

/** 차트 히어로의 판정 말(밴드 라벨) — 총점 구간별. */
export function compatVerdictText(total: number, lang: 'ko' | 'en'): string {
  return VERDICT_TEXT[compatVerdictTier(total)][lang]
}
