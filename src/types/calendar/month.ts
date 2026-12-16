// src/types/destinypal/month.ts
//
// destinypal Month(1달 월운) 카드 prop.
// data.js window.DESTINY.month + window.DESTINY.calendar 와 동형.
//
// 5-tier 의 네 번째 layer — 30일 캘린더 강도 그라프 + 5축 테마 점수 +
// narrative 8칩 + Converge(특정일 사주·점성 동시 임팩트) 통합.

import type { Ganji, TaggedNarrative, SibsinKind } from './shared'
import type { MonthVerdict } from '@/lib/calendar-engine/derivers/reconcile'
import type { EvidenceRung } from '@/lib/calendar-engine/derivers/evidenceLadder'
import type { DayCross } from '@/lib/calendar-engine/plain/dayCross'
import type { DayContributor } from '@/lib/calendar-engine/derivers/layeredScore'

// ============================================================================
// 응용 격국 패턴 — 한 달 동안 며칠 활성됐는가 (Phase B 보강).
// ============================================================================

export interface DestinyMonthAppliedPattern {
  /** 한국어 이름 — '재생관'. */
  name: string
  /** 영문 — 'Wealth-Generates-Officer' (옵션). */
  nameEn?: string
  /** 30일 중 이 패턴이 활성된 날짜 수. */
  activeDays: number
  /** 0..100 평균 강도 (옵션). */
  averageScore?: number
}

// ============================================================================
// 조후(調候) — 월령 기반 한난조습 균형 가이드.
// ============================================================================

export interface DestinyMonthJohu {
  /** 월령 지지 — '巳'. */
  monthBranch: string
  /** 핵심 한 줄 — '巳월 조후 — 수(水) 절실, 화(火) 과중 시 신장·심화 균형'. */
  oneLine: string
  /** 절실한 오행 — '水'. */
  needed?: string
  /** 과중·억제 대상 — '火'. */
  excess?: string
  /** 출처 표식 (어느 derivers 인지). */
  source?: string
}

// ============================================================================
// narrative card source 메타 (Phase B 보강) — 어느 derivers/extractor 산출인지.
// ============================================================================

export interface DestinyMonthNarrativeCard extends TaggedNarrative {
  /** 출처 — 'sajuMonthDerivers' / 'astroMonthExtractor' / 'crossActivation' 등. */
  source?: string
}

// ============================================================================
// ZR L2 진행률 — narrative 위 1줄.
// ============================================================================

export interface DestinyMonthZRProgress {
  /** ZR 종류 — 'fortune' | 'spirit'. */
  kind: 'fortune' | 'spirit'
  /** L2 sign 한국어 — '염소자리'. */
  sign: string
  /** L2 ruler 한국어 — '토성'. */
  ruler: string
  /** 0..1 진행률. */
  progress: number
  /** 'YYYY-MM' 시작. */
  start?: string
  /** 'YYYY-MM' 종료. */
  end?: string
}

// ============================================================================
// 캘린더 셀 — data.js calendar[] 와 동형.
// ============================================================================

export type DestinyDayMark =
  | 'caution' // 주의 (data.js month.cautionDays)
  | 'avoid' // 피하기 (data.js month.avoidDays)
  | 'good' // 길일 (data.js month.goodDays)
  | 'best' // 최고일 1개 (data.js month.bestDay)
  | 'converge' // 사주·점성 converge 일 (data.js month.converge.date)
  | 'focus' // 사용자 다이브 일 (data.js month.focusDay)
  | 'phase' // 달 위상 변환 — 신월/상현/보름/하현 (◐)
  | 'voc' // void-of-course 구간 (회색 띠)
  | 'return' // Lunar Return ○
  | 'lifecycle' // 외행성 exact (목성/토성/천왕성/해왕성/명왕성 transit exact) ◇

export interface DestinyCalendarCell {
  /** 일자 1..31. */
  d: number
  /** 'MM-DD' 문자열. */
  ds: string
  /** ISO 'YYYY-MM-DD'. */
  iso?: string
  /** 0..1 강도 (UI 그라프 높이). */
  intensity: number
  /** 0..100 derivedScore (백엔드 CalendarCell.derivedScore). */
  score?: number
  /** 특수 마크. */
  mark: DestinyDayMark | null
  /** 사용자 다이브 일자 여부. */
  focus: boolean
  /** 이날 활성 신호 개수 (UI 상세 미리보기). */
  signalCount?: number
  /**
   * 그날 색·점수를 가장 크게 움직인 사주×점성 교차 — *쉬운 뜻*(meaning)으로.
   * 선택일 리드아웃의 "왜 이런 날인지" 근거. 전문용어(saju/astro)는 칩으로 따로
   * 보여주고, 본문은 plain. 그날 교차가 없으면 생략.
   */
  reason?: {
    saju: string
    sajuEn: string
    astro: string
    astroEn: string
    meaning: string
    meaningEn: string
    polarity: number
  }
  /**
   * 그날의 화해된 한 줄 — 일(日) 티어의 oneLine 과 *같은 소스*(월 셀 신호 +
   * layered.daily 점수 → reconcile → ONE_LINE_POOL). 월 리드아웃이 이걸 쓰면
   * "월은 예고편, 일은 본편"으로 두 화면 문장이 그대로 이어진다.
   */
  oneLine?: string
  oneLineEn?: string
  /**
   * 그날의 화해된 톤 — oneLine 과 같은 소스(reconcileCellOneLine.dayTone.tone).
   * 리드아웃 태그·조언·큰 날 라벨이 이 톤을 권위로 쓴다(밴드 마크에서 따로 뽑아
   * 태그="좋은 날" vs 문장="무게중심 지키세요"로 어긋나던 모순 제거 — 감사 #2).
   * 시스템 규약: 색=점수 밴드, 문장·라벨=화해 톤.
   */
  tone?: 'positive' | 'mixed' | 'caution'
  /**
   * mixed 날의 결 — reconcileCellOneLine.dayTone.flavor 와 같은 소스. 'flat'(평이)이면
   * 월 라벨도 '무난한 날', 'volatile'(기복)이면 '기복 있는 날' — 일 화면 'Calm/Shifting'
   * 과 같은 축(감사 ai-text-01).
   */
  flavor?: 'volatile' | 'flat'
  /**
   * 그날의 사주 × 점성 한 줄(day cross v2) — *그날 사실*만(그날 일주 × 본명 기둥, 그 현지
   * 날짜 안에서 정확한 빠른 천체 접촉). 구조만 싣고 문구는 renderDayCross 가 읽을 때 만든다.
   * 셀에 dayFacts 가 없으면(옛 캐시) 생략.
   */
  cross?: DayCross
  /**
   * 그날 점수 상위 8 신호(topDayContributors — cross 와 같은 호출). 쉬운 달력의 'Why this mark'
   * 카드가 묶어 보인다. 어셈블 때만 싣고 저장하지 않는다.
   */
  drivers?: DayContributor[]
}

// ============================================================================
// Converge — 사주·점성 동시 임팩트 일.
// data.js month.converge 와 동형 + 백엔드 cross-activation 페어 노출.
// ============================================================================

export interface DestinyConverge {
  /** ISO 'YYYY-MM-DD'. */
  date: string
  /** 0..100 score. */
  score: number
  /** 점성측 활성 신호 라벨들. */
  astro: string[]
  /** 사주측 활성 신호 라벨들. */
  saju: string[]
  /** 두 시스템 모두 발화? */
  bothSystems: boolean
  /** 한 줄 의미. */
  meaning: string
}

/**
 * "이달의 큰 날" — convergence keyDays 1줄. 점(date)이 아니라 *구간(window)* 과
 * 사주↔점성 신뢰도(confidence)를 함께 담아 타이밍을 또렷이 보여준다.
 */
export interface DestinyMonthKeyDay {
  /** 표시용 'MM-DD' (또는 포맷된 라벨). */
  date: string
  /** 한 줄 의미. */
  meaning?: string
  /** meaning 과 같은 톤 — 라벨 prefix 가 의미와 어긋나지 않게(positive/negative/neutral). */
  tone?: 'positive' | 'negative' | 'neutral'
  /** 점성측 무거운 신호 라벨들. */
  astro: string[]
  /** 사주측 무거운 신호 라벨들. */
  saju: string[]
  /** 두 시스템 모두 무거웠나 (진짜 수렴) — v21 부터 그날의 하늘 사건(skyToday)도 있어야 참. */
  bothSystems: boolean
  /** 그날 하루 단위 하늘 사건(정확한 빠른 천체의 광명성·앵글 접촉, 그날 정점인 일식 등).
   *  큰 날의 하늘 쪽은 느린 배경(astro) 대신 이것으로 말한다. */
  skyToday?: string[]
  /** 활성 구간 — 빌드업→정점→소멸 (ISO). */
  window?: { start: string; peak: string; end: string }
  /** 사주↔점성 신뢰도 0~100. */
  confidence?: number
}

// ============================================================================
// Month 카드 prop.
// ============================================================================

export interface DestinyMonth {
  /** 한국어 라벨 — '2026년 6월'. */
  label: string
  /** 'YYYY-MM'. */
  ym: string
  /** 월운 간지 — 펼친 날(보통 오늘)에 걸린 월운, 셀과 같은 절입일 규칙. */
  woolun: Ganji
  /**
   * 이 양력 달 안에서 월운이 바뀌는 절입일(day 1..31)과 앞뒤 월운. 달 첫날에
   * 바뀌거나 안 바뀌면 없음(감사 consistency-04).
   */
  woolunSwitch?: { day: number; before: Ganji; after: Ganji }
  /**
   * 날짜 기준 시간대(출생 tz IANA) — 셀·'오늘'은 출생지 민용 날짜다. 보는 기기 tz 와 다르면
   * 월 화면이 '날짜는 출생지 시간 기준' 이라고 밝힌다(감사 consistency-01).
   */
  dateBasisTz?: string
  /** 월운 천간 십신. */
  woolunSibsin?: SibsinKind | string
  /** 주의일 'MM-DD' 리스트. */
  cautionDays: string[]
  /** 길일 'MM-DD' 리스트. */
  goodDays: string[]
  /** 최고일 + 점수. */
  bestDay: {
    /** 'MM-DD'. */
    date: string
    /** 0..100. */
    score: number
  }
  /** 피하기 'MM-DD' 리스트. */
  avoidDays: string[]
  /** narrative 8칩. */
  narrative: TaggedNarrative[]
  /** Converge 일. */
  converge: DestinyConverge
  /** 이달의 큰 날 리스트 (convergence keyDays — 윈도우+신뢰도). */
  keyDays?: DestinyMonthKeyDay[]
  /** 사용자 다이브 일자 (1..31). */
  focusDay: number
  /** 30일 캘린더 그라프. */
  calendar: DestinyCalendarCell[]
  /** void-of-course 구간 시작 ISO 들 (data.js narrative tag 참조). */
  voidOfCourseDates?: string[]
  /** Lunar Return ISO (옵션). */
  lunarReturnIso?: string
  /** 응용 격국 패턴 daily count 블록 (Phase B 보강). */
  appliedPatterns?: DestinyMonthAppliedPattern[]
  /** 조후 한 줄 (월령 지지 기반). */
  johu?: DestinyMonthJohu
  /** narrative card 에 source 메타 (TaggedNarrative 의 super-set). */
  narrativeWithSource?: DestinyMonthNarrativeCard[]
  /** 월운 천간 십신 영문 — '편관'. */
  woolunStemSibsin?: SibsinKind | string
  /** 월운 지지 십신 — '편관'. */
  woolunBranchSibsin?: SibsinKind | string
  /** 월운 한 줄 — '재생관 흐름' 같은 패턴 라벨. */
  woolunPatternLabel?: string
  /** ZR L2 progress — narrative 위 1줄. */
  zrL2Progress?: DestinyMonthZRProgress
  /** 이 달의 사주×점성 교차 — monthly 층 cross-activation 페어 (월운 십신 ↔ 그 달 점성). */
  crossActivations?: Array<{
    saju: string
    sajuEn: string
    astro: string
    astroEn: string
    meaning: string
    meaningEn: string
    polarity: number
  }>
  /** 개인 시드(본명 고정) — 템플릿 문구를 사람마다 다르게 고르는 데 쓴다. */
  seed?: number
  /**
   * 월 톤 단일 권위 — 히어로 톤워드·총평·공유카드가 다 이 하나를 읽는다. 카운트
   * 중립화(assembleTiers)까지 끝난 최종 goodN/careN 으로 산출해 부착한다. 예전엔
   * 표면마다 goodDays.length 로 4분류를 다시 계산해 어긋났다(감사 D-1).
   */
  verdict?: MonthVerdict
  /**
   * 근거 사다리(10년→올해→이달) — 층별 지배신호 1개를 "쉬운 결론 + 용어 칩"으로.
   * 월 카드는 daily 층을 생략(그 달 대표 셀 기준). evidenceLadder.ts.
   */
  evidenceLadder?: EvidenceRung[]
  /** 근거 사다리 영문 — 토글용. */
  evidenceLadderEn?: EvidenceRung[]
}
